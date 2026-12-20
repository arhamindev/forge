import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Bot, Minus, Plus, RotateCcw, SendHorizonal, Sparkles, WifiOff, X } from 'lucide-react'
import agentAvatar from '../assets/images/agent-image.png'
import agentFullBody from '../assets/images/agent-full-body-image.png'
import { useAgent } from '../context/AgentContext.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import './AIAgentWidget.css'

const DEFAULT_STARTERS = [
  'Review my current build',
  'What can I build with a $1,200 budget?',
  'Explain which compatibility checks FORGE runs',
  'Which games can my build run?',
]

const MODE_COPY = {
  ai: { label: 'AI connected', note: 'AI replies can be inaccurate. Verify hardware details before buying.' },
  local: { label: 'Local guide', note: 'Local guide. Answers come from the live FORGE catalog and build rules, not a language model.' },
  offline: { label: 'API offline', note: 'The assistant service is unreachable right now. Check your connection and try again.' },
  checking: { label: 'Connecting…', note: 'Checking assistant status.' },
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  ))

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handleChange = (event) => setReduced(event.matches)
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  return reduced
}

function TypewriterText({ text, animate, onDone, onTick }) {
  const reduced = usePrefersReducedMotion()
  const [visibleCount, setVisibleCount] = useState(() => (animate && !reduced ? 0 : text.length))
  const onDoneRef = useRef(onDone)
  const onTickRef = useRef(onTick)

  useEffect(() => {
    onDoneRef.current = onDone
    onTickRef.current = onTick
  })

  useEffect(() => {
    if (!animate) return undefined
    if (reduced) {
      onDoneRef.current?.()
      return undefined
    }
    let rafId = 0
    let start = 0
    const duration = Math.min(3600, Math.max(900, Math.round(text.length * 9)))
    const tick = (now) => {
      if (!start) start = now
      const progress = Math.min(1, (now - start) / duration)
      const next = Math.min(text.length, Math.max(1, Math.round(progress * text.length)))
      setVisibleCount(next)
      onTickRef.current?.()
      if (progress < 1) rafId = window.requestAnimationFrame(tick)
      else onDoneRef.current?.()
    }
    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [animate, reduced, text])

  const done = !animate || reduced || visibleCount >= text.length
  if (done) return <p>{text}</p>

  return (
    <>
      <span className="sr-only">{text}</span>
      <p aria-hidden="true">
        {text.slice(0, visibleCount)}
        <span className="agent-typewriter__caret" aria-hidden="true" />
      </p>
    </>
  )
}

export default function AIAgentWidget() {
  const {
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
    openAgent,
    closeAgent,
    minimizeAgent,
    clearConversation,
    finishReveal,
    sendMessage,
    retryLast,
  } = useAgent()
  const [draft, setDraft] = useState('')
  const [confirmNewChat, setConfirmNewChat] = useState(false)
  const messagesRef = useRef(null)
  const inputRef = useRef(null)
  const modeInfo = MODE_COPY[agentMode] ?? MODE_COPY.checking
  const starters = Array.isArray(pageContext?.suggestions) && pageContext.suggestions.length > 0
    ? pageContext.suggestions.slice(0, 4)
    : DEFAULT_STARTERS

  const scrollMessagesToBottom = useCallback(() => {
    const node = messagesRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [])

  useEffect(() => {
    if (!isOpen || isMinimized) return
    scrollMessagesToBottom()
  }, [messages, isSending, error, isOpen, isMinimized, revealingId, scrollMessagesToBottom])

  useEffect(() => {
    if (!isOpen || isMinimized) return
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [isOpen, isMinimized])

  useEffect(() => {
    if (!isOpen || isMinimized) return undefined
    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      if (confirmNewChat) return
      if (document.querySelector('.picker-overlay, .confirm-overlay')) return
      closeAgent()
      window.requestAnimationFrame(() => {
        document.querySelector('.agent-launcher')?.focus()
      })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isMinimized, closeAgent, confirmNewChat])

  function handleSubmit(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || isSending) return
    setDraft('')
    sendMessage(text)
  }

  function handleSuggestion(text) {
    if (isSending) return
    sendMessage(text)
  }

  function handleNewChat() {
    if (isSending) return
    if (messages.length > 0) {
      setConfirmNewChat(true)
      return
    }
    clearConversation()
    inputRef.current?.focus()
  }

  function confirmNewConversation() {
    clearConversation()
    setConfirmNewChat(false)
    window.requestAnimationFrame(() => inputRef.current?.focus())
  }

  function handleKeyDownInput(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSubmit(event)
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        className="agent-launcher"
        onClick={openAgent}
        aria-label="Open FORGE Agent assistant"
      >
        <span className="agent-launcher__avatar" aria-hidden="true">
          <img src={agentAvatar} alt="" />
        </span>
        <span className="agent-launcher__copy">
          <strong>FORGE Agent</strong>
          <span>Ask about parts, builds, budgets</span>
        </span>
        <Sparkles className="agent-launcher__spark" size={16} aria-hidden="true" />
      </button>
    )
  }

  if (isMinimized) {
    return (
      <div className="agent-bar" role="region" aria-label="FORGE Agent minimized">
        <span className="agent-bar__avatar" aria-hidden="true"><img src={agentAvatar} alt="" /></span>
        <div className="agent-bar__copy">
          <strong>FORGE Agent</strong>
          <span>{isSending ? 'Thinking…' : modeInfo.label}</span>
        </div>
        <button type="button" className="icon-btn" onClick={minimizeAgent} aria-label="Restore FORGE Agent">
          <Plus size={18} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn" onClick={closeAgent} aria-label="Close FORGE Agent">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <>
    <section className="agent-panel" role="dialog" aria-modal="false" aria-labelledby="agent-panel-title">
      <header className="agent-panel__head">
        <div className="agent-panel__identity">
          <span className="agent-panel__avatar" aria-hidden="true"><img src={agentAvatar} alt="" /></span>
          <div>
            <h2 id="agent-panel-title">FORGE Agent</h2>
            <p className={`agent-panel__mode agent-panel__mode--${agentMode}`}>
              {agentMode === 'offline' ? <WifiOff size={11} aria-hidden="true" /> : <span aria-hidden="true" />}
              {modeInfo.label}
              {pageContext?.pageLabel && <span className="agent-panel__context"> · {pageContext.pageLabel}</span>}
            </p>
          </div>
        </div>
        <div className="agent-panel__controls">
          <button type="button" className="icon-btn" onClick={handleNewChat} aria-label="Start new conversation" title="New chat">
            <RotateCcw size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn" onClick={minimizeAgent} aria-label="Minimize FORGE Agent" title="Minimize">
            <Minus size={18} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn" onClick={closeAgent} aria-label="Close FORGE Agent" title="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="agent-panel__messages" ref={messagesRef} aria-live="polite" aria-busy={isSending}>
        {messages.length === 0 && (
          <div className="agent-welcome">
            <div className="agent-welcome__art">
              <img src={agentFullBody} alt="FORGE Agent mascot" />
            </div>
            <p className="agent-welcome__kicker"><Bot size={13} aria-hidden="true" /> Your build guide</p>
            <h3>How can I help with your next PC?</h3>
            <p>
              I read the current FORGE page and your saved build, so I can review compatibility,
              search the component catalog, suggest budget plans, and explain game targets.
            </p>
            <div className="agent-welcome__starters">
              {starters.map((question) => (
                <button key={question} type="button" onClick={() => handleSuggestion(question)}>
                  {question}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          const isRevealing = message.role === 'assistant' && message.id === revealingId
          return (
            <div key={message.id} className={`agent-message agent-message--${message.role}`}>
              {message.role === 'assistant' && (
                <span className="agent-message__avatar" aria-hidden="true"><img src={agentAvatar} alt="" /></span>
              )}
              <div className="agent-message__body">
                <div className="agent-message__bubble">
                  {message.role === 'assistant' && message.mode && (
                    <span className="agent-message__tag">{message.mode === 'ai' ? 'AI' : 'Local guide'}</span>
                  )}
                  {message.role === 'assistant' ? (
                    <TypewriterText
                      text={message.content}
                      animate={isRevealing}
                      onDone={() => finishReveal(message.id)}
                      onTick={scrollMessagesToBottom}
                    />
                  ) : (
                    <p>{message.content}</p>
                  )}
                </div>
                {!isRevealing && Array.isArray(message.actions) && message.actions.length > 0 && (
                  <div className="agent-message__actions">
                    {message.actions.map((action) => (
                      <Link key={`${message.id}-${action.to}-${action.label}`} to={action.to} onClick={closeAgent}>
                        {action.label}
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {isSending && (
          <div className="agent-message agent-message--assistant">
            <span className="agent-message__avatar" aria-hidden="true"><img src={agentAvatar} alt="" /></span>
            <div className="agent-message__body">
              <div className="agent-message__bubble agent-message__bubble--typing" aria-label="FORGE Agent is typing">
                <span /><span /><span />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="agent-error" role="alert">
            <p>{error}</p>
            {lastFailedText && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={retryLast} disabled={isSending}>
                Try again
              </button>
            )}
          </div>
        )}

        {!isSending && !revealingId && lastSuggestions.length > 0 && messages.length > 0 && (
          <div className="agent-followups">
            <span>Follow up</span>
            <div>
              {lastSuggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => handleSuggestion(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <form className="agent-panel__composer" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="agent-input">Ask FORGE Agent</label>
        <textarea
          id="agent-input"
          ref={inputRef}
          rows={1}
          value={draft}
          maxLength={2000}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDownInput}
          placeholder="Ask about parts, compatibility, budgets…"
        />
        <button type="submit" className="agent-panel__send" disabled={isSending || !draft.trim()} aria-label="Send message">
          <SendHorizonal size={17} aria-hidden="true" />
        </button>
      </form>

      <p className="agent-panel__note">{modeInfo.note}</p>
    </section>
    <ConfirmDialog
      open={confirmNewChat}
      title="Start a new conversation?"
      description="This clears the saved FORGE Agent history on this device. Your build and cart are not affected."
      confirmLabel="Start new chat"
      cancelLabel="Keep history"
      tone="danger"
      onConfirm={confirmNewConversation}
      onCancel={() => setConfirmNewChat(false)}
    />
    </>
  )
}
