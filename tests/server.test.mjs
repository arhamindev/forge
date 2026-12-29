import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createForgeServer } from '../server/src/server.js'
import { startServer as startAppServer } from '../server/src/app.js'
import { createCatalogPool } from './helpers/catalogPool.mjs'
import { createMemoryAuthRepository } from './helpers/memoryAuthRepository.mjs'

const CATALOG = JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8'))

const savedApiKey = process.env.AI_API_KEY
delete process.env.AI_API_KEY
after(() => {
  if (savedApiKey !== undefined) process.env.AI_API_KEY = savedApiKey
})

async function startServer(options = {}) {
  const server = createForgeServer({ dbPool: createCatalogPool(CATALOG), ...options })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  return {
    server,
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

test('API endpoints answer health, status, and local chat requests', async () => {
  const { base, close } = await startServer({ env: {} })
  try {
    const health = await fetch(`${base}/api/health`)
    assert.equal(health.status, 200)
    const healthBody = await health.json()
    assert.equal(healthBody.status, 'ok')
    assert.equal(healthBody.service, 'forge-api')
    assert.equal(typeof healthBody.timestamp, 'string')

    const status = await fetch(`${base}/api/agent/status`)
    assert.equal(status.status, 200)
    const statusBody = await status.json()
    assert.equal(statusBody.mode, 'local')
    assert.equal(statusBody.aiConfigured, false)
    assert.equal(statusBody.model, null)
    assert.match(statusBody.disclaimer, /local data-driven guide/i)
    assert.equal(JSON.stringify(statusBody).includes('apiKey'), false)

    const chat = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Review my current build' }],
        context: {
          page: { page: 'builder', pageLabel: 'PC Builder' },
          build: { items: [], total: 0, complete: false, compatible: true, missingSlots: ['cpu', 'motherboard'], metrics: {}, issues: [] },
        },
      }),
    })
    assert.equal(chat.status, 200)
    const chatBody = await chat.json()
    assert.equal(chatBody.mode, 'local')
    assert.match(chatBody.reply, /empty/i)
    assert.ok(chatBody.actions.some((action) => action.to === '/builder'))
    assert.ok(Array.isArray(chatBody.suggestions))

    const budgetChat = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'What can I build with a $1,200 gaming PC?' }] }),
    })
    assert.equal(budgetChat.status, 200)
    const budgetBody = await budgetChat.json()
    assert.match(budgetBody.reply, /Budget plans for \$1,200 · Gaming/)
  } finally {
    await close()
  }
})

test('API validates payloads, methods, routes, CORS, and body size', async () => {
  const { base, close } = await startServer({ env: {} })
  try {
    const getChat = await fetch(`${base}/api/agent/chat`)
    assert.equal(getChat.status, 405)
    assert.equal(getChat.headers.get('allow'), 'POST')
    assert.equal((await getChat.json()).error.code, 'method_not_allowed')

    const postHealth = await fetch(`${base}/api/health`, { method: 'POST' })
    assert.equal(postHealth.status, 405)
    assert.equal(postHealth.headers.get('allow'), 'GET')

    const unknown = await fetch(`${base}/api/does-not-exist`)
    assert.equal(unknown.status, 404)
    assert.equal((await unknown.json()).error.code, 'not_found')

    const badJson = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not valid json',
    })

    assert.equal(badJson.status, 400)
    assert.equal((await badJson.json()).error.code, 'invalid_json')

    const emptyMessages = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    })
    assert.equal(emptyMessages.status, 400)
    assert.equal((await emptyMessages.json()).error.code, 'invalid_messages')

    const assistantLast = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'assistant', content: 'hello' }] }),
    })
    assert.equal(assistantLast.status, 400)
    assert.equal((await assistantLast.json()).error.code, 'invalid_messages')

    const arrayBody = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ role: 'user', content: 'hi' }]),
    })
    assert.equal(arrayBody.status, 400)
    assert.equal((await arrayBody.json()).error.code, 'invalid_body')

    const tooLarge = await fetch(`${base}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(70000) }] }),
    })
    assert.equal(tooLarge.status, 413)
    assert.equal((await tooLarge.json()).error.code, 'payload_too_large')

    const preflight = await fetch(`${base}/api/agent/chat`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' },
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173')

    const deniedOrigin = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } })
    assert.equal(deniedOrigin.status, 200)
    assert.equal(deniedOrigin.headers.get('access-control-allow-origin'), null)
  } finally {
    await close()
  }
})

test('development mock authentication routes are unavailable regardless of environment flags', async () => {
  for (const env of [{}, { FORGE_DEV_AUTH: 'true' }, { NODE_ENV: 'production', FORGE_DEV_AUTH: 'true' }]) {
    const { base, close } = await startServer({ env })
    try {
      for (const [method, path] of [
        ['GET', '/api/dev/session'],
        ['POST', '/api/dev/session'],
        ['POST', '/api/dev/session/logout'],
      ]) {
        const response = await fetch(`${base}${path}`, { method })
        assert.equal(response.status, 404, `${method} ${path} should not be registered`)
      }
    } finally {
      await close()
    }
  }
})

test('CORS_ORIGIN can replace the default dev allowlist', async () => {
  const { base, close } = await startServer({ env: { CORS_ORIGIN: 'https://allowed.example' } })
  try {
    const allowed = await fetch(`${base}/api/health`, { headers: { Origin: 'https://allowed.example' } })
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://allowed.example')
    const denied = await fetch(`${base}/api/health`, { headers: { Origin: 'http://localhost:5173' } })
    assert.equal(denied.headers.get('access-control-allow-origin'), null)
  } finally {
    await close()
  }
})

test('login and registration rate limits use the socket IP, return Retry-After, and stay route-specific', async () => {
  const { base, close } = await startServer({ env: {} })
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `198.51.100.${attempt + 1}`,
        },
        body: '{}',
      })
      assert.equal(response.status, 400)
    }

    const limitedLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.200' },
      body: '{}',
    })
    assert.equal(limitedLogin.status, 429)
    assert.deepEqual(await limitedLogin.json(), {
      error: {
        code: 'rate_limited',
        message: 'Too many authentication attempts. Try again later.',
      },
    })
    const loginRetryAfter = Number(limitedLogin.headers.get('retry-after'))
    assert.ok(Number.isInteger(loginRetryAfter) && loginRetryAfter >= 1 && loginRetryAfter <= 900)

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `192.0.2.${attempt + 1}`,
        },
        body: '{}',
      })
      assert.equal(response.status, 400)
    }

    const limitedRegistration = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.201' },
      body: '{}',
    })
    assert.equal(limitedRegistration.status, 429)
    const registrationRetryAfter = Number(limitedRegistration.headers.get('retry-after'))
    assert.ok(Number.isInteger(registrationRetryAfter) && registrationRetryAfter >= 1 && registrationRetryAfter <= 900)
    assert.equal((await limitedRegistration.json()).error.code, 'rate_limited')

    for (let attempt = 0; attempt < 11; attempt += 1) {
      const logout = await fetch(`${base}/api/auth/logout`, { method: 'POST' })
      assert.equal(logout.status, 200)
    }
  } finally {
    await close()
  }
})

test('wildcard CORS does not grant credentialed access to arbitrary origins', async () => {
  const { base, close } = await startServer({
    env: { CORS_ORIGIN: '*' },
    authRepository: createMemoryAuthRepository(),
  })
  try {
    const response = await fetch(`${base}/api/auth/me`, {
      headers: { Origin: 'https://untrusted.example', Cookie: 'forge_session=opaque' },
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    assert.equal(response.headers.get('access-control-allow-credentials'), null)

    const mutation = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://untrusted.example' },
    })
    assert.equal(mutation.status, 403)
    assert.equal((await mutation.json()).error.code, 'untrusted_origin')
  } finally {
    await close()
  }
})

test('production authentication cookies are Secure by default', async () => {
  const { base, close } = await startServer({
    env: { NODE_ENV: 'production' },
    authRepository: createMemoryAuthRepository(),
  })
  try {
    const response = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Production Test',
        email: 'production-test@example.com',
        phone: '+1 555 010 0123',
        country: 'United States',
        city: 'Austin',
        areaCode: '78701',
        address: '12 Cedar Lane',
        password: 'forgepass1',
        confirmPassword: 'forgepass1',
      }),
    })
    assert.equal(response.status, 201)
    assert.match(response.headers.get('set-cookie'), /;\s*Secure(?:;|$)/i)
  } finally {
    await close()
  }
})

test('cookie-authenticated mutation routes reject untrusted browser origins', async () => {
  const { base, close } = await startServer({
    env: {},
    authRepository: createMemoryAuthRepository(),
  })
  try {
    const denied = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
    })
    assert.equal(denied.status, 403)
    assert.equal((await denied.json()).error.code, 'untrusted_origin')

    const sameOrigin = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: base },
    })
    assert.equal(sameOrigin.status, 200)

    const configuredDevOrigin = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173' },
    })
    assert.equal(configuredDevOrigin.status, 200)

    const nonBrowser = await fetch(`${base}/api/auth/logout`, { method: 'POST' })
    assert.equal(nonBrowser.status, 200)
  } finally {
    await close()
  }
})

test('authentication fails closed when no PostgreSQL-backed repository is available', async () => {
  const { base, close } = await startServer({ env: {}, dbPool: null, authRepository: null })
  try {
    const health = await fetch(`${base}/api/health`)
    assert.equal(health.status, 200)

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'person@example.com', password: 'validpass1' }),
    })
    assert.equal(login.status, 503)
    assert.equal((await login.json()).error.code, 'auth_unavailable')
    assert.equal(login.headers.get('set-cookie'), null)
  } finally {
    await close()
  }
})

test('startup verifies PostgreSQL before listening', async () => {
  let queryCount = 0
  let endCount = 0
  let finishEnd
  let errorHandler = null
  const dbPool = {
    on(event, handler) {
      if (event === 'error') errorHandler = handler
      return this
    },
    async query(sql) {
      assert.equal(sql, 'SELECT 1')
      queryCount += 1
      return { rows: [{ '?column?': 1 }] }
    },
    end() {
      endCount += 1
      return new Promise((resolve) => { finishEnd = resolve })
    },
  }

  const server = await startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
    migrationRunner: async (pool) => assert.equal(pool, dbPool),
  })
  try {
    assert.equal(queryCount, 1)
    assert.equal(server.dbPool, dbPool)
    assert.equal(typeof errorHandler, 'function')
    assert.equal(server.listening, true)
    const firstShutdown = server.shutdown()
    const secondShutdown = server.shutdown()
    assert.equal(firstShutdown, secondShutdown)
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(endCount, 1)
    let shutdownComplete = false
    firstShutdown.then(() => { shutdownComplete = true })
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(shutdownComplete, false)
    finishEnd()
    await firstShutdown
    assert.equal(endCount, 1)
  } finally {
    if (server.listening) await new Promise((resolve) => server.close(resolve))
  }
})

test('production lifecycle can start immediate session cleanup and stops it before pool shutdown', async () => {
  let cleanupCalls = 0
  let endCount = 0
  const dbPool = {
    on() {},
    async query(sql) {
      if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }] }
      if (sql === 'DELETE FROM sessions WHERE expires_at <= now()') {
        cleanupCalls += 1
        return { rowCount: 0 }
      }
      throw new Error(`Unexpected lifecycle query: ${sql}`)
    },
    async end() {
      endCount += 1
    },
  }

  const server = await startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
    migrationRunner: async () => {},
    sessionCleanupEnabled: true,
    sessionCleanupIntervalMs: 15,
  })
  try {
    const deadline = Date.now() + 500
    while (cleanupCalls === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    assert.ok(cleanupCalls >= 1, 'cleanup should run immediately after startup')
    assert.equal(server.listening, true)

    await server.shutdown()
    const callsAtShutdown = cleanupCalls
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(cleanupCalls, callsAtShutdown)
    assert.equal(endCount, 1)
  } finally {
    if (server.listening) await server.shutdown()
  }
})

test('startup does not listen when PostgreSQL verification fails', async () => {
  let endCount = 0
  let migrationCount = 0
  const dbPool = {
    on() {},
    async query() {
      throw new Error('connection refused')
    },
    async end() {
      endCount += 1
    },
  }

  const error = await startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
    migrationRunner: async () => { migrationCount += 1 },
  }).then(
    () => assert.fail('startup should reject when PostgreSQL is unavailable'),
    (startupError) => startupError,
  )
  assert.match(error.message, /PostgreSQL connection check failed/)
  assert.equal(endCount, 1)
  assert.equal(migrationCount, 0)
})

test('startup runs migrations after connection verification and rejects before listening on failure', async () => {
  const migrationError = new Error('migration failed')
  const steps = []
  let endCount = 0
  const dbPool = {
    on() {},
    async query(sql) {
      assert.equal(sql, 'SELECT 1')
      steps.push('connectivity')
      return { rows: [] }
    },
    async end() {
      endCount += 1
    },
  }

  const error = await startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
    migrationRunner: async (pool) => {
      assert.equal(pool, dbPool)
      steps.push('migrations')
      throw migrationError
    },
  }).then(
    () => assert.fail('startup should reject when migrations fail'),
    (startupError) => startupError,
  )

  assert.deepEqual(steps, ['connectivity', 'migrations'])
  assert.match(error.message, /PostgreSQL migrations failed/)
  assert.equal(error.cause, migrationError)
  assert.equal(endCount, 1)
})

test('shutdown during pending PostgreSQL startup waits and closes the pool once', async () => {
  let beginQuery
  let completeQuery
  let endCount = 0
  const queryStarted = new Promise((resolve) => { beginQuery = resolve })
  const dbPool = {
    on() {},
    query() {
      beginQuery()
      return new Promise((resolve) => { completeQuery = resolve })
    },
    async end() {
      endCount += 1
    },
  }
  const controller = new AbortController()
  const startup = startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
    migrationRunner: async () => [],
    signal: controller.signal,
  }).then(
    () => assert.fail('startup should cancel after a shutdown signal'),
    (error) => error,
  )

  await queryStarted
  controller.abort()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(endCount, 0)
  completeQuery({ rows: [{ '?column?': 1 }] })
  const error = await startup
  assert.match(error.message, /FORGE startup cancelled/)
  assert.equal(endCount, 1)
})

test('pool cleanup failure does not hide the PostgreSQL startup error', async () => {
  const databaseError = new Error('connection refused')
  const cleanupError = new Error('pool close failed')
  let endCount = 0
  const dbPool = {
    on() {},
    async query() {
      throw databaseError
    },
    async end() {
      endCount += 1
      throw cleanupError
    },
  }

  const error = await startAppServer({
    env: { PORT: 0, HOST: '127.0.0.1' },
    dbPoolFactory: () => dbPool,
  }).then(
    () => assert.fail('startup should reject when PostgreSQL is unavailable'),
    (startupError) => startupError,
  )
  assert.match(error.message, /PostgreSQL connection check failed/)
  assert.equal(error.cause, databaseError)
  assert.equal(error.cleanupError, cleanupError)
  assert.equal(endCount, 1)
})

test('production server serves built SPA files with fallback and safe caching', async () => {
  const distDir = mkdtempSync(join(tmpdir(), 'forge-dist-'))
  mkdirSync(join(distDir, 'assets'))
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>')
  writeFileSync(join(distDir, 'assets', 'app.js'), 'console.log("forge")')
  const { base, close } = await startServer({ env: {}, distDir })
  try {
    const root = await fetch(`${base}/`)
    assert.equal(root.status, 200)
    assert.match(root.headers.get('content-type'), /text\/html/)
    assert.equal(root.headers.get('cache-control'), 'no-cache')
    assert.match(await root.text(), /id="root"/)

    const spaRoute = await fetch(`${base}/products/category/processors`)
    assert.equal(spaRoute.status, 200)
    assert.match(await spaRoute.text(), /id="root"/)

    const head = await fetch(`${base}/`, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.ok(Number(head.headers.get('content-length')) > 0)
    assert.equal(await head.text(), '')

    const asset = await fetch(`${base}/assets/app.js`)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('content-type'), /javascript/)
    assert.match(asset.headers.get('cache-control'), /immutable/)
    assert.equal(await asset.text(), 'console.log("forge")')

    const missingAsset = await fetch(`${base}/assets/missing.css`)
    assert.equal(missingAsset.status, 404)

    const postStatic = await fetch(`${base}/`, { method: 'POST' })
    assert.equal(postStatic.status, 405)

    const traversal = await fetch(`${base}/%2e%2e/%2e%2e/package.json`)
    assert.equal(traversal.status, 404)
    assert.equal((await traversal.text()).includes('"name"'), false)

    const badUri = await fetch(`${base}/%E0%A4%A`)
    assert.equal(badUri.status, 400)
  } finally {
    await close()
    rmSync(distDir, { recursive: true, force: true })
  }
})

test('server explains how to build when client/dist is missing', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'forge-missing-dist-'))
  const { base, close } = await startServer({ env: {}, distDir: join(tempRoot, 'dist') })
  try {
    const response = await fetch(`${base}/`)
    assert.equal(response.status, 503)
    assert.match(await response.text(), /npm run build/)
  } finally {
    await close()
    rmSync(tempRoot, { recursive: true, force: true })
  }
})
