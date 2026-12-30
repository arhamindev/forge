import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  CircuitBoard,
  Cpu,
  Fan,
  HardDrive,
  MemoryStick,
  Monitor,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react'
import {
  BUILD_SLOTS,
  SLOT_BY_KEY,
  formatUSD,
  generateRecommendations,
  parsePrice,
} from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { getPartsSync } from '../services/catalog.js'
import { manufacturerOf } from '../lib/catalogMeta.js'
import { useBuild } from '../context/BuildContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { authApi } from '../services/auth.js'
import { usePageContext } from '../context/AgentContext.jsx'
import PageHeader from '../components/PageHeader.jsx'
import CompatibilityPanel from '../components/CompatibilityPanel.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import PartPickerModal from '../components/PartPickerModal.jsx'
import PartVisual from '../components/PartVisual.jsx'
import './BuilderPage.css'

const SLOT_ICONS = {
  cpu: Cpu,
  motherboard: CircuitBoard,
  cooler: Fan,
  memory: MemoryStick,
  gpu: Monitor,
  storage: HardDrive,
  psu: Zap,
  case: Package,
}

const SLOT_HINTS = {
  cpu: 'The processor sets your socket and platform.',
  motherboard: 'Connects everything; match the CPU socket and case size.',
  cooler: 'Must support your CPU socket and fit your case.',
  memory: 'Match the DDR generation of your motherboard.',
  gpu: 'Main graphics power for games and creative work.',
  storage: 'SSD or HDD capacity for your system and games.',
  psu: 'Choose wattage and efficiency; exact power draw is not checked.',
  case: 'Must fit your motherboard form factor and cooler.',
}

export default function BuilderPage() {
  const {
    selected,
    selectedParts,
    evaluation,
    savedBuild,
    removeSlot,
    clearBuild,
    loadFromArray,
    markSavedBuild,
    clearSavedBuildAssociation,
  } = useBuild()
  const { addBuildToCart, isBuildInCart, openDrawer } = useCart()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pickerSlot, setPickerSlot] = useState(null)
  const [notice, setNotice] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)
  const [savedBuildName, setSavedBuildName] = useState(savedBuild?.name || '')
  const [savedBuildBusy, setSavedBuildBusy] = useState(false)
  const [savedBuildFeedback, setSavedBuildFeedback] = useState(null)
  const previousSavedBuildId = useRef(savedBuild?.id ?? null)

  useEffect(() => {
    const savedBuildId = savedBuild?.id ?? null
    setSavedBuildName(savedBuild?.name ?? '')
    if (previousSavedBuildId.current !== savedBuildId) setSavedBuildFeedback(null)
    previousSavedBuildId.current = savedBuildId
  }, [savedBuild?.id, savedBuild?.name])

  const quickStartBuild = useMemo(() => {
    const result = generateRecommendations(getPartsSync(), { budget: 1200, useCase: 'gaming' })
    return result.builds[0] ?? null
  }, [])

  const filledCount = BUILD_SLOTS.filter((slot) => Boolean(evaluation.items[slot.key])).length
  const canAddBuildToCart = evaluation.usable
  const customBuild = useMemo(
    () => (selectedParts.length === BUILD_SLOTS.length
      ? {
        name: 'My custom FORGE build',
        useCaseLabel: 'Custom build',
        strategyName: 'PC Builder configuration',
        partIds: selectedParts.map((part) => part.id),
        budget: null,
      }
      : null),
    [selectedParts],
  )
  const customBuildInCart = Boolean(canAddBuildToCart && customBuild && isBuildInCart(customBuild))
  const nextMissingSlot = BUILD_SLOTS.find((slot) => !evaluation.items[slot.key]) ?? null

  let mobileStatusLabel = 'Incomplete build'
  let mobileStatusTone = 'neutral'
  if (!evaluation.noKnownConflicts) {
    mobileStatusLabel = 'Known incompatibility'
    mobileStatusTone = 'error'
  } else if (evaluation.compatibilityStatus === 'needs-review') {
    mobileStatusLabel = 'Needs verification'
    mobileStatusTone = 'warn'
  } else if (evaluation.warnings.length > 0) {
    mobileStatusLabel = 'Review warnings'
    mobileStatusTone = 'warn'
  } else if (evaluation.complete) {
    mobileStatusLabel = 'Complete & verified'
    mobileStatusTone = 'ok'
  } else if (filledCount === 0) {
    mobileStatusLabel = 'No parts yet'
  }

  usePageContext({
    page: 'builder',
    pageLabel: 'PC Builder',
    filledSlots: filledCount,
    totalSlots: BUILD_SLOTS.length,
    total: evaluation.total,
    complete: evaluation.complete,
    compatible: evaluation.compatible,
    compatibilityStatus: evaluation.compatibilityStatus,
    suggestions: evaluation.complete
      ? ['Review my current build', 'What should I check before buying?', 'Find similar parts in the catalog']
      : ['Review my current build', 'What parts am I missing?', 'Recommend parts for a $1,200 gaming PC'],
  })

  function handleSelected(slotKey, part) {
    const existing = selected[slotKey]
    const label = SLOT_BY_KEY[slotKey]?.label ?? 'Part'
    setNotice(existing && existing.id !== part.id
      ? `${part.name} replaced ${existing.name} as your ${label.toLowerCase()}.`
      : `${part.name} added as your ${label.toLowerCase()}.`)
  }

  function handleRemove(slotKey, part) {
    removeSlot(slotKey)
    setNotice(`${part.name} removed from your build.`)
  }

  function handleClear() {
    clearBuild()
    setNotice('Build cleared. Your saved build in this browser is now empty.')
    setConfirmAction(null)
  }

  function runQuickStart() {
    if (!quickStartBuild) return
    loadFromArray(quickStartBuild.slotItems.map((item) => item.part))
    setNotice('Loaded a balanced $1,200 gaming plan. Every part can still be changed.')
    setConfirmAction(null)
  }

  function handleQuickStart() {
    if (!quickStartBuild) return
    if (filledCount > 0) {
      setConfirmAction('quickStart')
      return
    }
    runQuickStart()
  }

  function handleAddBuildToCart() {
    if (!canAddBuildToCart || !customBuild) return
    addBuildToCart(customBuild)
    setNotice(evaluation.compatible
      ? 'Your complete custom build was added to your cart as one PC package.'
      : 'Your build was added to your cart. Review all compatibility warnings and source verification before checkout.')
  }

  async function saveAccountBuild(event, mode = 'new') {
    event?.preventDefault()
    if (savedBuildBusy) return
    if (!user) {
      navigate('/login', { state: { from: '/builder' } })
      return
    }

    const name = savedBuildName.trim()
    if (!name || [...name].length > 60) {
      setSavedBuildFeedback({ type: 'error', message: 'Enter a build name between 1 and 60 characters.' })
      return
    }
    if (!selectedParts.length) {
      setSavedBuildFeedback({ type: 'error', message: 'Add at least one component before saving a build.' })
      return
    }

    const selectedPartIds = Object.fromEntries(
      BUILD_SLOTS.filter((slot) => selected[slot.key]).map((slot) => [slot.key, selected[slot.key].id]),
    )
    setSavedBuildBusy(true)
    setSavedBuildFeedback(null)
    try {
      const data = mode === 'update' && savedBuild
        ? await authApi.updateSavedBuild(savedBuild.id, { name, selectedParts: selectedPartIds })
        : await authApi.createSavedBuild({ name, selectedParts: selectedPartIds })
      previousSavedBuildId.current = data.build.id
      markSavedBuild(data.build)
      setSavedBuildName(data.build.name)
      setSavedBuildFeedback({
        type: 'success',
        message: mode === 'update' && savedBuild
          ? 'Your saved build was updated.'
          : 'Your build was saved to your FORGE account.',
      })
    } catch (error) {
      if (error?.status === 401) {
        clearSavedBuildAssociation()
        navigate('/login', { state: { from: '/builder' } })
        return
      }
      setSavedBuildFeedback({
        type: 'error',
        message: error?.message || 'We could not save this build. Please try again.',
      })
    } finally {
      setSavedBuildBusy(false)
    }
  }

  function handleConfirm() {
    if (confirmAction === 'clear') handleClear()
    if (confirmAction === 'quickStart') runQuickStart()
  }

  function handleMobileContinue() {
    if (nextMissingSlot) {
      setPickerSlot(nextMissingSlot.key)
      return
    }
    const target = document.querySelector('.builder-aside')
    if (!target) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'PC Builder' }]}
        eyebrow="PC Builder"
        title="Build it your"
        accent="way."
        description="Pick each component, swap parts as you go, and see compatibility issues and your estimated total update live. Your build saves automatically in this browser."
        meta={(
          <>
            <strong>{filledCount} of {BUILD_SLOTS.length} parts selected</strong>
            Estimated total: {formatUSD(evaluation.total)} · Auto-saved locally
          </>
        )}
      />

      <section className="page-section builder-page">
        <div className="page-container">
          {notice && (
            <div className="notice notice--accent builder-page__notice" role="status">
              <Check size={16} aria-hidden="true" />
              <span>{notice}</span>
              <button type="button" className="builder-page__notice-close" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
            </div>
          )}

          {filledCount === 0 && (
            <div className="builder-empty panel">
              <div>
                <p className="eyebrow">Start here</p>
                <h2>An empty bench, ready for parts.</h2>
                <p>
                  Choose components one by one, load an example plan generated by FORGE from the catalog,
                  or start from a budget instead.
                </p>
              </div>
              <div className="builder-empty__actions">
                {quickStartBuild && (
                  <button type="button" className="btn btn--primary btn--sm" onClick={handleQuickStart}>
                    <Wand2 size={15} aria-hidden="true" />
                    Load $1,200 balanced plan
                  </button>
                )}
                <Link className="btn btn--secondary btn--sm" to="/budget">
                  Find a plan by budget <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link className="btn btn--ghost btn--sm" to="/products">
                  Browse catalog
                </Link>
              </div>
            </div>
          )}

          <div className="builder-layout">
            <div className="builder-slots">
              {BUILD_SLOTS.map((slot, index) => {
                const part = selected[slot.key]
                const Icon = SLOT_ICONS[slot.key] ?? CircuitBoard
                return (
                  <article className={`builder-slot${part ? ' builder-slot--filled' : ''}`} key={slot.key}>
                    <span className="builder-slot__index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    {part ? (
                      <>
                        <div className="builder-slot__thumb">
                          <PartVisual product={part} size="sm" />
                        </div>
                        <div className="builder-slot__info">
                          <span className="builder-slot__label"><Icon size={13} aria-hidden="true" /> {slot.label}</span>
                          <h3><Link to={`/products/part/${part.id}`}>{part.name}</Link></h3>
                          <Link className="builder-slot__details" to={`/products/part/${part.id}`}>
                            See Details <ArrowRight size={12} aria-hidden="true" />
                          </Link>
                          <p>{formatPartSpecs(part)}</p>
                          <span className="builder-slot__maker">{manufacturerOf(part) || 'FORGE'} · {part.category}</span>
                        </div>
                        <div className="builder-slot__side">
                          <strong>{formatUSD(parsePrice(part.price))}</strong>
                          <div className="builder-slot__buttons">
                            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setPickerSlot(slot.key)}>
                              <Pencil size={13} aria-hidden="true" /> Change
                            </button>
                            <button
                              type="button"
                              className="builder-slot__remove"
                              onClick={() => handleRemove(slot.key, part)}
                              aria-label={`Remove ${slot.label}: ${part.name}`}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="builder-slot__placeholder" aria-hidden="true">
                          <Icon size={22} />
                        </div>
                        <div className="builder-slot__info">
                          <span className="builder-slot__label"><Icon size={13} aria-hidden="true" /> {slot.label}</span>
                          <h3 className="builder-slot__empty-title">No {slot.label.toLowerCase()} selected</h3>
                          <p>{SLOT_HINTS[slot.key]}</p>
                        </div>
                        <div className="builder-slot__side">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm builder-slot__add"
                            onClick={() => setPickerSlot(slot.key)}
                            aria-label={`Choose ${slot.label.toLowerCase()}`}
                            title={`Choose ${slot.label.toLowerCase()}`}
                          >
                            <Plus className="builder-slot__add-icon" size={20} aria-hidden="true" />
                            <span className="builder-slot__add-label">Choose {slot.label.toLowerCase()}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                )
              })}
            </div>

            <aside className="builder-aside" aria-label="Build summary">
              <div className="builder-aside__sticky">
                <CompatibilityPanel evaluation={evaluation} onSlotClick={setPickerSlot} />

                <section className="builder-snapshot panel" aria-label="Build snapshot">
                  <h2>Build snapshot</h2>
                  <dl>
                    <div><dt>CPU cores</dt><dd>{evaluation.metrics.cpuCores || 'N/A'}</dd></div>
                    <div><dt>GPU VRAM</dt><dd>{evaluation.metrics.gpuVramGB ? `${evaluation.metrics.gpuVramGB} GB` : 'N/A'}</dd></div>
                    <div><dt>Memory</dt><dd>{evaluation.metrics.ramGB ? `${evaluation.metrics.ramGB} GB` : 'N/A'}</dd></div>
                    <div><dt>Storage</dt><dd>{evaluation.metrics.storageGB ? `${evaluation.metrics.storageGB} GB` : 'N/A'}</dd></div>
                    <div><dt>PSU listed</dt><dd>{evaluation.metrics.psuWatts ? `${evaluation.metrics.psuWatts} W` : 'N/A'}</dd></div>
                    <div><dt>Parts priced</dt><dd>{formatUSD(evaluation.total)}</dd></div>
                  </dl>
                  <p className="builder-snapshot__note">
                    Snapshot values are read from part specifications. Power draw, GPU length, and cooler height are not verified.
                  </p>
                </section>

                <div className="builder-aside__actions">
                  <form className="builder-save" onSubmit={(event) => saveAccountBuild(event)}>
                    <label className="builder-save__field" htmlFor="builder-saved-build-name">
                      Build name
                      <input
                        id="builder-saved-build-name"
                        type="text"
                        value={savedBuildName}
                        onChange={(event) => {
                          setSavedBuildName(event.target.value)
                          setSavedBuildFeedback(null)
                        }}
                        maxLength={60}
                        placeholder="e.g. Studio workstation"
                        disabled={savedBuildBusy}
                      />
                    </label>
                    <div className="builder-save__actions">
                      <button type="submit" className="btn btn--secondary btn--sm" disabled={savedBuildBusy || !filledCount}>
                        {savedBuildBusy ? 'Saving…' : 'Save as new'}
                      </button>
                      {savedBuild && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={(event) => saveAccountBuild(event, 'update')}
                          disabled={savedBuildBusy || !filledCount}
                        >
                          {savedBuildBusy ? 'Saving…' : 'Update saved build'}
                        </button>
                      )}
                    </div>
                    {savedBuildFeedback && (
                      <p className={`builder-save__feedback builder-save__feedback--${savedBuildFeedback.type}`} role={savedBuildFeedback.type === 'error' ? 'alert' : 'status'}>
                        {savedBuildFeedback.message}
                      </p>
                    )}
                    <p className="builder-save__hint">
                      {savedBuild
                        ? `Loaded account build: ${savedBuild.name}. Changes are not saved until you update it.`
                        : 'Save an incomplete or complete configuration to your FORGE account.'}
                    </p>
                  </form>
                  {canAddBuildToCart ? (
                    customBuildInCart ? (
                      <button type="button" className="btn btn--primary" onClick={openDrawer}>
                        <ShoppingCart size={16} aria-hidden="true" /> In cart · View cart
                      </button>
                    ) : (
                      <button type="button" className="btn btn--primary" onClick={handleAddBuildToCart}>
                        <ShoppingCart size={16} aria-hidden="true" /> Add complete build to cart
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled
                      title={evaluation.complete ? 'Resolve known compatibility conflicts before adding the build to your cart.' : 'Fill all 8 slots before adding the build to your cart.'}
                    >
                      <ShoppingCart size={16} aria-hidden="true" /> Add complete build to cart
                    </button>
                  )}
                  {canAddBuildToCart ? (
                    <Link className="btn btn--secondary" to="/budget">
                      Explore budget plans <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link className="btn btn--primary" to="/budget">
                      Explore budget plans <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                  {filledCount === BUILD_SLOTS.length && (
                    <Link className="btn btn--secondary" to="/games">
                      Check games &amp; software
                    </Link>
                  )}
                  <p className="builder-aside__cart-hint">
                    {!evaluation.complete
                      ? 'Fill all 8 slots to add your build to the cart as one PC package.'
                      : !evaluation.noKnownConflicts
                        ? 'Resolve known compatibility conflicts before adding your build to the cart.'
                        : evaluation.compatible
                          ? 'Adds all 8 parts as a complete build with SKU-verified compatibility.'
                          : 'This build has no known conflict, but some compatibility facts or source verification remain incomplete. Review them before checkout.'}
                  </p>
                  {filledCount > 0 && (
                    <button type="button" className="btn btn--ghost btn--sm builder-aside__clear" onClick={() => setConfirmAction('clear')}>
                      <RotateCcw size={14} aria-hidden="true" /> Clear build
                    </button>
                  )}
                </div>
                <p className="builder-aside__saved"><Check size={13} aria-hidden="true" /> Saved automatically to this browser</p>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <div className="builder-mobile-bar" role="region" aria-label="Build summary">
        <div className="builder-mobile-bar__summary">
          <strong>{formatUSD(evaluation.total)}</strong>
          <span className="builder-mobile-bar__meta">
            <span>{filledCount}/{BUILD_SLOTS.length} parts</span>
            <span className={`builder-mobile-bar__status builder-mobile-bar__status--${mobileStatusTone}`}>
              <span className="builder-mobile-bar__dot" aria-hidden="true" />
              {mobileStatusLabel}
            </span>
          </span>
        </div>
        {canAddBuildToCart ? (
          customBuildInCart ? (
            <button type="button" className="btn btn--primary btn--sm builder-mobile-bar__cta" onClick={openDrawer}>
              <ShoppingCart size={15} aria-hidden="true" /> View cart
            </button>
          ) : (
            <button type="button" className="btn btn--primary btn--sm builder-mobile-bar__cta" onClick={handleAddBuildToCart}>
              <ShoppingCart size={15} aria-hidden="true" /> Add to cart
            </button>
          )
        ) : (
          <button type="button" className="btn btn--primary btn--sm builder-mobile-bar__cta" onClick={handleMobileContinue}>
            {nextMissingSlot ? 'Continue build' : 'Review issues'} <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {pickerSlot && (
        <PartPickerModal
          slot={pickerSlot}
          onClose={() => setPickerSlot(null)}
          onSelected={(part) => handleSelected(pickerSlot, part)}
        />
      )}

      <ConfirmDialog
        open={confirmAction === 'quickStart'}
        title="Replace your current build?"
        description={`This loads the $1,200 balanced gaming plan into the Builder and replaces the ${filledCount} ${filledCount === 1 ? 'part' : 'parts'} currently in your saved build. You can still change every part afterward.`}
        confirmLabel="Replace build"
        cancelLabel="Keep my build"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'clear'}
        title="Clear your current build?"
        description={`This removes all ${filledCount} selected ${filledCount === 1 ? 'part' : 'parts'} from your saved build in this browser. Your cart is not affected.`}
        confirmLabel="Clear build"
        cancelLabel="Keep build"
        tone="danger"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  )
}
