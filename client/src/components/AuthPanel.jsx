import { useEffect, useId, useState } from 'react'
import { CircleAlert, Eye, EyeOff, Info, KeyRound, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { authApi } from '../services/auth.js'
import {
  validateEmail,
  validateLoginFields,
  validateRegistrationFields,
} from '../lib/validate.js'
import FormField from './FormField.jsx'
import AddressFields from './AddressFields.jsx'
import './AuthPanel.css'

const EMPTY_SIGNUP = {
  fullName: '',
  email: '',
  phone: '',
  country: '',
  city: '',
  areaCode: '',
  address: '',
  password: '',
  confirmPassword: '',
}

const VIEW_COPY = {
  login: {
    eyebrow: 'Account',
    title: 'Log in to FORGE',
    description: 'Access your saved delivery details and finish checkout faster.',
  },
  signup: {
    eyebrow: 'Create account',
    title: 'Create your FORGE account',
    description: 'Save your delivery details and check out faster. Browsing, building, and compatibility checks never require an account.',
  },
  forgot: {
    eyebrow: 'Password help',
    title: 'Forgot your password?',
    description: 'Enter the email address linked to your account and we will explain how to reset it.',
  },
}

function trimmed(values) {
  const next = {}
  for (const [key, value] of Object.entries(values)) {
    next[key] = typeof value === 'string' ? value.trim() : value
  }
  return next
}

function PasswordField({ id, label, value, onChange, error, autoComplete, hint, disabled, placeholder, toggleLabel }) {
  const [visible, setVisible] = useState(false)
  const describedBy = [error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className={`form-field${error ? ' has-error' : ''}`}>
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          name={id}
          className="input"
          type={visible ? 'text' : 'password'}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={128}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="password-field__toggle"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? `Hide ${toggleLabel}` : `Show ${toggleLabel}`}
          aria-pressed={visible}
          disabled={disabled}
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
      {hint && <p className="form-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="form-field__error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  )
}

export default function AuthPanel({ initialView = 'login', titleId, notice = null, onSuccess }) {
  const { login, register } = useAuth()
  const fallbackTitleId = useId()
  const headingId = titleId ?? fallbackTitleId
  const uid = useId().replace(/:/g, '')
  const [view, setView] = useState(initialView)
  const [loginValues, setLoginValues] = useState({ email: '', password: '' })
  const [signupValues, setSignupValues] = useState(EMPTY_SIGNUP)
  const [forgotEmail, setForgotEmail] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [info, setInfo] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  const copy = VIEW_COPY[view] ?? VIEW_COPY.login

  function clearFieldError(field) {
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function switchView(nextView) {
    setView(nextView)
    setErrors({})
    setFormError('')
    setInfo('')
    if (nextView === 'forgot') setForgotEmail((current) => current || loginValues.email)
  }

  function updateLogin(field, value) {
    setLoginValues((current) => ({ ...current, [field]: value }))
    clearFieldError(field)
    setFormError('')
  }

  function updateSignup(field, value) {
    setSignupValues((current) => ({ ...current, [field]: value }))
    clearFieldError(field)
    setFormError('')
  }

  async function handleLogin(event) {
    event.preventDefault()
    if (submitting) return
    const nextErrors = validateLoginFields(loginValues)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setFormError('')
      return
    }
    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      const user = await login({ email: loginValues.email.trim().toLowerCase(), password: loginValues.password })
      setLoginValues({ email: '', password: '' })
      onSuccess?.(user)
    } catch (error) {
      if (error?.fields) setErrors(error.fields)
      setFormError(error?.message || 'We could not log you in right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignup(event) {
    event.preventDefault()
    if (submitting) return
    const nextErrors = validateRegistrationFields(signupValues)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setFormError('')
      return
    }
    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      const payload = trimmed(signupValues)
      payload.email = payload.email.toLowerCase()
      const user = await register(payload)
      setSignupValues(EMPTY_SIGNUP)
      onSuccess?.(user)
    } catch (error) {
      if (error?.fields) setErrors(error.fields)
      setFormError(error?.message || 'We could not create your account right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleForgot(event) {
    event.preventDefault()
    if (submitting) return
    const emailError = validateEmail(forgotEmail)
    if (emailError) {
      setErrors({ email: emailError })
      setFormError('')
      setInfo('')
      return
    }
    setSubmitting(true)
    setErrors({})
    setFormError('')
    setInfo('')
    try {
      const data = await authApi.forgotPassword({ email: forgotEmail.trim().toLowerCase() })
      setInfo(data?.message || 'If an account exists for that email, password reset instructions will be sent.')
    } catch (error) {
      if (error?.fields) setErrors(error.fields)
      if (error?.code === 'password_reset_unavailable') {
        setInfo(error.message)
      } else {
        setFormError(error?.message || 'We could not send a reset request right now. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const disabled = submitting

  return (
    <section className="auth-panel" aria-labelledby={headingId}>
      <header className="auth-panel__head">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h2 className="auth-panel__title" id={headingId}>{copy.title}</h2>
        <p className="auth-panel__description">{copy.description}</p>
      </header>

      {notice && (
        <div className="notice notice--accent auth-panel__notice">
          <ShieldCheck size={17} aria-hidden="true" />
          <p>{notice}</p>
        </div>
      )}

      {view !== 'forgot' && (
        <div className="auth-tabs" role="tablist" aria-label="Account access">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'login'}
            className={`auth-tab${view === 'login' ? ' is-active' : ''}`}
            onClick={() => switchView('login')}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'signup'}
            className={`auth-tab${view === 'signup' ? ' is-active' : ''}`}
            onClick={() => switchView('signup')}
          >
            Sign up
          </button>
        </div>
      )}

      {formError && (
        <div className="notice notice--error auth-panel__alert" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <p>{formError}</p>
        </div>
      )}

      {info && (
        <div className="notice notice--warning auth-panel__alert" role="status">
          <Info size={17} aria-hidden="true" />
          <p>{info}</p>
        </div>
      )}

      {view === 'login' && (
        <form className="form-stack auth-form" onSubmit={handleLogin} noValidate>
          <FormField
            id={`${uid}-login-email`}
            label="Email address"
            type="email"
            inputMode="email"
            value={loginValues.email}
            onChange={(value) => updateLogin('email', value)}
            error={errors.email}
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            disabled={disabled}
          />
          <PasswordField
            id={`${uid}-login-password`}
            label="Password"
            toggleLabel="password"
            value={loginValues.password}
            onChange={(value) => updateLogin('password', value)}
            error={errors.password}
            autoComplete="current-password"
            placeholder="Your password"
            disabled={disabled}
          />
          <button type="submit" className="btn btn--primary auth-submit" disabled={disabled}>
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
          <div className="auth-panel__links">
            <button type="button" className="auth-link" onClick={() => switchView('forgot')}>
              <KeyRound size={14} aria-hidden="true" /> Forgot password?
            </button>
            <span className="auth-panel__switch">
              New to FORGE?{' '}
              <button type="button" className="auth-link" onClick={() => switchView('signup')}>Create an account</button>
            </span>
          </div>
        </form>
      )}

      {view === 'signup' && (
        <form className="form-stack auth-form auth-form--signup" onSubmit={handleSignup} noValidate>
          <div className="auth-form__group">
            <p className="form-hint auth-form__section-note">Account details</p>
            <div className="auth-form__fields">
              <FormField
                id={`${uid}-signup-fullName`}
                label="Full name"
                value={signupValues.fullName}
                onChange={(value) => updateSignup('fullName', value)}
                error={errors.fullName}
                autoComplete="name"
                maxLength={120}
                disabled={disabled}
              />
              <FormField
                id={`${uid}-signup-email`}
                label="Email address"
                type="email"
                inputMode="email"
                value={signupValues.email}
                onChange={(value) => updateSignup('email', value)}
                error={errors.email}
                autoComplete="email"
                placeholder="you@example.com"
                maxLength={254}
                disabled={disabled}
              />
            </div>
          </div>
          <div className="auth-form__group">
            <p className="form-hint auth-form__section-note">Delivery details</p>
            <AddressFields
              idPrefix={`${uid}-signup`}
              values={signupValues}
              errors={errors}
              onChange={updateSignup}
              showName={false}
              disabled={disabled}
            />
          </div>
          <div className="auth-form__group">
            <p className="form-hint auth-form__section-note">Password</p>
            <div className="auth-form__fields">
              <PasswordField
                id={`${uid}-signup-password`}
                label="Password"
                toggleLabel="password"
                value={signupValues.password}
                onChange={(value) => updateSignup('password', value)}
                error={errors.password}
                hint="8–128 characters, including at least one letter and one number."
                autoComplete="new-password"
                placeholder="Create a password"
                disabled={disabled}
              />
              <PasswordField
                id={`${uid}-signup-confirmPassword`}
                label="Confirm password"
                toggleLabel="password confirmation"
                value={signupValues.confirmPassword}
                onChange={(value) => updateSignup('confirmPassword', value)}
                error={errors.confirmPassword}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                disabled={disabled}
              />
            </div>
          </div>
          <button type="submit" className="btn btn--primary auth-submit" disabled={disabled}>
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
          <p className="auth-panel__fineprint">
            Your delivery details are stored with your account so checkout can pre-fill them. You can edit them at any time, and change them for a single order without changing your saved address.
          </p>
          <div className="auth-panel__links">
            <span className="auth-panel__switch">
              Already have an account?{' '}
              <button type="button" className="auth-link" onClick={() => switchView('login')}>Log in</button>
            </span>
          </div>
        </form>
      )}

      {view === 'forgot' && (
        <form className="form-stack auth-form" onSubmit={handleForgot} noValidate>
          <FormField
            id={`${uid}-forgot-email`}
            label="Email address"
            type="email"
            inputMode="email"
            value={forgotEmail}
            onChange={(value) => {
              setForgotEmail(value)
              clearFieldError('email')
              setFormError('')
            }}
            error={errors.email}
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            disabled={disabled}
          />
          <button type="submit" className="btn btn--primary auth-submit" disabled={disabled}>
            {submitting ? 'Checking…' : 'Request password reset'}
          </button>
          <div className="auth-panel__links">
            <button type="button" className="auth-link" onClick={() => switchView('login')}>
              Back to log in
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
