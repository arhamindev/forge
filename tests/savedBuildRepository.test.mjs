import test from 'node:test'
import assert from 'node:assert/strict'
import { createSavedBuildRepository } from '../server/src/services/savedBuildRepository.js'

const ACCOUNT_ID = 'a0b7b578-640b-4e15-bdc3-f8512b044f5e'
const OTHER_ACCOUNT_ID = 'b0b7b578-640b-4e15-bdc3-f8512b044f5e'
const BUILD_ID = '10000000-0000-4000-8000-000000000001'
const CREATED_AT = new Date('2026-02-03T04:05:06.000Z')
const BUILD_ROW = {
  id: BUILD_ID,
  account_id: ACCOUNT_ID,
  name: 'Quiet workstation',
  selected_parts: { cpu: 'cpu-01', memory: 'memory-01' },
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
}

function createPool({ ownerMatches = true } = {}) {
  const queries = []
  return {
    queries,
    async query(sql, values = []) {
      queries.push({ statement: sql.trim(), values })
      if (sql.includes('INSERT INTO saved_builds')) return { rows: [{ ...BUILD_ROW, id: values[0], account_id: values[1], name: values[2], selected_parts: values[3] }] }
      if (sql.includes('FROM saved_builds')) return { rows: ownerMatches ? [BUILD_ROW] : [] }
      if (sql.includes('UPDATE saved_builds')) {
        return { rows: ownerMatches ? [{ ...BUILD_ROW, name: values.includes('Renamed workstation') ? 'Renamed workstation' : BUILD_ROW.name }] : [] }
      }
      if (sql.includes('DELETE FROM saved_builds')) return { rows: ownerMatches ? [{ id: BUILD_ID }] : [] }
      throw new Error(`Unexpected saved-build query: ${sql}`)
    },
  }
}

test('saved build creation uses bound values and maps the returned row', async () => {
  const pool = createPool()
  const repository = createSavedBuildRepository(pool)
  const selectedParts = { cpu: 'cpu-01', memory: 'memory-01' }
  const saved = await repository.createSavedBuild({
    accountId: ACCOUNT_ID,
    name: 'Quiet workstation',
    selectedParts,
  })

  assert.match(saved.id, /^[0-9a-f-]{36}$/i)
  assert.equal(saved.accountId, ACCOUNT_ID)
  assert.deepEqual(saved.selectedParts, selectedParts)
  assert.equal(saved.createdAt, CREATED_AT.toISOString())
  assert.match(pool.queries[0].statement, /INSERT INTO saved_builds/)
  assert.deepEqual(pool.queries[0].values.slice(1), [ACCOUNT_ID, 'Quiet workstation', selectedParts])
  assert.equal(pool.queries[0].statement.includes(ACCOUNT_ID), false)
})

test('saved build listing is account-scoped and ordered by most recently updated', async () => {
  const pool = createPool()
  const repository = createSavedBuildRepository(pool)
  const builds = await repository.listSavedBuildsByAccount(ACCOUNT_ID)

  assert.equal(builds.length, 1)
  assert.equal(builds[0].accountId, ACCOUNT_ID)
  assert.match(pool.queries[0].statement, /WHERE account_id = \$1/)
  assert.match(pool.queries[0].statement, /ORDER BY updated_at DESC, id DESC/)
  assert.deepEqual(pool.queries[0].values, [ACCOUNT_ID])
})

test('update and delete always bind both account and build IDs', async () => {
  const pool = createPool()
  const repository = createSavedBuildRepository(pool)
  const updated = await repository.updateSavedBuildById(ACCOUNT_ID, BUILD_ID, {
    name: 'Renamed workstation',
    selectedParts: { cpu: 'cpu-02' },
  })
  const deleted = await repository.deleteSavedBuildById(ACCOUNT_ID, BUILD_ID)

  assert.equal(updated.name, 'Renamed workstation')
  assert.equal(deleted, true)
  assert.match(pool.queries[0].statement, /WHERE account_id = \$1 AND id = \$2/)
  assert.match(pool.queries[1].statement, /WHERE account_id = \$1 AND id = \$2/)
  assert.deepEqual(pool.queries[0].values.slice(0, 2), [ACCOUNT_ID, BUILD_ID])
  assert.deepEqual(pool.queries[1].values, [ACCOUNT_ID, BUILD_ID])

  const otherPool = createPool({ ownerMatches: false })
  const otherRepository = createSavedBuildRepository(otherPool)
  assert.equal(await otherRepository.updateSavedBuildById(OTHER_ACCOUNT_ID, BUILD_ID, { name: 'Not yours' }), null)
  assert.equal(await otherRepository.deleteSavedBuildById(OTHER_ACCOUNT_ID, BUILD_ID), false)
  assert.deepEqual(otherPool.queries[0].values.slice(0, 2), [OTHER_ACCOUNT_ID, BUILD_ID])
  assert.deepEqual(otherPool.queries[1].values, [OTHER_ACCOUNT_ID, BUILD_ID])
})
