const API_BASE = (import.meta.env.VITE_AGENT_API_URL || '').replace(/\/$/, '')

export class AuthServiceError extends Error {
  constructor(message, code = 'server', status = 0, fields = null) {
    super(message)
    this.name = 'AuthServiceError'
    this.code = code
    this.status = status
    this.fields = fields
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new AuthServiceError('The FORGE account service is not reachable right now. Check your connection and try again.', 'offline')
  }
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    const error = data?.error
    throw new AuthServiceError(
      error?.message || 'Something went wrong. Please try again.',
      error?.code || 'server',
      response.status,
      error?.fields || null,
    )
  }
  return data
}

export const authApi = {
  me: (signal) => request('/api/auth/me', { signal }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),
  updateProfile: (payload) => request('/api/auth/profile', { method: 'PUT', body: payload }),
  forgotPassword: (payload) => request('/api/auth/forgot-password', { method: 'POST', body: payload }),
  createOrder: (payload) => request('/api/orders', { method: 'POST', body: payload }),
  listOrders: (signal) => request('/api/orders', { signal }),
  listSavedBuilds: (signal) => request('/api/builds', { signal }),
  createSavedBuild: (payload) => request('/api/builds', { method: 'POST', body: payload }),
  updateSavedBuild: (buildId, payload) => request(`/api/builds/${encodeURIComponent(buildId)}`, { method: 'PUT', body: payload }),
  deleteSavedBuild: (buildId) => request(`/api/builds/${encodeURIComponent(buildId)}`, { method: 'DELETE' }),
}
