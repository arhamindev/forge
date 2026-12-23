const API_BASE = (import.meta.env.VITE_AGENT_API_URL || '').replace(/\/$/, '')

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
    throw Object.assign(new Error('The FORGE development account service is not reachable.'), { code: 'offline' })
  }
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    const error = data?.error
    throw Object.assign(
      new Error(error?.message || 'The development account service could not complete that request.'),
      { code: error?.code || 'server', status: response.status, fields: error?.fields || null },
    )
  }
  return data
}

export const devAuthApi = {
  me: (signal) => request('/api/dev/session', { signal }),
  login: (payload) => request('/api/dev/session', { method: 'POST', body: payload }),
  logout: () => request('/api/dev/session/logout', { method: 'POST', body: {} }),
}
