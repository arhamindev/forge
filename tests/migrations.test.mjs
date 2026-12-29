import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runMigrations } from '../server/src/db/migrate.js'

function createMigrations(files) {
  const directory = mkdtempSync(join(tmpdir(), 'forge-migrations-'))
  for (const [filename, sql] of Object.entries(files)) {
    writeFileSync(join(directory, filename), sql)
  }
  return directory
}

function createPool({ executed = [], failures = new Map() } = {}) {
  const events = []
  const records = new Set(executed)
  const client = {
    async query(sql, values) {
      const statement = typeof sql === 'string' ? sql.trim() : sql.text.trim()
      events.push({ statement, values })
      if (statement.startsWith('SELECT pg_advisory_lock')) {
        return { rows: [{ pg_advisory_lock: null }] }
      }
      if (statement.startsWith('SELECT pg_advisory_unlock')) {
        return { rows: [{ pg_advisory_unlock: true }] }
      }
      if (statement.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations')) return { rows: [] }
      if (statement === 'SELECT filename FROM schema_migrations') {
        return { rows: [...records].map((filename) => ({ filename })) }
      }
      if (statement === 'BEGIN' || statement === 'COMMIT' || statement === 'ROLLBACK') {
        return { rows: [] }
      }
      if (statement.startsWith('INSERT INTO schema_migrations')) {
        records.add(values[0])
        return { rows: [] }
      }
      if (failures.has(statement)) throw failures.get(statement)
      return { rows: [] }
    },
    release(error) {
      events.push({ statement: 'RELEASE', error })
    },
  }
  return {
    events,
    records,
    pool: {
      async connect() {
        events.push({ statement: 'CONNECT' })
        return client
      },
    },
  }
}

test('migration runner creates tracking table and runs a first migration transactionally', async () => {
  const migrationsDir = createMigrations({ '001_initial.sql': 'SELECT 1;' })
  const { pool, events, records } = createPool()
  try {
    assert.deepEqual(await runMigrations(pool, { migrationsDir }), ['001_initial.sql'])
    assert.ok(events.some(({ statement }) => statement.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations')))
    assert.deepEqual(
      events.filter(({ statement }) => ['BEGIN', 'SELECT 1;', 'COMMIT'].includes(statement)).map(({ statement }) => statement),
      ['BEGIN', 'SELECT 1;', 'COMMIT'],
    )
    assert.deepEqual([...records], ['001_initial.sql'])
    assert.equal(events.at(-1).statement, 'RELEASE')
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('migration runner skips an already executed migration', async () => {
  const migrationsDir = createMigrations({ '001_initial.sql': 'SELECT 1;' })
  const { pool, events } = createPool({ executed: ['001_initial.sql'] })
  try {
    assert.deepEqual(await runMigrations(pool, { migrationsDir }), [])
    assert.equal(events.some(({ statement }) => statement === 'SELECT 1;'), false)
    assert.equal(events.some(({ statement }) => statement === 'BEGIN'), false)
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('migrations execute in lexicographic filename order', async () => {
  const migrationsDir = createMigrations({
    '002_second.sql': 'SELECT 2;',
    '001_first.sql': 'SELECT 1;',
  })
  const { pool, events } = createPool()
  try {
    assert.deepEqual(
      await runMigrations(pool, { migrationsDir }),
      ['001_first.sql', '002_second.sql'],
    )
    assert.deepEqual(
      events.filter(({ statement }) => statement.startsWith('SELECT ') && /^SELECT [12];$/.test(statement)).map(({ statement }) => statement),
      ['SELECT 1;', 'SELECT 2;'],
    )
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('failed migration rolls back, unlocks, releases the client, and preserves its error', async () => {
  const migrationError = new Error('migration SQL failed')
  const migrationsDir = createMigrations({ '001_broken.sql': 'SELECT broken;' })
  const { pool, events, records } = createPool({ failures: new Map([['SELECT broken;', migrationError]]) })
  try {
    await assert.rejects(runMigrations(pool, { migrationsDir }), (error) => error === migrationError)
    assert.ok(events.some(({ statement }) => statement === 'ROLLBACK'))
    assert.equal(records.size, 0)
    assert.ok(events.some(({ statement }) => statement.startsWith('SELECT pg_advisory_unlock')))
    assert.equal(events.at(-1).statement, 'RELEASE')
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('advisory lock is acquired before migration work and released before client release', async () => {
  const migrationsDir = createMigrations({})
  const { pool, events } = createPool()
  try {
    await runMigrations(pool, { migrationsDir })
    const lockIndex = events.findIndex(({ statement }) => statement.startsWith('SELECT pg_advisory_lock'))
    const tableIndex = events.findIndex(({ statement }) => statement.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations'))
    const unlockIndex = events.findIndex(({ statement }) => statement.startsWith('SELECT pg_advisory_unlock'))
    const releaseIndex = events.findIndex(({ statement }) => statement === 'RELEASE')
    assert.ok(lockIndex >= 0 && lockIndex < tableIndex)
    assert.ok(tableIndex < unlockIndex && unlockIndex < releaseIndex)
    assert.deepEqual(events[lockIndex].values, events[unlockIndex].values)
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('client is released when migration setup fails', async () => {
  const migrationsDir = createMigrations({})
  let releaseCount = 0
  const setupError = new Error('tracking table unavailable')
  const pool = {
    async connect() {
      return {
        async query(sql) {
          if (sql.trim().startsWith('SELECT pg_advisory_lock')) return { rows: [] }
          throw setupError
        },
        release() {
          releaseCount += 1
        },
      }
    },
  }
  try {
    await assert.rejects(runMigrations(pool, { migrationsDir }), (error) => error === setupError)
    assert.equal(releaseCount, 1)
  } finally {
    rmSync(migrationsDir, { recursive: true, force: true })
  }
})

test('account migration defines normalized unique accounts and hashed expiring sessions', () => {
  const sql = readFileSync(new URL('../server/src/db/migrations/004_account_persistence.sql', import.meta.url), 'utf8')

  assert.match(sql, /CREATE TABLE accounts/)
  assert.match(sql, /email = lower\(btrim\(email\)\)/)
  assert.match(sql, /CONSTRAINT accounts_email_unique UNIQUE \(email\)/)
  assert.match(sql, /password_salt ~ '\^\[0-9a-f\]\{32\}\$'/)
  assert.match(sql, /password_hash ~ '\^\[0-9a-f\]\{128\}\$'/)
  assert.match(sql, /CREATE TABLE sessions/)
  assert.match(sql, /REFERENCES accounts\(id\) ON DELETE CASCADE/)
  assert.match(sql, /CONSTRAINT sessions_token_hash_unique UNIQUE \(token_hash\)/)
  assert.match(sql, /expires_at > created_at/)
  assert.match(sql, /CREATE INDEX sessions_account_id_idx/)
  assert.match(sql, /CREATE INDEX sessions_expires_at_idx/)
  assert.doesNotMatch(sql, /CREATE TABLE orders/i)
})

test('order migration defines account-owned orders and immutable item snapshots', () => {
  const sql = readFileSync(new URL('../server/src/db/migrations/005_orders_persistence.sql', import.meta.url), 'utf8')

  assert.match(sql, /CREATE TABLE orders\s*\([\s\S]*?id uuid PRIMARY KEY/)
  assert.match(sql, /public_ref text NOT NULL/)
  assert.match(sql, /CONSTRAINT orders_public_ref_unique UNIQUE \(public_ref\)/)
  assert.match(sql, /account_id uuid NOT NULL REFERENCES accounts\(id\) ON DELETE RESTRICT/)
  assert.match(sql, /item_count integer NOT NULL CHECK \(item_count > 0\)/)
  assert.match(sql, /subtotal numeric\(12, 2\) NOT NULL CHECK \(subtotal >= 0\)/)
  assert.match(sql, /payment_method text NOT NULL CHECK \(payment_method = 'pay_on_delivery'\)/)
  assert.match(sql, /delivery_snapshot jsonb NOT NULL CHECK \(jsonb_typeof\(delivery_snapshot\) = 'object'\)/)
  assert.match(sql, /CREATE TABLE order_items/)
  assert.match(sql, /order_id uuid NOT NULL REFERENCES orders\(id\) ON DELETE CASCADE/)
  assert.match(sql, /quantity integer NOT NULL CHECK \(quantity BETWEEN 1 AND 10\)/)
  assert.match(sql, /item_snapshot jsonb NOT NULL CHECK \(jsonb_typeof\(item_snapshot\) = 'object'\)/)
  assert.match(sql, /CHECK \(line_total = unit_price \* quantity\)/)
  assert.match(sql, /CREATE INDEX orders_account_created_at_idx ON orders \(account_id, created_at DESC\)/)
  assert.match(sql, /CREATE INDEX order_items_order_id_line_number_idx ON order_items \(order_id, line_number\)/)
})

test('saved builds migration defines account-owned, slot-keyed JSONB build records', () => {
  const sql = readFileSync(new URL('../server/src/db/migrations/006_saved_builds.sql', import.meta.url), 'utf8')

  assert.match(sql, /CREATE TABLE saved_builds\s*\([\s\S]*?id uuid PRIMARY KEY/)
  assert.match(sql, /account_id uuid NOT NULL REFERENCES accounts\(id\) ON DELETE CASCADE/)
  assert.match(sql, /name text NOT NULL CHECK \(name = btrim\(name\) AND char_length\(name\) BETWEEN 1 AND 60\)/)
  assert.match(sql, /selected_parts jsonb NOT NULL CHECK \(jsonb_typeof\(selected_parts\) = 'object'\)/)
  assert.match(sql, /created_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /updated_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /CREATE INDEX saved_builds_account_updated_at_idx\s+ON saved_builds \(account_id, updated_at DESC, id DESC\)/)
})
