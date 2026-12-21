import pg from 'pg'

const { Pool } = pg

export function createDbPool(env = process.env) {
  return new Pool({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 5432,
    database: env.DB_NAME || 'forge',
    user: env.DB_USER || 'forge_app',
    password: env.DB_PASSWORD,
    max: Number(env.DB_POOL_MAX) || 10,
    connectionTimeoutMillis: 5000,
  })
}