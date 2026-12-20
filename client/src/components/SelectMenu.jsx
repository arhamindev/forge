import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import './SelectMenu.css'

export default function SelectMenu({
  value,
  onChange,
  options,
  ariaLabel,
  className = '',
  menuClassName = '',
  placeholder = 'Select',
}) {
  const [open, setOpen] = useState(false)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const [position, setPosition] = useState(null)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const listId = useId()
  const selected = options.find((option) => option.value === value) ?? options[0]

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false)
    setPosition(null)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  const commit = useCallback((option) => {
    if (!option) return
    onChange?.(option.value)
    setOpen(false)
    setPosition(null)
    triggerRef.current?.focus()
  }, [onChange])

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const width = Math.max(rect.width, 180)
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    const spaceBelow = window.innerHeight - rect.bottom - 14
    const spaceAbove = rect.top - 14
    const estimatedHeight = options.length * 40 + 16
    const openUp = spaceBelow < Math.min(estimatedHeight, 240) && spaceAbove > spaceBelow
    if (openUp) {
      setPosition({ left, width, bottom: window.innerHeight - rect.top + 6, maxHeight: Math.max(120, spaceAbove) })
    } else {
      setPosition({ left, width, top: rect.bottom + 6, maxHeight: Math.max(120, spaceBelow) })
    }
  }, [options.length])

  useLayoutEffect(() => {
    if (!open) return undefined
    updatePosition()
    const handleReposition = (event) => {
      if (menuRef.current?.contains(event.target)) return
      updatePosition()
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', handleReposition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', handleReposition, true)
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (rootRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return
      closeMenu()
    }
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [open, closeMenu])

  useEffect(() => {
    if (!open) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeMenu(true)
        return
      }
      if (event.key === 'Tab') {
        closeMenu()
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        event.stopPropagation()
        setActiveIndex((index) => (index + 1) % options.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        setActiveIndex((index) => (index - 1 + options.length) % options.length)
        return
      }
      if (event.key === 'Home') {
        event.preventDefault()
        event.stopPropagation()
        setActiveIndex(0)
        return
      }
      if (event.key === 'End') {
        event.preventDefault()
        event.stopPropagation()
        setActiveIndex(options.length - 1)
        return
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        event.stopPropagation()
        commit(options[activeIndex])
      }
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [open, activeIndex, options, closeMenu, commit])

  function openMenu() {
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  function handleTriggerKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu()
    }
  }

  return (
    <div className={`select-menu ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`select-menu__trigger${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="select-menu__value">{selected?.label ?? placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" className="select-menu__chevron" />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          id={listId}
          className={`select-menu__list ${menuClassName}`.trim()}
          role="listbox"
          aria-label={ariaLabel}
          style={position}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            const isActive = index === activeIndex
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`select-menu__option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option)}
              >
                <span>{option.label}</span>
                {isSelected && <Check size={14} aria-hidden="true" />}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}
