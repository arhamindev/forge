import { randomBytes } from 'node:crypto'
import { HttpError, parseCookies, readJsonBody, sendJson, serializeCookie } from '../middleware/http.js'

const COOKIE_NAME = 'forge_dev_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24
const DEMO_CREDENTIALS = {
  email: 'demo@forge.local',
  password: 'forge-demo',
}
const DEMO_USER = {
  id: 'dev-forge-account',
  fullName: 'Alex Morgan',
  email: DEMO_CREDENTIALS.email,
  phone: '+1 415 555 0136',
  country: 'United States',
  city: 'San Francisco',
  areaCode: '94107',
  address: '410 Townsend Street, Unit 12',
}

function setSessionCookie(res, token, maxAgeSeconds) {
  res.setHeader('Set-Cookie', serializeCookie(COOKIE_NAME, token, { maxAgeSeconds }))
}

export async function handleDevSession(req, res, { devSessions }) {
  const token = parseCookies(req)[COOKIE_NAME]
  if (req.method === 'GET') {
    const session = token ? devSessions.get(token) : null
    if (session && session.expiresAt <= Date.now()) devSessions.delete(token)
    sendJson(res, 200, { user: session && session.expiresAt > Date.now() ? session.user : null })
    return
  }

  const body = await readJsonBody(req)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email !== DEMO_CREDENTIALS.email || body.password !== DEMO_CREDENTIALS.password) {
    throw new HttpError(401, 'invalid_credentials', 'Use the development demo credentials shown on this page.')
  }

  const sessionToken = randomBytes(32).toString('hex')
  devSessions.set(sessionToken, { user: DEMO_USER, expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000 })
  setSessionCookie(res, sessionToken, SESSION_MAX_AGE_SECONDS)
  sendJson(res, 200, { user: DEMO_USER })
}

export async function handleDevSessionLogout(req, res, { devSessions }) {
  const token = parseCookies(req)[COOKIE_NAME]
  if (token) devSessions.delete(token)
  setSessionCookie(res, '', 0)
  sendJson(res, 200, { ok: true })
}
