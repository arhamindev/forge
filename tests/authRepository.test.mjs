import test from 'node:test'
import assert from 'node:assert/strict'
import { createAuthRepository } from '../server/src/services/authRepository.js'

const ACCOUNT_ROW = {
  id: 'a0b7b578-640b-4e15-bdc3-f8512b044f5e',
  full_name: 'Asha Verma',
  email: 'asha@example.com',
  phone: '+1 555 010 0123',
  country: 'United States',
  city: 'Austin',
  area_code: '78701',
  address: '12 Cedar Lane, Apt 4, Austin, TX',
  password_salt: 'salt-value',
  password_hash: 'hash-value',
  created_at: new Date('2026-01-02T03:04:05.000Z'),
}

function createTransactionPool({ sessionError = null, releaseError = null } = {}) {
  const queries = []
  let released = 0
  const client = {
    async query(sql, values = []) {
      queries.push({ sql: sql.trim(), values })
      if (sql.includes('INSERT INTO accounts')) return { rows: [ACCOUNT_ROW] }
      if (sql.includes('INSERT INTO sessions') && sessionError) throw sessionError
      return { rows: [] }
    },
    release(error) {
      released += 1
      if (error) queries.push({ releaseError: error })
      if (releaseError) throw releaseError
    },
  }
  return {
    queries,
    get released() { return released },
    async connect() { return client },
    async query(sql, values = []) {
      queries.push({ sql: sql.trim(), values })
      return { rows: [] }
    },
  }
}

test('account registration stores profile and password hash in one parameterized transaction with its session', async () => {
  const pool = createTransactionPool()
  const repository = createAuthRepository(pool)
  const user = await repository.createAccountAndSession({
    ...{
      id: ACCOUNT_ROW.id,
      fullName: ACCOUNT_ROW.full_name,
      email: ' Asha@Example.com ',
      phone: ACCOUNT_ROW.phone,
      country: ACCOUNT_ROW.country,
      city: ACCOUNT_ROW.city,
      areaCode: ACCOUNT_ROW.area_code,
      address: ACCOUNT_ROW.address,
    },
    passwordSalt: ACCOUNT_ROW.password_salt,
    passwordHash: ACCOUNT_ROW.password_hash,
  }, {
    id: '10000000-0000-4000-8000-000000000001',
    userId: ACCOUNT_ROW.id,
    tokenHash: 'a'.repeat(64),
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    expiresAt: new Date('2026-02-01T03:04:05.000Z'),
  })

  assert.equal(user.email, 'asha@example.com')
  assert.equal(user.passwordHash, ACCOUNT_ROW.password_hash)
  assert.equal(pool.queries.length, 4)
  assert.equal(pool.queries[0].sql, 'BEGIN')
  assert.equal(pool.queries[3].sql, 'COMMIT')
  assert.match(pool.queries[1].sql, /VALUES \(\$1, \$2, \$3, \$4, \$5, \$6, \$7, \$8, \$9, \$10\)/)
  assert.equal(pool.queries[1].values[2], 'asha@example.com')
  assert.equal(pool.queries[1].values.includes('Asha@Example.com'), false)
  assert.equal(pool.queries[2].values[2], 'a'.repeat(64))
  assert.equal(pool.released, 1)
})

test('failed account/session transaction rolls back and releases the client without masking its error', async () => {
  const error = new Error('injected session insert failure')
  const cleanupError = new Error('injected client release failure')
  const pool = createTransactionPool({ sessionError: error, releaseError: cleanupError })
  const repository = createAuthRepository(pool)

  await assert.rejects(
    repository.createAccountAndSession({
      id: ACCOUNT_ROW.id,
      fullName: ACCOUNT_ROW.full_name,
      email: ACCOUNT_ROW.email,
      phone: ACCOUNT_ROW.phone,
      country: ACCOUNT_ROW.country,
      city: ACCOUNT_ROW.city,
      areaCode: ACCOUNT_ROW.area_code,
      address: ACCOUNT_ROW.address,
      passwordSalt: ACCOUNT_ROW.password_salt,
      passwordHash: ACCOUNT_ROW.password_hash,
    }, {
      id: '10000000-0000-4000-8000-000000000001',
      userId: ACCOUNT_ROW.id,
      tokenHash: 'b'.repeat(64),
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 1000),
    }),
    (received) => received === error,
  )

  assert.ok(pool.queries.some((query) => query.sql === 'ROLLBACK'))
  assert.equal(pool.released, 1)
  assert.equal(error.releaseError, cleanupError)
})

test('client release failures are surfaced after a successful transaction', async () => {
  const releaseError = new Error('injected client release failure')
  const pool = createTransactionPool({ releaseError })
  const repository = createAuthRepository(pool)

  await assert.rejects(
    repository.createAccountAndSession({
      id: ACCOUNT_ROW.id,
      fullName: ACCOUNT_ROW.full_name,
      email: ACCOUNT_ROW.email,
      phone: ACCOUNT_ROW.phone,
      country: ACCOUNT_ROW.country,
      city: ACCOUNT_ROW.city,
      areaCode: ACCOUNT_ROW.area_code,
      address: ACCOUNT_ROW.address,
      passwordSalt: ACCOUNT_ROW.password_salt,
      passwordHash: ACCOUNT_ROW.password_hash,
    }, {
      id: '10000000-0000-4000-8000-000000000001',
      userId: ACCOUNT_ROW.id,
      tokenHash: 'd'.repeat(64),
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 1000),
    }),
    (error) => error === releaseError,
  )
})

test('session lookup uses a bound token hash and rejects expired rows in SQL', async () => {
  const queries = []
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values })
      return {
        rows: [{
          ...ACCOUNT_ROW,
          session_id: '10000000-0000-4000-8000-000000000001',
          account_id: ACCOUNT_ROW.id,
          token_hash: 'c'.repeat(64),
          session_created_at: new Date('2026-01-02T03:04:05.000Z'),
          expires_at: new Date('2026-02-01T03:04:05.000Z'),
        }],
      }
    },
  }
  const repository = createAuthRepository(pool)
  const found = await repository.findValidSessionByTokenHash('c'.repeat(64))

  assert.equal(found.user.email, ACCOUNT_ROW.email)
  assert.equal(found.session.tokenHash, 'c'.repeat(64))
  assert.match(queries[0].sql, /s\.expires_at > now\(\)/)
  assert.deepEqual(queries[0].values, ['c'.repeat(64)])
  assert.equal(queries[0].sql.includes('c'.repeat(64)), false)
})

test('account lookup normalizes email and binds the lookup value', async () => {
  const queries = []
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values })
      return { rows: [ACCOUNT_ROW] }
    },
  }
  const repository = createAuthRepository(pool)
  const user = await repository.findAccountByEmail(' Asha@Example.com ')

  assert.equal(user.email, ACCOUNT_ROW.email)
  assert.deepEqual(queries[0].values, ['asha@example.com'])
  assert.match(queries[0].sql, /WHERE email = \$1/)
  assert.equal(queries[0].sql.includes('asha@example.com'), false)
})

test('profile update only writes the explicitly allowed fields', async () => {
  const queries = []
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values })
      return { rows: [{ ...ACCOUNT_ROW, full_name: 'Asha V.' }] }
    },
  }
  const repository = createAuthRepository(pool)
  const user = await repository.updateProfile(ACCOUNT_ROW.id, {
    fullName: 'Asha V.',
    phone: ACCOUNT_ROW.phone,
    country: ACCOUNT_ROW.country,
    city: ACCOUNT_ROW.city,
    areaCode: ACCOUNT_ROW.area_code,
    address: ACCOUNT_ROW.address,
    id: 'attacker-controlled',
    passwordHash: 'attacker-controlled',
  })

  assert.equal(user.fullName, 'Asha V.')
  assert.match(queries[0].sql, /SET full_name = \$2, phone = \$3, country = \$4/)
  assert.equal(queries[0].values.includes('attacker-controlled'), false)
})
