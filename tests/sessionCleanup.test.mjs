import test from 'node:test'
import assert from 'node:assert/strict'
import { startSessionCleanup } from '../server/src/services/sessionCleanup.js'

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function waitFor(predicate) {
  const deadline = Date.now() + 500
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error('Timed out waiting for session cleanup.')
    await delay(5)
  }
}

test('session cleanup runs immediately, skips overlapping runs, and stops with its timer', async () => {
  let calls = 0
  let releaseFirst
  const repository = {
    deleteExpiredSessions() {
      calls += 1
      if (calls === 1) return new Promise((resolve) => { releaseFirst = resolve })
      return Promise.resolve(0)
    },
  }
  const stop = startSessionCleanup(repository, { intervalMs: 10, logger: { error() {} } })
  try {
    await waitFor(() => calls === 1)
    await delay(35)
    assert.equal(calls, 1)

    releaseFirst(0)
    await waitFor(() => calls > 1)
    await stop()
    const callsAtStop = calls
    await delay(25)
    assert.equal(calls, callsAtStop)
  } finally {
    releaseFirst?.(0)
    await stop()
  }
})

test('session cleanup logs failures and retries later without rejecting', async () => {
  let calls = 0
  const loggedErrors = []
  const stop = startSessionCleanup({
    async deleteExpiredSessions() {
      calls += 1
      if (calls === 1) throw new Error('temporary database failure')
      return 0
    },
  }, {
    intervalMs: 10,
    logger: { error(message) { loggedErrors.push(message) } },
  })
  try {
    await waitFor(() => calls >= 2)
    assert.equal(loggedErrors.length, 1)
    assert.match(loggedErrors[0], /temporary database failure/)
  } finally {
    await stop()
  }
})

test('session cleanup does not start without a database repository method', async () => {
  const stop = startSessionCleanup(null, { intervalMs: 10 })
  await stop()
})
