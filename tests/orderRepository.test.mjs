import test from 'node:test'
import assert from 'node:assert/strict'
import { createOrderRepository, OrderAccountNotFoundError } from '../server/src/services/orderRepository.js'

const ACCOUNT_ID = 'a0b7b578-640b-4e15-bdc3-f8512b044f5e'
const ORDER_ID = '10000000-0000-4000-8000-000000000001'
const ACCOUNT_ROW = {
  id: ACCOUNT_ID,
  full_name: 'Asha Verma',
  email: 'asha@example.com',
  phone: '+1 555 010 0123',
  country: 'United States',
  city: 'Austin',
  area_code: '78701',
  address: '12 Cedar Lane, Apt 4, Austin, TX',
  password_salt: 'a'.repeat(32),
  password_hash: 'b'.repeat(128),
  created_at: new Date('2026-01-02T03:04:05.000Z'),
}
const DELIVERY = {
  recipientName: 'Rohan Mehta',
  phone: '+1 555 010 9999',
  country: 'Canada',
  city: 'Toronto',
  areaCode: 'M5V',
  address: '88 Harbor Street, Unit 9, Toronto, ON',
}
const PROFILE = {
  fullName: DELIVERY.recipientName,
  phone: DELIVERY.phone,
  country: DELIVERY.country,
  city: DELIVERY.city,
  areaCode: DELIVERY.areaCode,
  address: DELIVERY.address,
}
const ITEM = {
  kind: 'part',
  partId: 'cpu-01',
  name: 'Processor',
  category: 'Processor',
  specs: { cores: 8 },
  unitPrice: 249.99,
  qty: 2,
  total: 499.98,
}
const BUILD = {
  kind: 'build',
  name: 'Balanced build',
  useCaseLabel: 'Gaming',
  strategyName: 'Balanced',
  parts: [{ id: 'cpu-01', name: 'Processor', category: 'Processor', price: 249.99 }],
  qty: 1,
  total: 249.99,
  compatibilityStatus: 'review',
}
const ORDER = {
  id: ORDER_ID,
  ref: 'FRG-1234ABCD',
  userId: ACCOUNT_ID,
  items: [ITEM, BUILD],
  itemCount: 3,
  subtotal: 749.97,
  delivery: DELIVERY,
  paymentMethod: 'pay_on_delivery',
  status: 'recorded',
  createdAt: '2026-01-03T03:04:05.000Z',
}
const ORDER_ROW = {
  id: ORDER.id,
  public_ref: ORDER.ref,
  account_id: ACCOUNT_ID,
  item_count: ORDER.itemCount,
  subtotal: '749.97',
  payment_method: ORDER.paymentMethod,
  status: ORDER.status,
  delivery_snapshot: DELIVERY,
  created_at: new Date(ORDER.createdAt),
}

function createPool({ failItemInsertAt = null, accountExists = true } = {}) {
  const queries = []
  let releaseCount = 0
  let itemInsertCount = 0
  const client = {
    async query(sql, values = []) {
      const statement = sql.trim()
      queries.push({ statement, values })
      if (statement.startsWith('UPDATE accounts')) {
        return { rows: accountExists ? [{ ...ACCOUNT_ROW, full_name: PROFILE.fullName, phone: PROFILE.phone, country: PROFILE.country, city: PROFILE.city, area_code: PROFILE.areaCode, address: PROFILE.address }] : [] }
      }
      if (statement.startsWith('INSERT INTO orders')) return { rows: [ORDER_ROW] }
      if (statement.startsWith('INSERT INTO order_items')) {
        itemInsertCount += 1
        if (itemInsertCount === failItemInsertAt) throw new Error('injected order item insert failure')
      }
      return { rows: [] }
    },
    release(error) {
      releaseCount += 1
      if (error) queries.push({ releaseError: error })
    },
  }
  return {
    queries,
    get releaseCount() { return releaseCount },
    async connect() { return client },
    async query(sql, values = []) {
      queries.push({ statement: sql.trim(), values })
      return { rows: [] }
    },
  }
}

test('order and item snapshots are inserted atomically using bound values', async () => {
  const pool = createPool()
  const repository = createOrderRepository(pool)
  const saved = await repository.createOrder(ORDER, { profile: PROFILE })

  assert.deepEqual(saved.order.items, [ITEM, BUILD])
  assert.equal(saved.order.ref, ORDER.ref)
  assert.equal(saved.order.subtotal, 749.97)
  assert.equal(saved.user.fullName, PROFILE.fullName)
  assert.equal(pool.queries[0].statement, 'BEGIN')
  assert.match(pool.queries[1].statement, /UPDATE accounts/)
  assert.match(pool.queries[2].statement, /INSERT INTO orders/)
  assert.match(pool.queries[3].statement, /INSERT INTO order_items/)
  assert.deepEqual(pool.queries[3].values.slice(3), ['part', 2, 249.99, 499.98, ITEM])
  assert.deepEqual(pool.queries[4].values.slice(3), ['build', 1, 249.99, 249.99, BUILD])
  assert.equal(pool.queries[5].statement, 'COMMIT')
  assert.equal(pool.releaseCount, 1)
  for (const query of pool.queries) {
    if (query.statement) assert.equal(query.statement.includes(ORDER.ref), false)
  }
})

test('failed order-item insert rolls back order and opted-in profile update', async () => {
  const pool = createPool({ failItemInsertAt: 2 })
  const repository = createOrderRepository(pool)

  await assert.rejects(repository.createOrder(ORDER, { profile: PROFILE }), /injected order item insert failure/)

  assert.equal(pool.queries[0].statement, 'BEGIN')
  assert.ok(pool.queries.some((query) => query.statement?.startsWith('UPDATE accounts')))
  assert.ok(pool.queries.some((query) => query.statement?.startsWith('INSERT INTO orders')))
  assert.equal(pool.queries.at(-1).statement, 'ROLLBACK')
  assert.equal(pool.releaseCount, 1)
  assert.equal(pool.queries.some((query) => query.statement === 'COMMIT'), false)
})

test('missing account prevents order creation when saving delivery to profile', async () => {
  const pool = createPool({ accountExists: false })
  const repository = createOrderRepository(pool)

  await assert.rejects(
    repository.createOrder(ORDER, { profile: PROFILE }),
    (error) => error instanceof OrderAccountNotFoundError,
  )

  assert.equal(pool.queries.some((query) => query.statement?.startsWith('INSERT INTO orders')), false)
  assert.equal(pool.queries.at(-1).statement, 'ROLLBACK')
  assert.equal(pool.releaseCount, 1)
})

test('order history is parameterized, newest-first, and scoped to the requested account', async () => {
  const pool = createPool()
  const firstItem = [ITEM]
  pool.query = async (sql, values) => {
    pool.queries.push({ statement: sql.trim(), values })
    assert.deepEqual(values, [ACCOUNT_ID])
    return {
      rows: [{
        ...ORDER_ROW,
        items: firstItem,
      }],
    }
  }
  const repository = createOrderRepository(pool)
  const orders = await repository.listOrdersByUser(ACCOUNT_ID)

  assert.equal(orders.length, 1)
  assert.equal(orders[0].userId, ACCOUNT_ID)
  assert.deepEqual(orders[0].items, firstItem)
  assert.match(pool.queries[0].statement, /WHERE o\.account_id = \$1/)
  assert.match(pool.queries[0].statement, /ORDER BY o\.created_at DESC, o\.id DESC/)
  assert.equal(pool.queries[0].statement.includes(ACCOUNT_ID), false)
})
