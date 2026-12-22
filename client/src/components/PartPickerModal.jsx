import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Search, TriangleAlert, X } from 'lucide-react'
import { SLOT_BY_KEY, checkBuild, formatUSD, getSlotForPart, parsePrice } from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { getPartsSync } from '../services/catalog.js'
import { manufacturerOf } from '../lib/catalogMeta.js'
import { useBuild } from '../context/BuildContext.jsx'
import PartVisual from './PartVisual.jsx'
import SelectMenu from './SelectMenu.jsx'
import './PartPickerModal.css'

const SORT_OPTIONS = [
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name: A to Z' },
]

export default function PartPickerModal({ slot, onClose, onSelected }) {
  const { selected, setSlot } = useBuild()
  const slotMeta = SLOT_BY_KEY[slot]
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('price-asc')
  const dialogRef = useRef(null)
  const searchRef = useRef(null)
  const currentPart = selected[slot]

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    searchRef.current?.focus()

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [onClose])

  const candidates = useMemo(() => {
    const parts = getPartsSync().filter((part) => getSlotForPart(part) === slot)
    const normalized = query.trim().toLowerCase()
    const filtered = normalized
      ? parts.filter((part) => [part.name, formatPartSpecs(part), manufacturerOf(part), part.category]
        .some((field) => String(field || '').toLowerCase().includes(normalized)))
      : parts

    return filtered
      .map((part) => {
        const check = checkBuild({ ...selected, [slot]: part })
        const slotErrors = check.errors.filter((issue) => issue.slots?.includes(slot))
        const slotWarnings = check.warnings.filter((issue) => issue.slots?.includes(slot))
        return { part, slotErrors, slotWarnings }
      })
      .sort((a, b) => {
        if (sort === 'price-desc') return parsePrice(b.part.price) - parsePrice(a.part.price)
        if (sort === 'name') return a.part.name.localeCompare(b.part.name)
        return parsePrice(a.part.price) - parsePrice(b.part.price)
      })
  }, [slot, query, sort, selected])

  function choose(part) {
    setSlot(slot, part)
    onSelected?.(part)
    onClose()
  }

  return (
    <div
      className="picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title" ref={dialogRef}>
        <header className="picker__head">
          <div>
            <p className="picker__kicker">Choose a part</p>
            <h2 id="picker-title">Select {slotMeta?.label ?? 'component'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close part picker">
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="picker__toolbar">
          <label className="picker__search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search {slotMeta?.label ?? 'parts'}</span>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, spec, or maker"
            />
          </label>
          <div className="picker__sort">
            <SelectMenu value={sort} onChange={setSort} options={SORT_OPTIONS} ariaLabel="Sort parts" />
          </div>
        </div>

        <div className="picker__list" role="list">
          {candidates.length === 0 && (
            <div className="picker__empty">
              <p>No {slotMeta?.label?.toLowerCase() ?? 'parts'} match “{query}”.</p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setQuery('')}>Clear search</button>
            </div>
          )}
          {candidates.map(({ part, slotErrors, slotWarnings }) => {
            const isCurrent = currentPart?.id === part.id
            const hasError = slotErrors.length > 0
            return (
              <article className={`picker__item${isCurrent ? ' is-current' : ''}`} key={part.id} role="listitem">
                <div className="picker__thumb">
                  <PartVisual product={part} size="sm" />
                </div>
                <div className="picker__info">
                  <div className="picker__meta">
                    <span>{manufacturerOf(part) || 'FORGE'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{part.category}</span>
                  </div>
                  <h3>{part.name}</h3>
                  <p>{formatPartSpecs(part)}</p>
                  {hasError ? (
                    <p className="picker__flag picker__flag--error">
                      <TriangleAlert size={13} aria-hidden="true" />
                      {slotErrors[0].title}: {slotErrors[0].detail}
                    </p>
                  ) : slotWarnings.length > 0 ? (
                    <p className="picker__flag picker__flag--warn">
                      <TriangleAlert size={13} aria-hidden="true" />
                      {slotWarnings[0].detail}
                    </p>
                  ) : (
                    <p className="picker__flag picker__flag--ok">
                      <Check size={13} aria-hidden="true" />
                      No issues detected with your current build
                    </p>
                  )}
                </div>
                <div className="picker__action">
                  <strong>{formatUSD(parsePrice(part.price))}</strong>
                  <button
                    type="button"
                    className={`btn btn--sm ${isCurrent ? 'btn--secondary' : hasError ? 'btn--secondary' : 'btn--primary'}`}
                    onClick={() => choose(part)}
                  >
                    {isCurrent ? 'Keep current' : currentPart ? 'Replace with this' : 'Select part'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>

        <footer className="picker__foot">
          <span>{candidates.length} {candidates.length === 1 ? 'part' : 'parts'} available for this slot</span>
          <span>Compatibility is checked against your current build.</span>
        </footer>
      </div>
    </div>
  )
}
