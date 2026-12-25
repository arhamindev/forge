import { randomUUID } from 'node:crypto'
import { HttpError, parseCookies, readJsonBody, sendJson, serializeCookie } from '../middleware/http.js'
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  createSessionToken,
  hashPassword,
  hashSessionToken,
  publicUser,
  validateLogin,
  validateProfileUpdate,
  validateRegistration,
  verifyPassword,
} from '../services/authService.js'

const DUMMY_PASSWORD_CREDENTIALS = hashPassword('FORGE-invalid-account-password')

function isSecureRequest(req, env) {
  if (String(env.NODE_ENV || '').toLowerCase() === 'production') return true
  if (String(env.FORGE_COOKIE_SECURE || '').toLowerCase() === 'true') return true
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
  return req.socket?.encrypted === true || forwardedProto === 'https'
}

function getAuthRepository(authRepository) {
  if (!authRepository) {
    throw new HttpError(503, 'auth_unavailable', 'The account service is unavailable right now.')
  }
  return authRepository
}

function setSessionCookie(req, res, token, env) {
  res.setHeader(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE, token, { maxAgeSeconds: SESSION_TTL_MS / 1000, secure: isSecureRequest(req, env) }),
  )
}

export function clearSessionCookie(req, res, env) {
  res.setHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAgeSeconds: 0, secure: isSecureRequest(req, env) }))
}

function createSessionRecord(userId, tokenHash) {
  const now = Date.now()
  return {
    id: randomUUID(),
    userId,
    tokenHash,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  }
}

export async function readSession(req, authRepository) {
  const token = parseCookies(req)[SESSION_COOKIE]
  if (!token) return null
  const session = await getAuthRepository(authRepository).findValidSessionByTokenHash(hashSessionToken(token))
  return session
}

export async function requireUser(req, authRepository) {
  const session = await readSession(req, authRepository)
  if (!session) throw new HttpError(401, 'unauthenticated', 'Please sign in to continue.')
  return session
}

function isEmailConflict(error) {
  return error?.code === '23505' && error?.constraint === 'accounts_email_unique'
}

function emailConflictError() {
  const message = 'An account already exists with this email address.'
  return new HttpError(409, 'email_taken', message, { email: message })
}

export async function handleRegister(req, res, { env, authRepository }) {
  const body = await readJsonBody(req)
  const values = validateRegistration(body)
  const repository = getAuthRepository(authRepository)
  const userId = randomUUID()
  const { token, tokenHash } = createSessionToken()
  const { password, ...accountValues } = values
  const account = { id: userId, ...accountValues, ...hashPassword(password) }

  let user
  try {
    user = await repository.createAccountAndSession(account, createSessionRecord(userId, tokenHash))
  } catch (error) {
    if (isEmailConflict(error)) throw emailConflictError()
    throw error
  }

  setSessionCookie(req, res, token, env)
  sendJson(res, 201, { user: publicUser(user) })
}

export async function handleLogin(req, res, { env, authRepository }) {
  const body = await readJsonBody(req)
  const values = validateLogin(body)
  const repository = getAuthRepository(authRepository)
  const user = await repository.findAccountByEmail(values.email)
  const passwordMatches = verifyPassword(values.password, user ?? DUMMY_PASSWORD_CREDENTIALS)
  if (!user || !passwordMatches) {
    throw new HttpError(401, 'invalid_credentials', 'Incorrect email or password.')
  }

  const { token, tokenHash } = createSessionToken()
  await repository.createSession(createSessionRecord(user.id, tokenHash))
  setSessionCookie(req, res, token, env)
  sendJson(res, 200, { user: publicUser(user) })
}

export async function handleLogout(req, res, { env, authRepository }) {
  const token = parseCookies(req)[SESSION_COOKIE]
  if (token) {
    await getAuthRepository(authRepository).revokeSessionByTokenHash(hashSessionToken(token))
  }
  clearSessionCookie(req, res, env)
  sendJson(res, 200, { ok: true })
}

export async function handleMe(req, res, { authRepository }) {
  const session = await readSession(req, authRepository)
  sendJson(res, 200, { user: publicUser(session?.user ?? null) })
}

export async function handleUpdateProfile(req, res, { authRepository }) {
  const { user } = await requireUser(req, authRepository)
  const body = await readJsonBody(req)
  const values = validateProfileUpdate(body)
  const updated = await getAuthRepository(authRepository).updateProfile(user.id, values)
  if (!updated) throw new HttpError(401, 'unauthenticated', 'Please sign in to continue.')
  sendJson(res, 200, { user: publicUser(updated) })
}

export async function handleForgotPassword(req, res) {
  const body = await readJsonBody(req)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'validation_error', 'Enter a valid email address.', { email: 'Enter a valid email address.' })
  }
  throw new HttpError(
    501,
    'password_reset_unavailable',
    'Password reset by email is not configured on this server yet. Contact the site administrator to regain access to your account.',
  )
}
