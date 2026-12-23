import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { validateEmail } from '../lib/validate.js'
import './DevLoginPage.css'

export default function DevLoginPage() {
  const { login, bootError, refreshUser } = useAuth()
  const [values, setValues] = useState({ email: '', password: '' })
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(false)
  const [view, setView] = useState('login')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [busy, setBusy] = useState(false)

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setError('')
  }

  async function submitLogin(event) {
    event.preventDefault()
    const nextErrors = {}
    const emailError = validateEmail(values.email)
    if (emailError) nextErrors.email = emailError
    if (!values.password) nextErrors.password = 'Enter your password.'
    setErrors(nextErrors)
    setError('')
    if (Object.keys(nextErrors).length) return
    setBusy(true)
    try {
      await login({ email: values.email.trim().toLowerCase(), password: values.password })
    } catch (loginError) {
      setError(loginError?.message || 'Sign in failed. Check the demo credentials and try again.')
    } finally {
      setBusy(false)
    }
  }

  function submitReset(event) {
    event.preventDefault()
    const emailError = validateEmail(resetEmail)
    if (emailError) {
      setErrors({ resetEmail: emailError })
      return
    }
    setErrors({})
    setResetSent(true)
  }

  return (
    <main className="dev-login">
      <header className="dev-login__top">
        <Link className="dev-login__brand" to="/" aria-label="FORGE">FORGE<span>.</span></Link>
        <span className="dev-login__environment"><span /> DEVELOPMENT PREVIEW</span>
      </header>
      <div className="dev-login__layout">
        <section className="dev-login__intro">
          <p className="dev-login__eyebrow">YOUR FORGE ACCOUNT</p>
          <h1>Build plans.<br />Kept in reach.</h1>
          <p className="dev-login__description">Sign in to explore the account experience, manage a sample profile and revisit your PC configurations.</p>
          <div className="dev-login__notice">
            <ShieldCheck size={18} />
            <p>This is a development-only sign-in. Your session lives in the running API process and ends when that process restarts.</p>
          </div>
        </section>

        <section className="dev-login__card" aria-labelledby="dev-login-title">
          {view === 'login' && (
            <>
              <p className="dev-login__eyebrow">ACCOUNT ACCESS</p>
              <h2 id="dev-login-title">Sign in to FORGE</h2>
              <p className="dev-login__card-copy">Use the demo account to continue.</p>
              <div className="dev-login__credentials">
                <span>DEMO EMAIL</span><code>demo@forge.local</code>
                <span>DEMO PASSWORD</span><code>forge-demo</code>
              </div>
              {bootError && (
                <div className="dev-login__error" role="alert">
                  <p>{bootError}</p>
                  <button type="button" onClick={() => refreshUser()}>Try again</button>
                </div>
              )}
              {error && <p className="dev-login__error" role="alert">{error}</p>}
              <form className="dev-login__form" onSubmit={submitLogin} noValidate>
                <label className="dev-login__field">
                  <span>Email address</span>
                  <input
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    value={values.email}
                    onChange={(event) => update('email', event.target.value)}
                    placeholder="you@example.com"
                    aria-invalid={errors.email ? 'true' : undefined}
                  />
                  {errors.email && <small>{errors.email}</small>}
                </label>
                <label className="dev-login__field">
                  <span>Password</span>
                  <span className="dev-login__password">
                    <input
                      type={visible ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={values.password}
                      onChange={(event) => update('password', event.target.value)}
                      placeholder="Enter your password"
                      aria-invalid={errors.password ? 'true' : undefined}
                    />
                    <button type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
                      {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                  {errors.password && <small>{errors.password}</small>}
                </label>
                <div className="dev-login__form-options">
                  <label><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>Remember me</span></label>
                  <button type="button" onClick={() => { setView('forgot'); setResetEmail(values.email); setErrors({}); setError('') }}>Forgot password?</button>
                </div>
                <p className="dev-login__remember-note">{remember ? 'This visual preference does not preserve your session after the API restarts.' : 'Your sign-in is not stored in browser storage.'}</p>
                <button className="dev-login__submit" type="submit" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} />
                </button>
              </form>
              <p className="dev-login__create">New to FORGE? <button type="button" onClick={() => setView('create')}>Create an account</button></p>
            </>
          )}

          {view === 'forgot' && (
            <>
              <p className="dev-login__eyebrow">PASSWORD HELP</p>
              <h2 id="dev-login-title">{resetSent ? 'Request previewed' : 'Reset your password'}</h2>
              {resetSent ? (
                <div className="dev-login__reset-confirm">
                  <p>A password reset email has not been sent. This screen only demonstrates the intended confirmation step.</p>
                  <button type="button" className="dev-login__submit" onClick={() => { setView('login'); setResetSent(false) }}>Back to sign in <ArrowRight size={17} /></button>
                </div>
              ) : (
                <form className="dev-login__form" onSubmit={submitReset} noValidate>
                  <p className="dev-login__card-copy">Enter your email to preview the reset flow. Email delivery is not connected.</p>
                  <label className="dev-login__field">
                    <span>Email address</span>
                    <input type="email" autoComplete="email" value={resetEmail} onChange={(event) => { setResetEmail(event.target.value); setErrors({}) }} placeholder="you@example.com" aria-invalid={errors.resetEmail ? 'true' : undefined} />
                    {errors.resetEmail && <small>{errors.resetEmail}</small>}
                  </label>
                  <button className="dev-login__submit" type="submit">Continue <ArrowRight size={17} /></button>
                  <button className="dev-login__back" type="button" onClick={() => { setView('login'); setErrors({}) }}>Back to sign in</button>
                </form>
              )}
            </>
          )}

          {view === 'create' && (
            <>
              <p className="dev-login__eyebrow">CREATE ACCOUNT</p>
              <h2 id="dev-login-title">Account creation is not connected</h2>
              <p className="dev-login__card-copy">This preview uses one temporary development account. No account or password will be created.</p>
              <div className="dev-login__credentials"><span>USE DEMO EMAIL</span><code>demo@forge.local</code><span>USE DEMO PASSWORD</span><code>forge-demo</code></div>
              <button type="button" className="dev-login__submit" onClick={() => { setView('login'); setValues({ email: 'demo@forge.local', password: 'forge-demo' }) }}>Return to sign in <ArrowRight size={17} /></button>
            </>
          )}
        </section>
      </div>
      <footer className="dev-login__footer">FORGE · PC planning preview</footer>
    </main>
  )
}
