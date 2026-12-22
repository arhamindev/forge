import gamesData from '../data/games.json'
import prebuiltsData from '../data/prebuilts.json'
import { getCatalogProducts } from '@shared/catalog.js'

const API_BASE = (import.meta.env.VITE_AGENT_API_URL || '').replace(/\/$/, '')
let catalogData = null

export class CatalogServiceError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'CatalogServiceError'
    this.status = status
  }
}

export async function loadCatalog(signal) {
  let response
  try {
    response = await fetch(`${API_BASE}/api/catalog`, { signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new CatalogServiceError('The FORGE catalog service is not reachable right now.')
  }

  if (!response.ok) {
    throw new CatalogServiceError('The FORGE catalog could not be loaded.', response.status)
  }

  let data
  try {
    data = await response.json()
    getCatalogProducts(data)
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new CatalogServiceError('The FORGE catalog response is invalid.', response.status)
  }

  catalogData = data
  return catalogData
}

export function getCatalogSync() {
  if (!catalogData) throw new Error('The FORGE catalog has not been loaded.')
  return catalogData
}

export async function getDemoParts(signal) {
  const catalog = catalogData ?? await loadCatalog(signal)
  return getCatalogProducts(catalog)
}

export function getPartsSync() {
  return getCatalogProducts(getCatalogSync())
}

export async function getDemoProfiles() {
  return gamesData
}

export function getProfilesSync() {
  return gamesData
}

export function getPrebuiltsSync() {
  return prebuiltsData
}
