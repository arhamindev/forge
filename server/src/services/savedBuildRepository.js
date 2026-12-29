import { randomUUID } from 'node:crypto'

const SAVED_BUILD_COLUMNS = `
  id, account_id, name, selected_parts, created_at, updated_at
`

function toSavedBuild(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    selectedParts: row.selected_parts,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

export function createSavedBuildRepository(pool) {
  return {
    async createSavedBuild({ accountId, name, selectedParts }) {
      const { rows } = await pool.query(
        `INSERT INTO saved_builds (id, account_id, name, selected_parts)
        VALUES ($1, $2, $3, $4)
        RETURNING ${SAVED_BUILD_COLUMNS}`,
        [randomUUID(), accountId, name, selectedParts],
      )
      return toSavedBuild(rows[0])
    },

    async listSavedBuildsByAccount(accountId) {
      const { rows } = await pool.query(
        `SELECT ${SAVED_BUILD_COLUMNS}
        FROM saved_builds
        WHERE account_id = $1
        ORDER BY updated_at DESC, id DESC`,
        [accountId],
      )
      return rows.map(toSavedBuild)
    },

    async updateSavedBuildById(accountId, buildId, changes) {
      const assignments = ['updated_at = now()']
      const values = [accountId, buildId]

      if (Object.hasOwn(changes, 'name')) {
        values.push(changes.name)
        assignments.push(`name = $${values.length}`)
      }
      if (Object.hasOwn(changes, 'selectedParts')) {
        values.push(changes.selectedParts)
        assignments.push(`selected_parts = $${values.length}`)
      }

      const { rows } = await pool.query(
        `UPDATE saved_builds
        SET ${assignments.join(', ')}
        WHERE account_id = $1 AND id = $2
        RETURNING ${SAVED_BUILD_COLUMNS}`,
        values,
      )
      return rows[0] ? toSavedBuild(rows[0]) : null
    },

    async deleteSavedBuildById(accountId, buildId) {
      const { rows } = await pool.query(
        'DELETE FROM saved_builds WHERE account_id = $1 AND id = $2 RETURNING id',
        [accountId, buildId],
      )
      return rows.length > 0
    },
  }
}
