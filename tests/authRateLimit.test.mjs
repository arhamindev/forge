import test from 'node:test'
import assert from 'node:assert/strict'
import { createRateLimiter } from '../server/src/services/authRateLimit.js'

test('rate limiter enforces a rolling window per client and returns retry seconds', () => {
  let currentTime = 100_000
  const limiter = createRateLimiter({
    limit: 2,
    windowMs: 15_000,
    cleanupIntervalMs: 1_000,
    now: () => currentTime,
  })

  assert.equal(limiter.consume('client-a'), null)
  assert.equal(limiter.consume('client-a'), null)
  assert.equal(limiter.consume('client-a'), 15)
  assert.equal(limiter.consume('client-b'), null)

  currentTime += 14_001
  assert.equal(limiter.consume('client-a'), 1)
  currentTime += 999
  assert.equal(limiter.consume('client-a'), null)
})

test('rate limiter removes expired client buckets during periodic request cleanup', () => {
  let currentTime = 10_000
  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 1_000,
    cleanupIntervalMs: 1_000,
    now: () => currentTime,
  })

  assert.equal(limiter.consume('short-lived-client'), null)
  currentTime += 1_000
  assert.equal(limiter.consume('another-client'), null)
  currentTime += 1_000
  assert.equal(limiter.consume('third-client'), null)
  assert.equal(limiter.consume('short-lived-client'), null)
})
