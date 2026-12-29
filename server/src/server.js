import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveApiRoute } from './routes/apiRoutes.js'
import { applyCors, HttpError, isTrustedRequestOrigin, sendJson } from './middleware/http.js'
import { createAuthRepository } from './services/authRepository.js'
import { createOrderRepository } from './services/orderRepository.js'
import { createSavedBuildRepository } from './services/savedBuildRepository.js'
import { createRateLimiter } from './services/authRateLimit.js'

const DEFAULT_DIST_DIR = fileURLToPath(new URL('../../client/dist', import.meta.url))

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

function sendText(res, status, message) {
  if (res.headersSent) return
  const body = `${message}\n`
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function serveFile(req, res, filePath, { cacheControl = 'no-cache' } = {}) {
  let stats
  try {
    stats = statSync(filePath)
  } catch {
    return false
  }
  if (!stats.isFile()) return false
  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stats.size,
    'Cache-Control': cacheControl,
  })
  if (req.method === 'HEAD') {
    res.end()
    return true
  }
  const stream = createReadStream(filePath)
  stream.on('error', () => res.destroy())
  stream.pipe(res)
  return true
}

function serveStatic(req, res, distDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method not allowed')
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')
  let decoded
  try {
    decoded = decodeURIComponent(url.pathname)
  } catch {
    sendText(res, 400, 'Bad request')
    return
  }
  if (decoded.includes('\0')) {
    sendText(res, 400, 'Bad request')
    return
  }

  const distRoot = path.resolve(distDir)
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '')
  const candidate = path.resolve(distRoot, relative)
  const insideDist = candidate === distRoot || candidate.startsWith(`${distRoot}${path.sep}`)
  const indexFile = path.join(distRoot, 'index.html')
  const hasIndex = existsSync(indexFile)

  if (insideDist && candidate !== distRoot && existsSync(candidate)) {
    const isAsset = relative.startsWith(`assets${path.sep}`) || relative.startsWith('assets/')
    if (serveFile(req, res, candidate, { cacheControl: isAsset ? 'public, max-age=31536000, immutable' : 'no-cache' })) return
  }

  if (path.extname(decoded)) {
    sendText(res, 404, 'Not found')
    return
  }

  if (hasIndex && insideDist) {
    serveFile(req, res, indexFile, { cacheControl: 'no-cache' })
    return
  }

  sendText(res, 503, 'The FORGE client build was not found. Run "npm run build" in the project root, or use "npm run dev" for the Vite development server.')
}

const csrfProtectedPaths = new Set([
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/profile',
  '/api/orders',
  '/api/builds',
])

export function createForgeServer({
  distDir = DEFAULT_DIST_DIR,
  env = process.env,
  dbPool = null,
  authRepository: providedAuthRepository = null,
  orderRepository: providedOrderRepository = null,
  savedBuildRepository: providedSavedBuildRepository = null,
  authRateLimits = { login: 10, register: 5, windowMs: 15 * 60 * 1000 },
} = {}) {
  const authRepository = providedAuthRepository ?? (dbPool ? createAuthRepository(dbPool) : null)
  const orderRepository = providedOrderRepository ?? (dbPool ? createOrderRepository(dbPool) : null)
  const savedBuildRepository = providedSavedBuildRepository ?? (dbPool ? createSavedBuildRepository(dbPool) : null)
  const authRateLimiters = new Map([
    ['POST /api/auth/login', createRateLimiter({ limit: authRateLimits.login, windowMs: authRateLimits.windowMs })],
    ['POST /api/auth/register', createRateLimiter({ limit: authRateLimits.register, windowMs: authRateLimits.windowMs })],
  ])
  const context = { env, dbPool, authRepository, orderRepository, savedBuildRepository }
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const pathname = url.pathname
      applyCors(req, res, env)

      if (req.method === 'OPTIONS' && (pathname.startsWith('/api/') || pathname === '/api')) {
        res.writeHead(204, { 'Content-Length': 0 })
        res.end()
        return
      }

      if (pathname === '/api' || pathname.startsWith('/api/')) {
        const match = resolveApiRoute(req.method, pathname)
        if (match.status === 'not-found') {
          sendJson(res, 404, { error: { code: 'not_found', message: 'API route not found.' } })
          return
        }
        if (match.status === 'method-not-allowed') {
          sendJson(
            res,
            405,
            { error: { code: 'method_not_allowed', message: `Use ${match.allowed.join(' or ')} for this route.` } },
            { Allow: match.allowed.join(', ') },
          )
          return
        }
        const isSavedBuildMutation = /^\/api\/builds\/[^/]+$/.test(pathname)
          && (req.method === 'PUT' || req.method === 'DELETE')
        if ((csrfProtectedPaths.has(pathname) || isSavedBuildMutation) && !isTrustedRequestOrigin(req, env)) {
          throw new HttpError(403, 'untrusted_origin', 'This request origin is not allowed.')
        }
        const limiter = authRateLimiters.get(`${req.method} ${pathname}`)
        if (limiter) {
          const retryAfterSeconds = limiter.consume(req.socket?.remoteAddress || 'unknown')
          if (retryAfterSeconds !== null) {
            sendJson(res, 429, {
              error: {
                code: 'rate_limited',
                message: 'Too many authentication attempts. Try again later.',
              },
            }, { 'Retry-After': String(retryAfterSeconds) })
            return
          }
        }
        await match.handler(req, res, { ...context, params: match.params })
        return
      }

      serveStatic(req, res, distDir)
    } catch (error) {
      const isHttpError = error instanceof HttpError
      if (!isHttpError) console.error('FORGE server error:', error?.message || error)
      if (!res.headersSent) {
        sendJson(res, isHttpError ? error.status : 500, {
          error: {
            code: isHttpError ? error.code : 'internal_error',
            message: isHttpError ? error.message : 'Something went wrong on the FORGE server.',
            ...(isHttpError && error.fields ? { fields: error.fields } : {}),
          },
        })
      } else {
        res.end()
      }
    }
  })
}
