import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useBuild } from './BuildContext.jsx'
import { formatPartSpecs } from '@shared/catalog.js'
import { fetchAgentStatus, requestAgentReply } from '../services/agent.js'

const HISTORY_KEY = 'forge.agent.history.v1'
const MAX_STORED_MESSAGES = 60
const AgentContext = createContext(null)

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function readStoredMessages() {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string').slice(-MAX_STORED_MESSAGES)
  } catch {
    return []
  }
}

function buildContextSummary(evaluation) {
  return {
    items: Object.entries(evaluation.items)
      .filter(([, part]) => Boolean(part))
      .map(([slot, part]) => ({
        slot,
        id: part.id,
        name: part.name,
        category: part.category,
        price: part.price,
        specs: formatPartSpecs(part),
      })),
    total: evaluation.total,
    complete: evaluation.complete,
    compatible: evaluation.compatible,
    compatibilityStatus: evaluation.compatibilityStatus,
    noKnownConflicts: evaluation.noKnownConflicts,
    missingSlots: evaluation.missingSlots,
    metrics: evaluation.metrics,
    issues: evaluation.issues.map((issue) => ({
      severity: issue.severity,
      code: issue.code,
      title: issue.title,
      detail: issue.detail,
    })),
  }
}

export function AgentProvider({ children }) {
  const { evaluation } = useBuild()
  const [messages, setMessages] = useState(readStoredMessages)
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const [lastFailedText, setLastFailedText] = useState('')
  const [pageContext, setPageContext] = useState(null)
  const [agentMode, setAgentMode] = useState('checking')
  const [lastSuggestions, setLastSuggestions] = useState([])
  const [revealingId, setRevealingId] = useState(null)
  const messagesRef = useRef(messages)
  const pageContextRef = useRef(pageContext)
  const sendingRef = useRef(false)

  useEffect(() => {
    messagesRef.current = messages
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)))
    } catch {
      // Persisting history is optional when storage is unavailable.
    }
  }, [messages])

  useEffect(() => {
    pageContextRef.current = pageContext
  }, [pageContext])

  useEffect(() => {
    const controller = new AbortController()
    fetchAgentStatus(controller.signal)
      .then((status) => setAgentMode(status?.mode === 'ai' ? 'ai' : 'local'))
      .catch((statusError) => {
        if (statusError?.name !== 'AbortError') setAgentMode('offline')
      })
    return () => controller.abort()
  }, [])

  const openAgent = useCallback(() => {
    setIsOpen(true)
    setIsMinimized(false)
  }, [])

  const closeAgent = useCallback(() => {
    setIsOpen(false)
    setIsMinimized(false)
    setRevealingId(null)
  }, [])

  const minimizeAgent = useCallback(() => {
    setIsMinimized((current) => !current)
    setRevealingId(null)
  }, [])

  const clearConversation = useCallback(() => {
    setMessages([])
    setError('')
    setLastFailedText('')
    setLastSuggestions([])
    setRevealingId(null)
  }, [])

  const finishReveal = useCallback((messageId) => {
    setRevealingId((current) => (current === messageId ? null : current))
  }, [])

  const submitMessage = useCallback(async (rawText, { retry = false } = {}) => {
    const text = String(rawText || '').trim()
    if (!text || sendingRef.current) return
    sendingRef.current = true
    setIsSending(true)
    setRevealingId(null)
    setError('')
    setLastFailedText('')

    const userMessage = { id: makeId('user'), role: 'user', content: text, at: new Date().toISOString() }
    const history = retry ? messagesRef.current : [...messagesRef.current, userMessage]
    if (!retry) setMessages(history)

    const requestMessages = history
      .filter((message) => ['user', 'assistant'].includes(message.role))
      .slice(-16)
      .map((message) => ({ role: message.role, content: message.content }))

    try {
      const response = await requestAgentReply({
        messages: requestMessages,
        context: {
          page: pageContextRef.current ?? { page: 'unknown' },
          build: buildContextSummary(evaluation),
        },
      })
      const assistantMessage = {
        id: makeId('assistant'),
        role: 'assistant',
        content: response.reply,
        mode: response.mode ?? 'local',
        actions: Array.isArray(response.actions) ? response.actions.filter((action) => action?.label && action?.to?.startsWith('/')) : [],
        at: new Date().toISOString(),
      }
      setMessages((current) => [...current, assistantMessage])
      setRevealingId(assistantMessage.id)
      setLastSuggestions(Array.isArray(response.suggestions) ? response.suggestions.filter((item) => typeof item === 'string').slice(0, 4) : [])
      setAgentMode(response.mode === 'ai' ? 'ai' : 'local')
    } catch (requestError) {
      setError(requestError?.message || 'The assistant could not respond right now.')
      setLastFailedText(text)
      if (requestError?.code === 'offline') setAgentMode('offline')
    } finally {
      sendingRef.current = false
      setIsSending(false)
    }
  }, [evaluation])

  const retryLast = useCallback(() => {
    if (!lastFailedText) return
    submitMessage(lastFailedText, { retry: true })
  }, [lastFailedText, submitMessage])

  const value = useMemo(() => ({
    messages,
    isOpen,
    isMinimized,
    isSending,
    error,
    lastFailedText,
    pageContext,
    agentMode,
    lastSuggestions,
    revealingId,
    setPageContext,
    openAgent,
    closeAgent,
    minimizeAgent,
    clearConversation,
    finishReveal,
    sendMessage: (text) => submitMessage(text),
    retryLast,
  }), [messages, isOpen, isMinimized, isSending, error, lastFailedText, pageContext, agentMode, lastSuggestions, revealingId, openAgent, closeAgent, minimizeAgent, clearConversation, finishReveal, submitMessage, retryLast])

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>
}

export function useAgent() {
  const context = useContext(AgentContext)
  if (!context) throw new Error('useAgent must be used inside AgentProvider')
  return context
}

export function usePageContext(context) {
  const { setPageContext } = useAgent()
  const serialized = JSON.stringify(context ?? null)
  useEffect(() => {
    setPageContext(serialized ? JSON.parse(serialized) : null)
    return () => setPageContext(null)
  }, [serialized, setPageContext])
}
