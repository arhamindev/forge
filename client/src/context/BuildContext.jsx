import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { BUILD_SLOTS, categoryToSlot, checkBuild, getSlotForPart } from '@shared/buildEngine.js'
import { useCatalog } from './CatalogContext.jsx'

const STORAGE_KEY = 'forge.build.v1'
const BuildContext = createContext(null)

function normalizeSelected(input, partsById) {
  const result = {}
  if (!input || typeof input !== 'object') return result
  for (const [slotKey, value] of Object.entries(input)) {
    const partId = typeof value === 'string' ? value : value?.id
    const part = partsById.get(partId)
    if (!part) continue
    const slot = getSlotForPart(part)
    if (slot && slot === slotKey) result[slot] = part
  }
  return result
}

function reconcileSelected(current, partsById) {
  const next = normalizeSelected(current, partsById)
  const currentKeys = Object.keys(current)
  const nextKeys = Object.keys(next)
  if (currentKeys.length === nextKeys.length && currentKeys.every((key) => current[key] === next[key])) {
    return current
  }
  return next
}

function readStoredBuild() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function BuildProvider({ children }) {
  const { products, status } = useCatalog()
  const partsById = useMemo(() => new Map(products.map((part) => [part.id, part])), [products])
  const [selected, setSelected] = useState({})
  const [hydrated, setHydrated] = useState(false)
  const [savedBuild, setSavedBuild] = useState(null)
  const hydrationStarted = useRef(false)

  useEffect(() => {
    if (status !== 'ready' || hydrationStarted.current) return
    hydrationStarted.current = true
    setSelected(normalizeSelected(readStoredBuild(), partsById))
    setHydrated(true)
  }, [status, partsById])

  useEffect(() => {
    if (status !== 'ready' || !hydrated) return
    setSelected((current) => reconcileSelected(current, partsById))
  }, [status, partsById, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      const ids = Object.fromEntries(Object.entries(selected).map(([slot, part]) => [slot, part.id]))
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
    } catch {
      // Local storage can be unavailable in private or restricted browser contexts.
    }
  }, [selected, hydrated])

  const setSlot = useCallback((slotKey, part) => {
    if (!part) {
      setSelected((current) => {
        const next = { ...current }
        delete next[slotKey]
        return next
      })
      return
    }
    const catalogPart = partsById.get(part.id)
    if (!catalogPart) return
    const slot = getSlotForPart(catalogPart)
    if (!slot) return
    setSelected((current) => ({ ...current, [slot]: catalogPart }))
  }, [partsById])

  const addPart = useCallback((part) => {
    const catalogPart = partsById.get(part?.id)
    if (!catalogPart) return null
    const slot = getSlotForPart(catalogPart)
    if (!slot) return null
    setSelected((current) => ({ ...current, [slot]: catalogPart }))
    return slot
  }, [partsById])

  const removeSlot = useCallback((slotKey) => {
    setSelected((current) => {
      const next = { ...current }
      delete next[slotKey]
      return next
    })
  }, [])

  const clearBuild = useCallback(() => {
    setSelected({})
    setSavedBuild(null)
  }, [])

  const loadBuild = useCallback((input) => {
    setSelected(normalizeSelected(input, partsById))
    setSavedBuild(null)
  }, [partsById])

  const loadSavedBuild = useCallback((input, build) => {
    setSelected(normalizeSelected(input, partsById))
    setSavedBuild({ id: build.id, name: build.name })
  }, [partsById])

  const markSavedBuild = useCallback((build) => {
    setSavedBuild({ id: build.id, name: build.name })
  }, [])

  const updateSavedBuildAssociation = useCallback((build) => {
    setSavedBuild((current) => current?.id === build.id ? { id: build.id, name: build.name } : current)
  }, [])

  const clearSavedBuildAssociation = useCallback((buildId = null) => {
    setSavedBuild((current) => buildId && current?.id !== buildId ? current : null)
  }, [])

  const loadFromArray = useCallback((parts = []) => {
    const next = {}
    for (const part of parts) {
      const catalogPart = partsById.get(part?.id)
      const slot = catalogPart ? getSlotForPart(catalogPart) : null
      if (slot) next[slot] = catalogPart
    }
    setSelected(next)
    setSavedBuild(null)
  }, [partsById])

  const selectedParts = useMemo(
    () => BUILD_SLOTS.map((slot) => selected[slot.key]).filter(Boolean),
    [selected],
  )

  const evaluation = useMemo(() => checkBuild(selected), [selected])

  const value = useMemo(() => ({
    selected,
    selectedParts,
    evaluation,
    hydrated,
    savedBuild,
    setSlot,
    addPart,
    removeSlot,
    clearBuild,
    loadBuild,
    loadSavedBuild,
    markSavedBuild,
    updateSavedBuildAssociation,
    clearSavedBuildAssociation,
    loadFromArray,
    isSelected: (partId) => selectedParts.some((part) => part.id === partId),
  }), [
    selected,
    selectedParts,
    evaluation,
    hydrated,
    savedBuild,
    setSlot,
    addPart,
    removeSlot,
    clearBuild,
    loadBuild,
    loadSavedBuild,
    markSavedBuild,
    updateSavedBuildAssociation,
    clearSavedBuildAssociation,
    loadFromArray,
  ])

  return <BuildContext.Provider value={value}>{children}</BuildContext.Provider>
}

export function useBuild() {
  const context = useContext(BuildContext)
  if (!context) throw new Error('useBuild must be used inside BuildProvider')
  return context
}

export { categoryToSlot }
