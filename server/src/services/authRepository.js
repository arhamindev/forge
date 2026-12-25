function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

function toAccount(row) {
  if (!row) return null
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    country: row.country,
    city: row.city,
    areaCode: row.area_code,
    address: row.address,
    passwordSalt: row.password_salt,
    passwordHash: row.password_hash,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

const ACCOUNT_COLUMNS = `
  id, full_name, email, phone, country, city, area_code, address,
  password_salt, password_hash, created_at
`

async function insertAccount(client, account) {
  const result = await client.query(
    `INSERT INTO accounts (
      id, full_name, email, phone, country, city, area_code, address, password_salt, password_hash
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING ${ACCOUNT_COLUMNS}`,
    [
      account.id,
      account.fullName,
      normalizeEmail(account.email),
      account.phone,
      account.country,
      account.city,
      account.areaCode,
      account.address,
      account.passwordSalt,
      account.passwordHash,
    ],
  )
  return toAccount(result.rows[0])
}

async function insertSession(client, session) {
  await client.query(
    `INSERT INTO sessions (id, account_id, token_hash, created_at, expires_at)
    VALUES ($1, $2, $3, $4, $5)`,
    [session.id, session.userId, session.tokenHash, session.createdAt, session.expiresAt],
  )
}

async function withTransaction(pool, operation) {
  const client = await pool.connect()
  let releaseError
  let transactionStarted = false
  let failure
  let result
  try {
    await client.query('BEGIN')
    transactionStarted = true
    result = await operation(client)
    await client.query('COMMIT')
    transactionStarted = false
  } catch (error) {
    failure = error
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK')
      } catch (rollbackError) {
        error.rollbackError = rollbackError
        releaseError = rollbackError
      }
    }
  }
  try {
    client.release(releaseError)
  } catch (error) {
    if (failure) failure.releaseError = error
    else failure = error
  }
  if (failure) throw failure
  return result
}

export function createAuthRepository(pool) {
  return {
    async createAccount(account) {
      return insertAccount(pool, account)
    },

    async createAccountAndSession(account, session) {
      return withTransaction(pool, async (client) => {
        const user = await insertAccount(client, account)
        await insertSession(client, { ...session, userId: user.id })
        return user
      })
    },

    async findAccountByEmail(email) {
      const result = await pool.query(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE email = $1`,
        [normalizeEmail(email)],
      )
      return toAccount(result.rows[0])
    },

    async findAccountById(id) {
      const result = await pool.query(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1`,
        [id],
      )
      return toAccount(result.rows[0])
    },

    async updateProfile(id, profile) {
      const result = await pool.query(
        `UPDATE accounts
        SET full_name = $2, phone = $3, country = $4, city = $5, area_code = $6,
          address = $7, updated_at = now()
        WHERE id = $1
        RETURNING ${ACCOUNT_COLUMNS}`,
        [id, profile.fullName, profile.phone, profile.country, profile.city, profile.areaCode, profile.address],
      )
      return toAccount(result.rows[0])
    },

    async createSession(session) {
      await insertSession(pool, session)
    },

    async findValidSessionByTokenHash(tokenHash) {
      const result = await pool.query(
        `SELECT
          s.id AS session_id, s.account_id, s.token_hash,
          s.created_at AS session_created_at, s.expires_at,
          a.id, a.full_name, a.email, a.phone, a.country, a.city, a.area_code,
          a.address, a.password_salt, a.password_hash, a.created_at
        FROM sessions s
        JOIN accounts a ON a.id = s.account_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [tokenHash],
      )
      const row = result.rows[0]
      if (!row) return null
      return {
        user: toAccount(row),
        session: {
          id: row.session_id,
          userId: row.account_id,
          tokenHash: row.token_hash,
          createdAt: new Date(row.session_created_at).toISOString(),
          expiresAt: new Date(row.expires_at).toISOString(),
        },
      }
    },

    async revokeSessionByTokenHash(tokenHash) {
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash])
    },

    async deleteExpiredSessions() {
      const result = await pool.query('DELETE FROM sessions WHERE expires_at <= now()')
      return result.rowCount
    },
  }
}
