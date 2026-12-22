import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(new URL('./migrations/', import.meta.url))
const LOCK_NAMESPACE = 0x464f5247
const LOCK_KEY = 1

const TRACKING_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    filename text PRIMARY KEY,
    executed_at timestamptz NOT NULL DEFAULT now()
  )
`

async function applyMigration(client, filename, sql) {
  await client.query('BEGIN')
  try {
    await client.query(sql)
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename])
    await client.query('COMMIT')
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      error.rollbackError = rollbackError
    }
    throw error
  }
}

export async function runMigrations(pool, { migrationsDir = DEFAULT_MIGRATIONS_DIR } = {}) {
  const client = await pool.connect()
  let lockAcquired = false
  let unlockFailed = false
  let failure = null
  const applied = []

  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', [LOCK_NAMESPACE, LOCK_KEY])
    lockAcquired = true
    await client.query(TRACKING_TABLE_SQL)

    const entries = await readdir(migrationsDir, { withFileTypes: true })
    const filenames = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
      .map((entry) => entry.name)
      .sort()
    const result = await client.query('SELECT filename FROM schema_migrations')
    const executed = new Set(result.rows.map((row) => row.filename))

    for (const filename of filenames) {
      if (executed.has(filename)) continue
      const sql = await readFile(join(migrationsDir, filename), 'utf8')
      await applyMigration(client, filename, sql)
      executed.add(filename)
      applied.push(filename)
    }
  } catch (error) {
    failure = error
  } finally {
    if (lockAcquired) {
      try {
        const result = await client.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_NAMESPACE, LOCK_KEY])
        if (result.rows?.[0]?.pg_advisory_unlock !== true) {
          throw new Error('PostgreSQL migration advisory lock was not held during release.')
        }
      } catch (error) {
        unlockFailed = true
        if (failure) failure.unlockError = error
        else failure = error
      }
    }

    try {
      client.release(unlockFailed ? failure : undefined)
    } catch (error) {
      if (failure) failure.releaseError = error
      else failure = error
    }
  }

  if (failure) throw failure
  return applied
}
