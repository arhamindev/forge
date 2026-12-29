import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createForgeServer } from './server.js'
import { getAgentStatus } from './services/agentService.js'
import { createAuthRepository } from './services/authRepository.js'
import { createDbPool } from './db/pool.js'
import { runMigrations } from './db/migrate.js'
import { SESSION_CLEANUP_INTERVAL_MS, startSessionCleanup } from './services/sessionCleanup.js'

export { createForgeServer }

const envFile = fileURLToPath(new URL('../../.env', import.meta.url))
if (existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envFile)
  } catch (error) {
    console.warn(`Could not load .env file: ${error?.message || 'unknown error'}`)
  }
}

const poolEndPromises = new WeakMap()
const serverShutdownPromises = new WeakMap()

function endPool(pool) {
  if (!poolEndPromises.has(pool)) {
    poolEndPromises.set(pool, Promise.resolve().then(() => pool.end()))
  }
  return poolEndPromises.get(pool)
}

function closeHttpServer(server) {
  if (!server.listening) return Promise.resolve()
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

function shutdownServer(server, dbPool) {
  if (!serverShutdownPromises.has(server)) {
    const shutdown = Promise.resolve().then(async () => {
      let shutdownError = null
      try {
        await closeHttpServer(server)
      } catch (error) {
        shutdownError = error
      }
      try {
        await endPool(dbPool)
      } catch (error) {
        if (!shutdownError) shutdownError = error
      }
      if (shutdownError) throw shutdownError
    })
    serverShutdownPromises.set(server, shutdown)
  }
  return serverShutdownPromises.get(server)
}

async function closePoolAfterStartupError(pool, error, message) {
  const startupError = new Error(`${message}: ${error?.message || 'Unknown database error'}`)
  startupError.cause = error
  try {
    await endPool(pool)
  } catch (cleanupError) {
    startupError.cleanupError = cleanupError
  }
  return startupError
}

export async function startServer({
  env = process.env,
  distDir,
  dbPoolFactory = createDbPool,
  migrationRunner = runMigrations,
  signal,
  onPoolCreated,
  sessionCleanupEnabled = false,
  sessionCleanupIntervalMs = SESSION_CLEANUP_INTERVAL_MS,
} = {}) {
  const port = env.PORT === undefined || String(env.PORT).trim() === '' ? 3001 : Number(env.PORT)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError('PORT must be an integer between 0 and 65535.')
  }
  const host = env.HOST || '127.0.0.1'
  const dbPool = dbPoolFactory(env)
  onPoolCreated?.(dbPool)

  dbPool.on?.('error', (error) => {
    console.error(`FORGE PostgreSQL pool error: ${error?.message || 'Unknown pool error'}`)
  })

  try {
    await dbPool.query('SELECT 1')
  } catch (error) {
    throw await closePoolAfterStartupError(dbPool, error, 'PostgreSQL connection check failed')
  }

  if (signal?.aborted) {
    throw await closePoolAfterStartupError(dbPool, new Error('Startup interrupted by shutdown signal'), 'FORGE startup cancelled')
  }

  try {
    await migrationRunner(dbPool)
  } catch (error) {
    throw await closePoolAfterStartupError(dbPool, error, 'PostgreSQL migrations failed')
  }

  if (signal?.aborted) {
    throw await closePoolAfterStartupError(dbPool, new Error('Startup interrupted by shutdown signal'), 'FORGE startup cancelled')
  }

  const authRepository = createAuthRepository(dbPool)
  const server = createForgeServer({ env, dbPool, authRepository, ...(distDir ? { distDir } : {}) })
  server.dbPool = dbPool
  server.on('close', () => {
    void Promise.resolve(stopSessionCleanup())
      .then(() => endPool(dbPool))
      .catch((error) => {
        console.error(`FORGE PostgreSQL shutdown error: ${error?.message || 'Unknown shutdown error'}`)
      })
  })
  let stopSessionCleanup = async () => {}
  let serverShutdownPromise = null
  server.shutdown = () => {
    if (!serverShutdownPromise) {
      serverShutdownPromise = Promise.resolve(stopSessionCleanup()).then(() => shutdownServer(server, dbPool))
    }
    return serverShutdownPromise
  }

  try {
    await new Promise((resolve, reject) => {
      const onError = (error) => reject(error)
      server.once('error', onError)
      server.listen(port, host, () => {
        server.off('error', onError)
        resolve()
      })
    })
  } catch (error) {
    throw await closePoolAfterStartupError(dbPool, error, 'FORGE HTTP server failed to listen')
  }

  const address = server.address()
  const status = getAgentStatus(env)
  console.log(`FORGE server listening on http://${host}:${typeof address === 'object' && address ? address.port : port}`)
  console.log(`Agent mode: ${status.mode}${status.model ? ` (${status.model})` : ''}`)
  console.log('PostgreSQL connection verified.')
  if (sessionCleanupEnabled && typeof authRepository.deleteExpiredSessions === 'function') {
    stopSessionCleanup = startSessionCleanup(authRepository, { intervalMs: sessionCleanupIntervalMs })
  }
  return server
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  let server = null
  let pool = null
  let shutdownRequested = false
  let shutdownPromise = null
  const startupAbort = new AbortController()

  const startupPromise = startServer({
    signal: startupAbort.signal,
    onPoolCreated: (createdPool) => { pool = createdPool },
    sessionCleanupEnabled: true,
  }).then((startedServer) => {
    server = startedServer
    return startedServer
  }).catch((error) => {
    if (!shutdownRequested) {
      console.error(`FORGE server startup failed: ${error?.message || 'Unknown startup error'}`)
      process.exitCode = 1
    }
    return null
  })

  const shutdown = () => {
    if (shutdownPromise) return
    shutdownRequested = true
    startupAbort.abort()
    shutdownPromise = (async () => {
      const startedServer = await startupPromise
      if (startedServer) {
        await startedServer.shutdown()
      } else if (pool) {
        await endPool(pool)
      }
    })()
    shutdownPromise.catch((error) => {
      console.error(`FORGE shutdown failed: ${error?.message || 'Unknown shutdown error'}`)
      process.exitCode = 1
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}
