import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const appPath = fileURLToPath(new URL('./app.js', import.meta.url))
const child = spawn(process.execPath, [appPath], {
  stdio: 'inherit',
  env: { ...process.env, FORGE_DEV_AUTH: 'true' },
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => child.kill(signal))
}

child.on('error', (error) => {
  console.error(`Could not start the FORGE development API: ${error.message}`)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0)
})
