export const SESSION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000

export function startSessionCleanup(authRepository, {
  intervalMs = SESSION_CLEANUP_INTERVAL_MS,
  logger = console,
} = {}) {
  if (typeof authRepository?.deleteExpiredSessions !== 'function') return async () => {}
  if (!Number.isFinite(intervalMs) || intervalMs < 1) {
    throw new RangeError('Session cleanup interval must be positive.')
  }

  let stopped = false
  let running = false
  let currentRun = Promise.resolve()

  function runCleanup() {
    if (stopped || running) return currentRun
    running = true
    currentRun = Promise.resolve()
      .then(() => authRepository.deleteExpiredSessions())
      .catch((error) => {
        logger.error(`FORGE expired-session cleanup failed: ${error?.message || 'Unknown cleanup error'}`)
      })
      .finally(() => {
        running = false
      })
    return currentRun
  }

  const timer = setInterval(() => {
    void runCleanup()
  }, intervalMs)
  timer.unref?.()
  void runCleanup()

  let stopPromise
  return () => {
    stopped = true
    clearInterval(timer)
    if (!stopPromise) stopPromise = currentRun
    return stopPromise
  }
}
