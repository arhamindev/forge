import { buildScriptedAgentReply } from '../lib/scriptedAgent.js'

const API_BASE = (import.meta.env.VITE_AGENT_API_URL || '').replace(/\/$/, '')
const SCRIPTED_REPLY_DELAY_MS = 550

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function localStatus() {
  return {
    status: 'ok',
    mode: 'local',
    aiConfigured: false,
    model: null,
    disclaimer: 'Running a scripted local guide in the browser using the FORGE catalog rules, not an external AI model.',
  }
}

async function scriptedFallback(payload) {
  await wait(SCRIPTED_REPLY_DELAY_MS)
  return buildScriptedAgentReply(payload)
}

export class AgentServiceError extends Error {
  constructor(message, code = 'server', status = 0) {
    super(message)
    this.name = 'AgentServiceError'
    this.code = code
    this.status = status
  }
}

async function parseResponse(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function fetchAgentStatus(signal) {
  let response
  try {
    response = await fetch(`${API_BASE}/api/agent/status`, { signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    return localStatus()
  }
  const data = await parseResponse(response)
  if (!response.ok) return localStatus()
  return data
}

export async function requestAgentReply(payload) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 45000)
  const startedAt = Date.now()
  let response
  try {
    response = await fetch(`${API_BASE}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AgentServiceError('The assistant took too long to respond. Please try again.', 'timeout')
    }
    return scriptedFallback(payload)
  } finally {
    window.clearTimeout(timeout)
  }

  const data = await parseResponse(response)
  if (!response.ok) {
    if (response.status >= 500) return scriptedFallback(payload)
    throw new AgentServiceError(data?.error || 'The assistant could not complete that request.', 'server', response.status)
  }
  if (!data || typeof data.reply !== 'string') {
    return scriptedFallback(payload)
  }
  if ((data.mode ?? 'local') === 'local') {
    const remaining = SCRIPTED_REPLY_DELAY_MS - (Date.now() - startedAt)
    if (remaining > 0) await wait(remaining)
  }
  return data
}
