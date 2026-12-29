import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { BUILD_SLOTS, checkBuild, parsePrice } from '@shared/buildEngine.js'
import { useCatalog } from './CatalogContext.jsx'

const STORAGE_KEY = 'forge.cart.v1'
const MAX_PART_QTY = 10
const CartContext = createContext(null)

function clampQty(value) {
  const numeric = Math.floor(Number(value))
  if (!Number.isFinite(numeric) || numeric < 1) return 1
  return Math.min(MAX_PART_QTY, numeric)
}

function buildEntryFromSource(source, partsById) {
  if (!source) return null
  const rawIds = Array.isArray(source.partIds)
    ? source.partIds
    : Array.isArray(source.slotItems)
      ? source.slotItems.map((item) => item?.part?.id ?? item?.partId)
      : []
  const selected = {}
  for (const partId of rawIds) {
    const part = partsById.get(partId)
    if (!part) continue
    const slot = BUILD_SLOTS.find((item) => item.category === part.category)
    if (!slot || selected[slot.key]) return null
    selected[slot.key] = part
  }
  if (Object.keys(selected).length !== BUILD_SLOTS.length) return null
  const evaluation = checkBuild(selected)
  if (!evaluation.usable) return null
  const partIds = BUILD_SLOTS.map((slot) => selected[slot.key].id)
  return {
    id: `build:${partIds.join('|')}`,
    kind: 'build',
    partIds,
    name: typeof source.name === 'string' && source.name.trim() ? source.name.trim() : 'Complete FORGE build',
    useCaseLabel: typeof source.useCaseLabel === 'string' && source.useCaseLabel.trim() ? source.useCaseLabel.trim() : 'Custom build',
    strategyName: typeof source.strategyName === 'string' && source.strategyName.trim() ? source.strategyName.trim() : 'FORGE configuration',
    budget: Number.isFinite(Number(source.budget)) && Number(source.budget) > 0 ? Math.round(Number(source.budget)) : null,
    compatibilityStatus: evaluation.compatibilityStatus,
  }
}

function normalizeEntries(input, partsById) {
  if (!Array.isArray(input)) return []
  const result = []
  const seen = new Set()
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue
    if (raw.kind === 'part') {
      const part = partsById.get(raw.partId)
      if (!part || seen.has(`part:${part.id}`)) continue
      const id = `part:${part.id}`
      seen.add(id)
      result.push({ id, kind: 'part', partId: part.id, qty: clampQty(raw.qty) })
      continue
    }
    if (raw.kind === 'build') {
      const entry = buildEntryFromSource(raw, partsById)
      if (!entry || seen.has(entry.id)) continue
      seen.add(entry.id)
      result.push(entry)
    }
  }
  return result
}

function entriesEquivalent(first, second) {
  if (first.length !== second.length) return false
  return first.every((entry, index) => {
    const other = second[index]
    if (entry.id !== other.id || entry.kind !== other.kind) return false
    if (entry.kind === 'part') return entry.partId === other.partId && entry.qty === other.qty
    return entry.name === other.name
      && entry.useCaseLabel === other.useCaseLabel
      && entry.strategyName === other.strategyName
      && entry.budget === other.budget
      && entry.compatibilityStatus === other.compatibilityStatus
      && entry.partIds.length === other.partIds.length
      && entry.partIds.every((partId, partIndex) => partId === other.partIds[partIndex])
  })
}

function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function CartProvider({ children }) {
  const { products, status } = useCatalog()
  const partsById = useMemo(() => new Map(products.map((part) => [part.id, part])), [products])
  const [entries, setEntries] = useState([])
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [hydrated, setHydrated] = useState(false)
  const hydrationStarted = useRef(false)

  useEffect(() => {
    if (status !== 'ready' || hydrationStarted.current) return
    hydrationStarted.current = true
    setEntries(normalizeEntries(readStoredCart(), partsById))
    setHydrated(true)
  }, [status, partsById])

  useEffect(() => {
    if (status !== 'ready' || !hydrated) return
    setEntries((current) => {
      const reconciled = normalizeEntries(current, partsById)
      return entriesEquivalent(current, reconciled) ? current : reconciled
    })
  }, [status, partsById, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    } catch {
      // Local storage can be unavailable in private or restricted browser contexts.
    }
  }, [entries, hydrated])

  const addPartToCart = useCallback((part, amount = 1) => {
    if (!part || !partsById.has(part.id)) return { status: 'invalid' }
    const increment = clampQty(amount)
    const id = `part:${part.id}`
    let status = 'added'
    setEntries((current) => {
      const existing = current.find((entry) => entry.id === id)
      if (existing) {
        status = 'updated'
        return current.map((entry) => (entry.id === id
          ? { ...entry, qty: Math.min(MAX_PART_QTY, entry.qty + increment) }
          : entry))
      }
      return [...current, { id, kind: 'part', partId: part.id, qty: increment }]
    })
    return { status, id }
  }, [partsById])

  const addBuildToCart = useCallback((source) => {
    const entry = buildEntryFromSource(source, partsById)
    if (!entry) return { status: 'incomplete' }
    setEntries((current) => {
      if (current.some((item) => item.id === entry.id)) return current
      return [...current, entry]
    })
    return { status: 'added', id: entry.id }
  }, [partsById])

  const updateQty = useCallback((id, qty) => {
    const numeric = Math.floor(Number(qty))
    setEntries((current) => {
      if (!Number.isFinite(numeric) || numeric < 1) return current.filter((entry) => entry.id !== id)
      return current.map((entry) => (entry.id === id && entry.kind === 'part'
        ? { ...entry, qty: Math.min(MAX_PART_QTY, numeric) }
        : entry))
    })
  }, [])

  const removeEntry = useCallback((id) => {
    setEntries((current) => current.filter((entry) => entry.id !== id))
  }, [])

  const clearCart = useCallback(() => setEntries([]), [])
  const openDrawer = useCallback(() => setIsDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), [])

  const lines = useMemo(() => entries.map((entry) => {
    if (entry.kind === 'part') {
      const part = partsById.get(entry.partId)
      if (!part) return null
      const unitPrice = parsePrice(part.price)
      return { ...entry, part, unitPrice, total: unitPrice * entry.qty }
    }
    const parts = entry.partIds.map((partId) => partsById.get(partId)).filter(Boolean)
    const selected = Object.fromEntries(parts.map((part) => [BUILD_SLOTS.find((slot) => slot.category === part.category)?.key, part]))
    const evaluation = checkBuild(selected)
    return {
      ...entry,
      parts,
      compatibilityStatus: evaluation.compatibilityStatus,
      compatibilityIssues: evaluation.issues,
      total: parts.reduce((sum, part) => sum + parsePrice(part.price), 0),
    }
  }).filter(Boolean), [entries, partsById])

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + line.total, 0), [lines])
  const itemCount = useMemo(
    () => lines.reduce((sum, line) => sum + (line.kind === 'part' ? line.qty : 1), 0),
    [lines],
  )

  const value = useMemo(() => ({
    entries,
    lines,
    itemCount,
    subtotal,
    isDrawerOpen,
    hydrated,
    addPartToCart,
    addBuildToCart,
    updateQty,
    removeEntry,
    clearCart,
    openDrawer,
    closeDrawer,
    partQuantity: (partId) => entries.find((entry) => entry.kind === 'part' && entry.partId === partId)?.qty ?? 0,
    isBuildInCart: (source) => {
      const entry = buildEntryFromSource(source, partsById)
      return Boolean(entry && entries.some((item) => item.id === entry.id))
    },
  }), [entries, lines, itemCount, subtotal, isDrawerOpen, hydrated, addPartToCart, addBuildToCart, updateQty, removeEntry, clearCart, openDrawer, closeDrawer, partsById])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}
