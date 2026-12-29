export function createRateLimiter({ limit, windowMs, now = Date.now, cleanupIntervalMs = 60_000 }) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('Rate limit must be a positive integer.')
  if (!Number.isFinite(windowMs) || windowMs < 1) throw new RangeError('Rate-limit window must be positive.')
  if (!Number.isFinite(cleanupIntervalMs) || cleanupIntervalMs < 1) {
    throw new RangeError('Rate-limit cleanup interval must be positive.')
  }

  const attemptsByClient = new Map()
  let lastCleanup = 0

  function removeExpiredEntries(currentTime) {
    if (currentTime - lastCleanup < cleanupIntervalMs) return
    const cutoff = currentTime - windowMs
    for (const [clientId, attempts] of attemptsByClient) {
      const activeAttempts = attempts.filter((timestamp) => timestamp > cutoff)
      if (activeAttempts.length) attemptsByClient.set(clientId, activeAttempts)
      else attemptsByClient.delete(clientId)
    }
    lastCleanup = currentTime
  }

  return {
    consume(clientId) {
      const currentTime = now()
      removeExpiredEntries(currentTime)
      const key = typeof clientId === 'string' && clientId ? clientId : 'unknown'
      const cutoff = currentTime - windowMs
      const attempts = (attemptsByClient.get(key) || []).filter((timestamp) => timestamp > cutoff)
      if (attempts.length >= limit) {
        attemptsByClient.set(key, attempts)
        return Math.max(1, Math.ceil((attempts[0] + windowMs - currentTime) / 1000))
      }
      attempts.push(currentTime)
      attemptsByClient.set(key, attempts)
      return null
    },
  }
}
