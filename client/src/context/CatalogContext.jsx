import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getCatalogProducts } from '@shared/catalog.js'
import { loadCatalog } from '../services/catalog.js'

const CatalogContext = createContext(null)

export function CatalogProvider({ children }) {
  const [catalog, setCatalog] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setError('')
    loadCatalog(controller.signal)
      .then((data) => {
        setCatalog(data)
        setStatus('ready')
      })
      .catch((loadError) => {
        if (loadError?.name === 'AbortError') return
        setError(loadError?.message || 'The FORGE catalog could not be loaded.')
        setStatus('error')
      })
    return () => controller.abort()
  }, [attempt])

  const products = useMemo(() => (catalog ? getCatalogProducts(catalog) : []), [catalog])
  const retry = useCallback(() => setAttempt((current) => current + 1), [])
  const value = useMemo(() => ({ catalog, products, status, error, retry }), [catalog, products, status, error, retry])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export function useCatalog() {
  const context = useContext(CatalogContext)
  if (!context) throw new Error('useCatalog must be used inside CatalogProvider')
  return context
}
