export class HttpError extends Error {
  constructor(status, code, message, fields = null) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export function parseCookies(req) {
  const header = req?.headers?.cookie
  if (!header || typeof header !== 'string') return {}
  const cookies = {}
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    const key = part.slice(0, index).trim()
    if (!key) continue
    try {
      cookies[key] = decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      cookies[key] = part.slice(index + 1).trim()
    }
  }
  return cookies
}

export function serializeCookie(name, value, { maxAgeSeconds, secure = false } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax']
  if (typeof maxAgeSeconds === 'number') parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`)
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.headersSent) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

export function applyCors(req, res, env = process.env) {
  const origin = req.headers.origin
  if (!origin) return false
  const configured = String(env.CORS_ORIGIN || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  const allowed = configured.length
    ? configured
    : ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']
  if (!allowed.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Vary', 'Origin')
  return true
}

export function isTrustedRequestOrigin(req, env = process.env) {
  const origin = req.headers.origin
  if (!origin) return true

  let normalizedOrigin
  try {
    const parsed = new URL(origin)
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) return false
    normalizedOrigin = parsed.origin
  } catch {
    return false
  }

  const configured = String(env.CORS_ORIGIN || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  const allowedOrigins = configured.length
    ? configured
    : ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']
  if (allowedOrigins.includes(normalizedOrigin)) return true

  const host = req.headers.host
  if (!host) return false
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim()
  const protocol = forwardedProto
    ? `${forwardedProto.replace(/:$/, '')}:`
    : req.socket?.encrypted ? 'https:' : 'http:'
  try {
    return new URL(`${protocol}//${host}`).origin === normalizedOrigin
  } catch {
    return false
  }
}

export async function readJsonBody(req, limitBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false

    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }

    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > limitBytes) {
        fail(new HttpError(413, 'payload_too_large', 'Request body is too large.'))
        req.resume()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new HttpError(400, 'invalid_json', 'Request body must be valid JSON.'))
      }
    })
    req.on('error', () => fail(new HttpError(400, 'request_error', 'Could not read the request body.')))
  })
}
