import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createForgeServer } from '../server/src/server.js'
import { createFileStore } from '../server/src/store/fileStore.js'
import { hashSessionToken } from '../server/src/services/authService.js'
import { getCatalogProducts } from '../shared/catalog.js'
import { createCatalogPool } from './helpers/catalogPool.mjs'
import { createMemoryAuthRepository } from './helpers/memoryAuthRepository.mjs'

const tempDirs = []
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

function makeDataDir() {
  const dir = mkdtempSync(join(tmpdir(), 'forge-data-'))
  tempDirs.push(dir)
  return dir
}

async function startServer(dataDir, authRepository = createMemoryAuthRepository()) {
  const server = createForgeServer({
    env: { FORGE_DATA_DIR: dataDir },
    dbPool: createCatalogPool(CATALOG),
    authRepository,
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  return {
    base: `http://127.0.0.1:${port}`,
    authRepository,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

const VALID_USER = {
  fullName: 'Asha Verma',
  email: 'Asha@Example.com',
  phone: '+1 555 010 0123',
  country: 'United States',
  city: 'Austin',
  areaCode: '78701',
  address: '12 Cedar Lane, Apt 4, Austin, TX',
  password: 'forgepass1',
  confirmPassword: 'forgepass1',
}

const CHEAPEST_BUILD = ['cpu-02', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']
const CATALOG = JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8'))
const PARTS = getCatalogProducts(CATALOG)
const PARTS_BY_ID = new Map(PARTS.map((part) => [part.id, part]))
const cheapestBuildTotal = CHEAPEST_BUILD.reduce((sum, id) => sum + Number(PARTS_BY_ID.get(id).price), 0)

function postJson(url, body, headers = {}) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie') ?? ''
  return raw.split(';')[0]
}

test('registration validates fields, stores hashed credentials, and never exposes secrets', async () => {
  const dataDir = makeDataDir()
  const { base, close, authRepository } = await startServer(dataDir)
  try {
    const invalid = await postJson(`${base}/api/auth/register`, { ...VALID_USER, email: 'nope', password: 'short', confirmPassword: 'mismatch', phone: '12' })
    assert.equal(invalid.status, 400)
    const invalidBody = await invalid.json()
    assert.equal(invalidBody.error.code, 'validation_error')
    assert.ok(invalidBody.error.fields.email)
    assert.ok(invalidBody.error.fields.password)
    assert.ok(invalidBody.error.fields.phone)
    const missing = await postJson(`${base}/api/auth/register`, {})
    assert.equal(missing.status, 400)
    assert.equal((await missing.json()).error.code, 'validation_error')

    const created = await postJson(`${base}/api/auth/register`, VALID_USER)
    assert.equal(created.status, 201)
    const cookie = cookieFrom(created)
    assert.match(cookie, /^forge_session=[a-f0-9]{64}$/)
    const setCookie = created.headers.getSetCookie()[0]
    assert.match(setCookie, /HttpOnly/i)
    assert.match(setCookie, /SameSite=Lax/i)
    assert.match(setCookie, /Path=\//)
    const createdBody = await created.json()
    assert.equal(createdBody.user.email, 'asha@example.com')
    assert.equal(createdBody.user.fullName, 'Asha Verma')
    for (const secretKey of ['password', 'passwordHash', 'passwordSalt']) {
      assert.equal(secretKey in createdBody.user, false)
    }
    assert.equal(JSON.stringify(createdBody).includes('forgepass1'), false)
    assert.equal(existsSync(join(dataDir, 'forge-db.json')), false)
    const storedAccount = [...authRepository.accounts.values()][0]
    assert.notEqual(storedAccount.passwordHash, 'forgepass1')
    assert.equal(authRepository.sessions.has(hashSessionToken(cookie.split('=')[1])), true)
    assert.equal(authRepository.sessions.has(cookie.split('=')[1]), false)

    const duplicate = await postJson(`${base}/api/auth/register`, { ...VALID_USER, email: 'asha@example.com' })
    assert.equal(duplicate.status, 409)
    const duplicateBody = await duplicate.json()
    assert.equal(duplicateBody.error.code, 'email_taken')
    assert.ok(duplicateBody.error.fields.email)

    const concurrent = await Promise.all([
      postJson(`${base}/api/auth/register`, { ...VALID_USER, email: 'Race@Example.com' }),
      postJson(`${base}/api/auth/register`, { ...VALID_USER, email: 'race@example.com' }),
    ])
    assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409])

    const me = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })
    assert.equal(me.status, 200)
    assert.equal((await me.json()).user.email, 'asha@example.com')

    const invalidSession = await fetch(`${base}/api/auth/me`, {
      headers: { Cookie: 'forge_session=invalid-token' },
    })
    assert.equal((await invalidSession.json()).user, null)

    const anonymous = await fetch(`${base}/api/auth/me`)
    assert.equal(anonymous.status, 200)
    assert.equal((await anonymous.json()).user, null)

    const badLogin = await postJson(`${base}/api/auth/login`, { email: 'asha@example.com', password: 'wrongpass1' })
    assert.equal(badLogin.status, 401)
    assert.equal((await badLogin.json()).error.code, 'invalid_credentials')
    const unknownLogin = await postJson(`${base}/api/auth/login`, { email: 'unknown@example.com', password: 'forgepass1' })
    assert.equal(unknownLogin.status, 401)
    assert.equal((await unknownLogin.json()).error.code, 'invalid_credentials')

    const login = await postJson(`${base}/api/auth/login`, { email: 'ASHA@example.com', password: 'forgepass1' })
    assert.equal(login.status, 200)
    const loginCookie = cookieFrom(login)
    assert.notEqual(loginCookie, cookie)
    const loginTokenHash = hashSessionToken(loginCookie.split('=')[1])
    authRepository.sessions.get(loginTokenHash).expiresAt = new Date(Date.now() - 1000).toISOString()
    const expired = await fetch(`${base}/api/auth/me`, { headers: { Cookie: loginCookie } })
    assert.equal((await expired.json()).user, null)

    const activeLogin = await postJson(`${base}/api/auth/login`, { email: 'asha@example.com', password: 'forgepass1' })
    const activeLoginCookie = cookieFrom(activeLogin)

    const profile = await fetch(`${base}/api/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: activeLoginCookie },
      body: JSON.stringify({
        ...VALID_USER,
        fullName: 'Asha V.',
        email: 'ignored@example.com',
        id: 'attacker-controlled',
        passwordHash: 'attacker-controlled',
      }),
    })
    assert.equal(profile.status, 200)
    const profileBody = await profile.json()
    assert.equal(profileBody.user.fullName, 'Asha V.')
    assert.equal(profileBody.user.email, 'asha@example.com')
    assert.equal(profileBody.user.id, createdBody.user.id)
    assert.equal(authRepository.accounts.get(createdBody.user.id).passwordHash, storedAccount.passwordHash)

    const profileAnon = await fetch(`${base}/api/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(VALID_USER),
    })
    assert.equal(profileAnon.status, 401)
    assert.equal((await profileAnon.json()).error.code, 'unauthenticated')

    const forgot = await postJson(`${base}/api/auth/forgot-password`, { email: 'asha@example.com' })
    assert.equal(forgot.status, 501)
    assert.equal((await forgot.json()).error.code, 'password_reset_unavailable')

    const logout = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: activeLoginCookie } })
    assert.equal(logout.status, 200)
    assert.match(logout.headers.getSetCookie()[0], /Max-Age=0/)
    const meAfterLogout = await fetch(`${base}/api/auth/me`, { headers: { Cookie: activeLoginCookie } })
    assert.equal((await meAfterLogout.json()).user, null)
    const repeatedLogout = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: activeLoginCookie } })
    assert.equal(repeatedLogout.status, 200)
  } finally {
    await close()
  }
})

test('orders require an account, recompute prices, and keep gift delivery separate from the saved address', async () => {
  const dataDir = makeDataDir()
  const { base, close } = await startServer(dataDir)
  try {
    const anonymousOrder = await postJson(`${base}/api/orders`, { items: [{ kind: 'part', partId: 'cpu-01', qty: 1 }], delivery: VALID_USER })
    assert.equal(anonymousOrder.status, 401)

    const registered = await postJson(`${base}/api/auth/register`, VALID_USER)
    const cookie = cookieFrom(registered)
    const auth = { Cookie: cookie }

    const invalidBuild = await postJson(
      `${base}/api/orders`,
      { items: [{ kind: 'build', partIds: ['cpu-01', 'motherboard-09', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02'] }], delivery: VALID_USER },
      auth,
    )
    assert.equal(invalidBuild.status, 400)
    assert.equal((await invalidBuild.json()).error.code, 'invalid_build')

    const unknownPart = await postJson(`${base}/api/orders`, { items: [{ kind: 'part', partId: 'cpu-999', qty: 1 }], delivery: VALID_USER }, auth)
    assert.equal(unknownPart.status, 400)
    assert.equal((await unknownPart.json()).error.code, 'invalid_cart')

    const badDelivery = await postJson(`${base}/api/orders`, { items: [{ kind: 'part', partId: 'cpu-01', qty: 1 }], delivery: { ...VALID_USER, address: 'x' } }, auth)
    assert.equal(badDelivery.status, 400)
    assert.ok((await badDelivery.json()).error.fields.address)

    const giftDelivery = {
      recipientName: 'Rohan Mehta',
      phone: '+1 555 010 9999',
      country: 'Canada',
      city: 'Toronto',
      areaCode: 'M5V',
      address: '88 Harbor Street, Unit 9, Toronto, ON',
    }
    const unacknowledgedBuild = await postJson(
      `${base}/api/orders`,
      { items: [{ kind: 'build', partIds: CHEAPEST_BUILD }], delivery: giftDelivery },
      auth,
    )
    assert.equal(unacknowledgedBuild.status, 400)
    assert.equal((await unacknowledgedBuild.json()).error.code, 'compatibility_review_required')

    const giftOrder = await postJson(
      `${base}/api/orders`,
      {
        items: [
          { kind: 'part', partId: 'cpu-01', qty: 2, unitPrice: 1 },
          { kind: 'build', partIds: CHEAPEST_BUILD, name: 'Balanced Gaming PC', useCaseLabel: 'Gaming', strategyName: 'Balanced' },
        ],
        delivery: giftDelivery,
        paymentMethod: 'pay_on_delivery',
        acknowledgeCompatibilityReview: true,
      },
      auth,
    )
    assert.equal(giftOrder.status, 201)
    const giftBody = await giftOrder.json()
    assert.match(giftBody.order.ref, /^FRG-[A-F0-9]{8}$/)
    assert.equal(giftBody.order.itemCount, 3)
    assert.equal(giftBody.order.subtotal, Number(PARTS_BY_ID.get('cpu-01').price) * 2 + cheapestBuildTotal)
    assert.equal(giftBody.order.items[0].unitPrice, Number(PARTS_BY_ID.get('cpu-01').price))
    assert.equal(giftBody.order.items[1].parts.length, 8)
    assert.deepEqual(giftBody.order.delivery, giftDelivery)
    assert.equal(giftBody.order.paymentMethod, 'pay_on_delivery')
    assert.equal(giftBody.user.address, VALID_USER.address)
    assert.equal(giftBody.user.fullName, VALID_USER.fullName)
    assert.equal(giftBody.user.city, 'Austin')

    const meAfterGift = await (await fetch(`${base}/api/auth/me`, { headers: auth })).json()
    assert.equal(meAfterGift.user.address, VALID_USER.address)

    const savedAddressOrder = await postJson(
      `${base}/api/orders`,
      {
        items: [{ kind: 'part', partId: 'gpu-03', qty: 1 }],
        delivery: giftDelivery,
        saveToProfile: true,
      },
      auth,
    )
    assert.equal(savedAddressOrder.status, 201)
    const savedBody = await savedAddressOrder.json()
    assert.equal(savedBody.user.fullName, 'Rohan Mehta')
    assert.equal(savedBody.user.email, 'asha@example.com')
    assert.equal(savedBody.user.address, giftDelivery.address)

    const badPayment = await postJson(
      `${base}/api/orders`,
      { items: [{ kind: 'part', partId: 'cpu-01', qty: 1 }], delivery: VALID_USER, paymentMethod: 'credit_card' },
      auth,
    )
    assert.equal(badPayment.status, 400)
    assert.equal((await badPayment.json()).error.code, 'invalid_payment_method')

    const orders = await (await fetch(`${base}/api/orders`, { headers: auth })).json()
    assert.equal(orders.orders.length, 2)
    assert.equal(orders.orders[0].delivery.recipientName, 'Rohan Mehta')

    const other = await postJson(`${base}/api/auth/register`, { ...VALID_USER, email: 'other@example.com', fullName: 'Other Person' })
    const otherCookie = cookieFrom(other)
    const otherOrders = await (await fetch(`${base}/api/orders`, { headers: { Cookie: otherCookie } })).json()
    assert.equal(otherOrders.orders.length, 0)
  } finally {
    await close()
  }
})

test('session lookup survives API recreation through the shared repository while orders remain file-backed', async () => {
  const dataDir = makeDataDir()
  const authRepository = createMemoryAuthRepository()
  let server = await startServer(dataDir, authRepository)
  let cookie
  try {
    const registered = await postJson(`${server.base}/api/auth/register`, VALID_USER)
    cookie = cookieFrom(registered)
    const order = await postJson(
      `${server.base}/api/orders`,
      { items: [{ kind: 'part', partId: 'cpu-01', qty: 1 }], delivery: VALID_USER },
      { Cookie: cookie },
    )
    assert.equal(order.status, 201)
  } finally {
    await server.close()
  }

  server = await startServer(dataDir, authRepository)
  try {
    const me = await (await fetch(`${server.base}/api/auth/me`, { headers: { Cookie: cookie } })).json()
    assert.equal(me.user.email, 'asha@example.com')
    const orders = await (await fetch(`${server.base}/api/orders`, { headers: { Cookie: cookie } })).json()
    assert.equal(orders.orders.length, 1)
    const login = await postJson(`${server.base}/api/auth/login`, { email: 'asha@example.com', password: 'forgepass1' })
    assert.equal(login.status, 200)
  } finally {
    await server.close()
  }
})

test('order file-store writes preserve legacy user and session records without authenticating from them', () => {
  const dataDir = makeDataDir()
  const file = join(dataDir, 'forge-db.json')
  const legacy = {
    users: [{ id: 'legacy-id', email: 'legacy@example.test', passwordHash: 'redacted-test-hash', passwordSalt: 'redacted-test-salt' }],
    sessions: [{ tokenHash: 'a'.repeat(64), userId: 'legacy-id', expiresAt: '2099-01-01T00:00:00.000Z' }],
    orders: [],
  }
  writeFileSync(file, JSON.stringify(legacy), 'utf8')
  const store = createFileStore(dataDir)

  store.createOrder({ id: 'order-1', userId: 'legacy-id', items: [] })

  const persisted = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(persisted.users, legacy.users)
  assert.deepEqual(persisted.sessions, legacy.sessions)
  assert.equal(persisted.orders.length, 1)
  assert.equal(typeof store.findUserById, 'undefined')
  assert.equal(typeof store.findSession, 'undefined')
})
