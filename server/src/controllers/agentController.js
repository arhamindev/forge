import { getAgentStatus, generateAgentReply } from '../services/agentService.js'
import { HttpError, readJsonBody, sendJson } from '../middleware/http.js'
import { listProducts } from '../services/catalogRepository.js'

const MAX_MESSAGES = 16
const MAX_MESSAGE_CHARS = 4000

function validateChatPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'invalid_body', 'Request body must be a JSON object.')
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new HttpError(400, 'invalid_messages', 'messages must be a non-empty array.')
  }

  const messages = body.messages
    .filter((message) => message && typeof message === 'object' && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
    .map((message) => ({ role: message.role, content: message.content.slice(0, MAX_MESSAGE_CHARS) }))
    .filter((message) => message.content.trim())
    .slice(-MAX_MESSAGES)

  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    throw new HttpError(400, 'invalid_messages', 'messages must end with a non-empty user message.')
  }

  const context = body.context && typeof body.context === 'object' && !Array.isArray(body.context) ? body.context : {}
  const page = context.page && typeof context.page === 'object' && !Array.isArray(context.page) ? context.page : { page: 'unknown' }
  const build = context.build && typeof context.build === 'object' && !Array.isArray(context.build)
    ? {
      items: Array.isArray(context.build.items)
        ? context.build.items.slice(0, 12).filter((item) => item && typeof item === 'object').map((item) => ({
          slot: typeof item.slot === 'string' ? item.slot.slice(0, 32) : undefined,
          id: typeof item.id === 'string' ? item.id.slice(0, 64) : undefined,
          name: typeof item.name === 'string' ? item.name.slice(0, 120) : undefined,
          category: typeof item.category === 'string' ? item.category.slice(0, 60) : undefined,
          price: item.price != null ? String(item.price).slice(0, 32) : undefined,
          specs: typeof item.specs === 'string' ? item.specs.slice(0, 400) : undefined,
        }))
        : [],
      total: Number(context.build.total) || 0,
      complete: Boolean(context.build.complete),
      compatible: Boolean(context.build.compatible),
      compatibilityStatus: typeof context.build.compatibilityStatus === 'string'
        ? context.build.compatibilityStatus.slice(0, 40)
        : 'unknown',
      noKnownConflicts: Boolean(context.build.noKnownConflicts),
      missingSlots: Array.isArray(context.build.missingSlots) ? context.build.missingSlots.slice(0, 8).filter((slot) => typeof slot === 'string') : [],
      metrics: context.build.metrics && typeof context.build.metrics === 'object' ? context.build.metrics : {},
      issues: Array.isArray(context.build.issues) ? context.build.issues.slice(0, 12).filter((issue) => issue && typeof issue === 'object').map((issue) => ({
        severity: ['error', 'warning', 'info'].includes(issue.severity) ? issue.severity : 'info',
        code: typeof issue.code === 'string' ? issue.code.slice(0, 60) : undefined,
        title: typeof issue.title === 'string' ? issue.title.slice(0, 160) : undefined,
        detail: typeof issue.detail === 'string' ? issue.detail.slice(0, 400) : undefined,
      })) : [],
    }
    : null

  return { messages, context: { page, build } }
}

export function handleHealth(_req, res) {
  sendJson(res, 200, {
    status: 'ok',
    service: 'forge-api',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  })
}

export function handleAgentStatus(_req, res) {
  sendJson(res, 200, getAgentStatus())
}

export async function handleAgentChat(req, res, { dbPool }) {
  if (!dbPool) throw new HttpError(503, 'catalog_unavailable', 'The FORGE catalog is unavailable right now.')
  const body = await readJsonBody(req)
  const payload = validateChatPayload(body)
  const parts = await listProducts(dbPool)
  const reply = await generateAgentReply(payload, { parts })
  sendJson(res, 200, reply)
}
