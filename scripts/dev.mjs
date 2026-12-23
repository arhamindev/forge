import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const clientDir = join(rootDir, 'client')
const viteBin = join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js')
const children = []
let shuttingDown = false

function pipeWithPrefix(stream, prefix, target) {
  if (!stream) return
  const reader = createInterface({ input: stream })
  reader.on('line', (line) => target.write(`[${prefix}] ${line}\n`))
}

function start(name, args, options = {}) {
  const child = spawn(process.execPath, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
    ...options,
  })
  children.push({ name, child })
  pipeWithPrefix(child.stdout, name, process.stdout)
  pipeWithPrefix(child.stderr, name, process.stderr)
  child.on('exit', (code, signal) => {
    if (shuttingDown) return
    console.error(`[${name}] exited (${signal ?? `code ${code}`}). Stopping the other dev process.`)
    shutdown(code && code !== 0 ? code : 1)
  })
  child.on('error', (error) => {
    console.error(`[${name}] failed to start: ${error.message}`)
    shutdown(1)
  })
  return child
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const { child } of children) {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill()
      } catch {
        // Process may already be gone.
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 300).unref()
  Promise.all(children.map(({ child }) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve()
    else child.once('exit', resolve)
  }))).then(() => process.exit(exitCode))
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

console.log('Starting FORGE API server (http://127.0.0.1:3001) and Vite client (http://127.0.0.1:5173)...')
start('api', [join(rootDir, 'server', 'src', 'dev.js')], { cwd: rootDir })
start('web', [viteBin, '--host', '127.0.0.1'], { cwd: clientDir })
