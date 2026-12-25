function normalizedEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

function copy(value) {
  return structuredClone(value)
}

function duplicateEmailError() {
  return Object.assign(new Error('Account email already exists.'), {
    code: '23505',
    constraint: 'accounts_email_unique',
  })
}

export function createMemoryAuthRepository() {
  const accounts = new Map()
  const sessions = new Map()

  function insertAccount(account) {
    const email = normalizedEmail(account.email)
    if ([...accounts.values()].some((item) => item.email === email)) throw duplicateEmailError()
    const user = { ...account, email, createdAt: new Date().toISOString() }
    accounts.set(user.id, user)
    return user
  }

  return {
    accounts,
    sessions,

    async createAccount(account) {
      return copy(insertAccount(account))
    },

    async createAccountAndSession(account, session) {
      const user = insertAccount(account)
      sessions.set(session.tokenHash, { ...session, userId: user.id })
      return copy(user)
    },

    async findAccountByEmail(email) {
      const account = [...accounts.values()].find((item) => item.email === normalizedEmail(email))
      return account ? copy(account) : null
    },

    async findAccountById(id) {
      const account = accounts.get(id)
      return account ? copy(account) : null
    },

    async updateProfile(id, profile) {
      const account = accounts.get(id)
      if (!account) return null
      Object.assign(account, profile)
      return copy(account)
    },

    async createSession(session) {
      if (!accounts.has(session.userId)) throw new Error('Account does not exist.')
      sessions.set(session.tokenHash, copy(session))
    },

    async findValidSessionByTokenHash(tokenHash) {
      const session = sessions.get(tokenHash)
      if (!session || Date.parse(session.expiresAt) <= Date.now()) return null
      const user = accounts.get(session.userId)
      return user ? { session: copy(session), user: copy(user) } : null
    },

    async revokeSessionByTokenHash(tokenHash) {
      sessions.delete(tokenHash)
    },

    async deleteExpiredSessions() {
      let deleted = 0
      for (const [tokenHash, session] of sessions) {
        if (Date.parse(session.expiresAt) <= Date.now()) {
          sessions.delete(tokenHash)
          deleted += 1
        }
      }
      return deleted
    },
  }
}
