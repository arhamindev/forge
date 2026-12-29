import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createForgeServer } from '../server/src/server.js'
import { createCatalogPool } from './helpers/catalogPool.mjs'
import { createMemoryAuthRepository } from './helpers/memoryAuthRepository.mjs'

const CATALOG = JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8'))
const BUILD_ID = '10000000-0000-4000-8000-000000000001'
const VALID_USER = {
  fullName: 'Saved Build Tester',
  email: 'saved-build@example.com',
  phone: '+1 555 010 0123',
  country: 'United States',
  city: 'Austin',
  areaCode: '78701',
  address: '12 Cedar Lane, Apt 4, Austin, TX',
  password: 'forgepass1',
  confirmPassword: 'forgepass1',
}

function createMemorySavedBuildRepository() {
  const builds = new Map()
  return {
    builds,
    async createSavedBuild({ accountId, name, selectedParts }) {
      const now = new Date().toISOString()
      const build = { id: randomUUID(), accountId, name, selectedParts, createdAt: now, updatedAt: now }
      builds.set(build.id, structuredClone(build))
      return structuredClone(build)
    },
    async listSavedBuildsByAccount(accountId) {
      return [...builds.values()]
        .filter((build) => build.accountId === accountId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((build) => structuredClone(build))
    },
    async updateSavedBuildById(accountId, buildId, changes) {
      const build = builds.get(buildId)
      if (!build || build.accountId !== accountId) return null
      Object.assign(build, structuredClone(changes), { updatedAt: new Date().toISOString() })
      return structuredClone(build)
    },
    async deleteSavedBuildById(accountId, buildId) {
      const build = builds.get(buildId)
      return Boolean(build && build.accountId === accountId && builds.delete(buildId))
    },
  }
}

async function startServer({
  authRepository = createMemoryAuthRepository(),
  savedBuildRepository = createMemorySavedBuildRepository(),
  dbPool = createCatalogPool(CATALOG),
} = {}) {
  const server = createForgeServer({
    env: {},
    dbPool,
    authRepository,
    savedBuildRepository,
    authRateLimits: { login: 100, register: 100, windowMs: 15 * 60 * 1000 },
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie') ?? ''
  return raw.split(';')[0]
}

async function requestJson(base, path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { response, payload: await response.json() }
}

async function register(base, overrides = {}) {
  const { response, payload } = await requestJson(base, '/api/auth/register', {
    method: 'POST',
    body: { ...VALID_USER, ...overrides },
  })
  assert.equal(response.status, 201)
  return { cookie: cookieFrom(response), user: payload.user }
}

test('saved build endpoints require an authenticated account', async () => {
  const { base, close } = await startServer()
  try {
    for (const [method, path, body] of [
      ['GET', '/api/builds'],
      ['POST', '/api/builds', { name: 'Private', selectedParts: {} }],
      ['PUT', `/api/builds/${BUILD_ID}`, { name: 'Private' }],
      ['DELETE', `/api/builds/${BUILD_ID}`],
    ]) {
      const { response, payload } = await requestJson(base, path, { method, body })
      assert.equal(response.status, 401, `${method} ${path}`)
      assert.equal(payload.error.code, 'unauthenticated')
    }
  } finally {
    await close()
  }
})

test('an account can create, list, update, and delete saved builds', async () => {
  const { base, close } = await startServer()
  try {
    const { cookie } = await register(base)
    const created = await requestJson(base, '/api/builds', {
      method: 'POST',
      cookie,
      body: { name: '  Quiet workstation  ', selectedParts: { cpu: 'cpu-01', memory: 'memory-01' } },
    })
    assert.equal(created.response.status, 201)
    assert.equal(created.payload.build.name, 'Quiet workstation')
    assert.deepEqual(created.payload.build.selectedParts, { cpu: 'cpu-01', memory: 'memory-01' })
    assert.equal('accountId' in created.payload.build, false)

    const listed = await requestJson(base, '/api/builds', { cookie })
    assert.equal(listed.response.status, 200)
    assert.deepEqual(listed.payload.builds.map(({ id }) => id), [created.payload.build.id])

    const updated = await requestJson(base, `/api/builds/${created.payload.build.id}`, {
      method: 'PUT',
      cookie,
      body: { name: 'Studio workstation', selectedParts: { cpu: 'cpu-02', gpu: 'gpu-01' } },
    })
    assert.equal(updated.response.status, 200)
    assert.equal(updated.payload.build.name, 'Studio workstation')
    assert.deepEqual(updated.payload.build.selectedParts, { cpu: 'cpu-02', gpu: 'gpu-01' })

    const deleted = await requestJson(base, `/api/builds/${created.payload.build.id}`, { method: 'DELETE', cookie })
    assert.equal(deleted.response.status, 200)
    assert.deepEqual(deleted.payload, { ok: true })
    assert.deepEqual((await requestJson(base, '/api/builds', { cookie })).payload.builds, [])
  } finally {
    await close()
  }
})

test('saved builds reject invalid names, payloads, slot keys, and catalogue assignments', async () => {
  const { base, close } = await startServer()
  try {
    const { cookie } = await register(base)
    const invalidPayloads = [
      { body: { selectedParts: {} } },
      { body: { name: 'Valid' } },
      { body: null },
      { body: ['not', 'an object'] },
      { body: { name: '   ', selectedParts: {} } },
      { body: { name: 'x'.repeat(61), selectedParts: {} } },
      { body: { name: 'Valid', selectedParts: [] } },
      { body: { name: 'Valid', selectedParts: { graphics: 'gpu-01' } } },
      { body: { name: 'Valid', selectedParts: { cpu: 'missing-product' } } },
      { body: { name: 'Valid', selectedParts: { cpu: 'gpu-01' } } },
      { body: { name: 'Valid', selectedParts: { cpu: 7 } } },
      { body: { name: 'Valid', selectedParts: {}, extra: true } },
    ]
    for (const { body } of invalidPayloads) {
      const { response, payload } = await requestJson(base, '/api/builds', { method: 'POST', cookie, body })
      assert.equal(response.status, 400, JSON.stringify(body))
      assert.equal(payload.error.code, 'invalid_saved_build')
    }

    const created = await requestJson(base, '/api/builds', {
      method: 'POST',
      cookie,
      body: { name: 'Valid', selectedParts: { cpu: 'cpu-01' } },
    })
    const invalidUpdate = await requestJson(base, `/api/builds/${created.payload.build.id}`, {
      method: 'PUT',
      cookie,
      body: {},
    })
    assert.equal(invalidUpdate.response.status, 400)
    assert.equal(invalidUpdate.payload.error.code, 'invalid_saved_build')
  } finally {
    await close()
  }
})

test('saved builds cannot be listed, updated, or deleted by another account', async () => {
  const { base, close } = await startServer()
  try {
    const first = await register(base)
    const second = await register(base, { email: 'other-saved-build@example.com' })
    const created = await requestJson(base, '/api/builds', {
      method: 'POST',
      cookie: first.cookie,
      body: { name: 'Owner only', selectedParts: { cpu: 'cpu-01' } },
    })
    const buildId = created.payload.build.id

    const otherList = await requestJson(base, '/api/builds', { cookie: second.cookie })
    assert.deepEqual(otherList.payload.builds, [])
    for (const [method, body] of [['PUT', { name: 'Stolen build' }], ['DELETE', undefined]]) {
      const { response, payload } = await requestJson(base, `/api/builds/${buildId}`, {
        method,
        cookie: second.cookie,
        body,
      })
      assert.equal(response.status, 404)
      assert.equal(payload.error.code, 'saved_build_not_found')
    }
    const ownerList = await requestJson(base, '/api/builds', { cookie: first.cookie })
    assert.equal(ownerList.payload.builds[0].name, 'Owner only')
  } finally {
    await close()
  }
})

test('saved build service and catalogue unavailability return explicit 503 errors', async () => {
  const authRepository = createMemoryAuthRepository()
  const noRepository = await startServer({ authRepository, savedBuildRepository: null, dbPool: null })
  try {
    const { cookie } = await register(noRepository.base)
    const unavailable = await requestJson(noRepository.base, '/api/builds', { cookie })
    assert.equal(unavailable.response.status, 503)
    assert.equal(unavailable.payload.error.code, 'saved_builds_unavailable')
  } finally {
    await noRepository.close()
  }

  const noCatalog = await startServer({ dbPool: null })
  try {
    const { cookie } = await register(noCatalog.base)
    const unavailable = await requestJson(noCatalog.base, '/api/builds', {
      method: 'POST',
      cookie,
      body: { name: 'No catalog', selectedParts: {} },
    })
    assert.equal(unavailable.response.status, 503)
    assert.equal(unavailable.payload.error.code, 'catalog_unavailable')
  } finally {
    await noCatalog.close()
  }
})

test('saved build mutations retain CSRF origin protection', async () => {
  const { base, close } = await startServer()
  try {
    for (const [method, path, body] of [
      ['POST', '/api/builds', { name: 'Blocked', selectedParts: {} }],
      ['PUT', `/api/builds/${BUILD_ID}`, { name: 'Blocked' }],
      ['DELETE', `/api/builds/${BUILD_ID}`],
    ]) {
      const { response, payload } = await requestJson(base, path, {
        method,
        body,
        headers: { Origin: 'https://untrusted.example' },
      })
      assert.equal(response.status, 403)
      assert.equal(payload.error.code, 'untrusted_origin')
    }

    const preflight = await fetch(`${base}/api/builds/${BUILD_ID}`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'DELETE',
      },
    })
    assert.equal(preflight.status, 204)
    assert.match(preflight.headers.get('access-control-allow-methods'), /\bDELETE\b/)
  } finally {
    await close()
  }
})
