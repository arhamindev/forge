import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_DATA_DIR = fileURLToPath(new URL('../../data', import.meta.url))

export function resolveDataDir(env = process.env) {
  const configured = String(env?.FORGE_DATA_DIR || '').trim()
  return configured ? path.resolve(configured) : DEFAULT_DATA_DIR
}

function emptyDatabase() {
  return { users: [], sessions: [], orders: [] }
}

export function createFileStore(dataDir) {
  const dir = path.resolve(dataDir)
  const file = path.join(dir, 'forge-db.json')
  let database = null

  function load() {
    if (database) return database
    if (existsSync(file)) {
      try {
        const parsed = JSON.parse(readFileSync(file, 'utf8'))
        database = {
          users: Array.isArray(parsed?.users) ? parsed.users : [],
          sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
          orders: Array.isArray(parsed?.orders) ? parsed.orders : [],
        }
      } catch {
        database = emptyDatabase()
      }
    } else {
      database = emptyDatabase()
    }
    return database
  }

  function save() {
    mkdirSync(dir, { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(database, null, 2), 'utf8')
    renameSync(temp, file)
  }

  return {
    createOrder(order) {
      load().orders.push(order)
      save()
      return order
    },
    listOrdersByUser(userId) {
      return load().orders.filter((order) => order.userId === userId)
    },
  }
}
