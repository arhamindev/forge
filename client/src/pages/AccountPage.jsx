import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  CircleAlert,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Globe2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  Package,
  Pencil,
  Plus,
  Save,
  Shield,
  ShoppingBag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { BUILD_SLOTS } from '@shared/buildEngine.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useBuild } from '../context/BuildContext.jsx'
import { useCatalog } from '../context/CatalogContext.jsx'
import {
  ACCOUNT_COUNTRIES,
  ACCOUNT_CURRENCIES,
  DEMO_ADDRESSES,
  DEMO_BUILDS,
  DEMO_ORDERS,
} from '../data/accountDemoData.js'
import FormField from '../components/FormField.jsx'
import './AccountPage.css'

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'personal', label: 'Personal information', icon: UserRound },
  { id: 'addresses', label: 'Addresses', icon: MapPin },
  { id: 'builds', label: 'My builds', icon: Cpu },
  { id: 'orders', label: 'My orders', icon: Package },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'preferences', label: 'Preferences', icon: Bell },
]

const EMPTY_ADDRESS = {
  fullName: '',
  phone: '',
  country: 'United States',
  city: '',
  postalCode: '',
  street: '',
  isDefault: false,
}

const INITIAL_PREFERENCES = {
  country: 'United States',
  currency: 'USD',
  productUpdates: false,
  buildTips: true,
  orderUpdates: true,
  securityAlerts: true,
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function firstName(value) {
  return String(value || '').trim().split(/\s+/)[0] || 'there'
}

function price(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function dateLabel(value) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`))
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function buildParts(configuration, partsById) {
  return BUILD_SLOTS
    .map((slot) => partsById.get(configuration?.[slot.key]))
    .filter(Boolean)
}

function buildTotal(configuration, partsById) {
  return buildParts(configuration, partsById).reduce((total, part) => total + Number(part.price || 0), 0)
}

function orderTotal(order, partsById) {
  return order.items.reduce((total, item) => total + Number(partsById.get(item.partId)?.price || 0) * item.quantity, 0)
}

function AccountField({ id, label, value, onChange, error, ...props }) {
  return (
    <FormField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      {...props}
    />
  )
}

function PageTitle({ eyebrow, title, description, action }) {
  return (
    <header className="account-page-title">
      <div>
        <p className="account-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="account-page-title__description">{description}</p>}
      </div>
      {action}
    </header>
  )
}

function DemoNotice() {
  return (
    <div className="account-demo-note" role="note">
      <span className="account-demo-note__mark" aria-hidden="true">i</span>
      <p>Preview experience — build, address and order entries are samples. Your profile uses the account shown here; edits are not saved to a backend.</p>
    </div>
  )
}

function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="account-empty">
      <span className="account-empty__icon"><Icon size={20} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  )
}

function ProfileSection({ profile, setProfile, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(profile)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState('')

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setFeedback('')
  }

  function save(event) {
    event.preventDefault()
    const nextErrors = {}
    if (text(draft.fullName).length < 2) nextErrors.fullName = 'Enter your full name.'
    if (!EMAIL_PATTERN.test(text(draft.email))) nextErrors.email = 'Enter a valid email address.'
    if (text(draft.phone) && !/^[+()\d\s.-]{7,24}$/.test(text(draft.phone))) nextErrors.phone = 'Enter a valid phone number.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    const saved = { ...draft, fullName: text(draft.fullName), email: text(draft.email).toLowerCase(), phone: text(draft.phone) }
    setProfile(saved)
    setEditing(false)
    setErrors({})
    setFeedback('Your preview profile has been updated for this visit.')
    onSaved?.(saved)
  }

  return (
    <section className="account-section">
      <PageTitle eyebrow="Your account" title="Personal information" description="Manage the details shown in your FORGE account preview." />
      {feedback && <p className="account-feedback" role="status"><Check size={16} />{feedback}</p>}
      <form className="account-panel-card account-profile-form" onSubmit={save} noValidate>
        <div className="account-panel-card__heading">
          <div>
            <h2>Profile details</h2>
            <p>Your contact information for this demonstration.</p>
          </div>
          {!editing && (
            <button type="button" className="account-text-action" onClick={() => { setDraft(profile); setEditing(true); setFeedback('') }}>
              <Pencil size={15} /> Edit information
            </button>
          )}
        </div>
        <div className="account-form-grid">
          <AccountField id="profile-full-name" label="Full name" autoComplete="name" value={editing ? draft.fullName : profile.fullName} onChange={(value) => update('fullName', value)} error={editing ? errors.fullName : ''} disabled={!editing} />
          <AccountField id="profile-email" label="Email address" type="email" autoComplete="email" value={editing ? draft.email : profile.email} onChange={(value) => update('email', value)} error={editing ? errors.email : ''} disabled={!editing} />
          <AccountField id="profile-phone" label="Phone number" type="tel" autoComplete="tel" value={editing ? draft.phone : profile.phone} onChange={(value) => update('phone', value)} error={editing ? errors.phone : ''} disabled={!editing} />
          <label className="form-field">
            <span className="field-label">Country</span>
            <select className="input" value={editing ? draft.country : profile.country} onChange={(event) => update('country', event.target.value)} disabled={!editing}>
              {profile.country && !ACCOUNT_COUNTRIES.includes(profile.country) && <option value={profile.country}>{profile.country}</option>}
              {ACCOUNT_COUNTRIES.map((country) => <option key={country}>{country}</option>)}
            </select>
          </label>
        </div>
        {editing && (
          <div className="account-form-actions">
            <button type="submit" className="btn btn--primary btn--sm"><Save size={15} /> Save changes</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setDraft(profile); setErrors({}); setEditing(false) }}>Cancel</button>
          </div>
        )}
      </form>
    </section>
  )
}

function AddressForm({ draft, errors, onChange, onSave, onCancel, editing }) {
  const fields = [
    { key: 'fullName', label: 'Full name', autoComplete: 'name' },
    { key: 'phone', label: 'Phone number', autoComplete: 'tel', type: 'tel' },
    { key: 'street', label: 'Street address', autoComplete: 'street-address', wide: true },
    { key: 'city', label: 'City', autoComplete: 'address-level2' },
    { key: 'postalCode', label: 'Postal code', autoComplete: 'postal-code' },
  ]
  return (
    <form className="account-panel-card account-address-form" onSubmit={onSave} noValidate>
      <div className="account-panel-card__heading">
        <div><h2>{editing ? 'Edit address' : 'Add an address'}</h2><p>All fields are kept in this preview only.</p></div>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close address form"><X size={17} /></button>
      </div>
      <div className="account-form-grid">
        {fields.map((field) => (
          <AccountField
            key={field.key}
            id={`address-${field.key}`}
            label={field.label}
            autoComplete={field.autoComplete}
            type={field.type}
            value={draft[field.key]}
            onChange={(value) => onChange(field.key, value)}
            error={errors[field.key]}
            wide={field.wide}
          />
        ))}
        <label className="form-field">
          <span className="field-label">Country</span>
          <select className="input" value={draft.country} onChange={(event) => onChange('country', event.target.value)}>
            {ACCOUNT_COUNTRIES.map((country) => <option key={country}>{country}</option>)}
          </select>
        </label>
      </div>
      <div className="account-form-actions">
        <button type="submit" className="btn btn--primary btn--sm"><Save size={15} /> Save address</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function AddressSection({ addresses, setAddresses }) {
  const [draft, setDraft] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState({})
  const [deleteId, setDeleteId] = useState(null)
  const [feedback, setFeedback] = useState('')

  function openForm(address = null) {
    setEditingId(address?.id ?? null)
    setDraft(address ? { ...address } : { ...EMPTY_ADDRESS })
    setErrors({})
    setFeedback('')
  }

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  function save(event) {
    event.preventDefault()
    const nextErrors = {}
    if (text(draft.fullName).length < 2) nextErrors.fullName = 'Enter a full name.'
    const digits = text(draft.phone).replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) nextErrors.phone = 'Enter a phone number with 7–15 digits.'
    if (text(draft.street).length < 6) nextErrors.street = 'Enter a complete street address.'
    if (text(draft.city).length < 2) nextErrors.city = 'Enter a city.'
    if (!text(draft.postalCode)) nextErrors.postalCode = 'Enter a postal code.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    const saved = { ...draft, fullName: text(draft.fullName), street: text(draft.street), city: text(draft.city), postalCode: text(draft.postalCode) }
    setAddresses((current) => {
      const withDefault = saved.isDefault ? current.map((address) => ({ ...address, isDefault: false })) : current
      if (editingId) return withDefault.map((address) => address.id === editingId ? saved : address)
      const nextAddress = { ...saved, id: `address-${Date.now()}`, isDefault: current.length === 0 || saved.isDefault }
      return [...withDefault, nextAddress]
    })
    setDraft(null)
    setEditingId(null)
    setFeedback(editingId ? 'Address updated in this preview.' : 'Address added to this preview.')
  }

  function setDefault(id) {
    setAddresses((current) => current.map((address) => ({ ...address, isDefault: address.id === id })))
    setFeedback('Default delivery address updated for this visit.')
  }

  function removeAddress() {
    const remaining = addresses.filter((address) => address.id !== deleteId)
    if (!remaining.some((address) => address.isDefault) && remaining[0]) remaining[0] = { ...remaining[0], isDefault: true }
    setAddresses(remaining)
    setDeleteId(null)
    setFeedback('Address removed from this preview.')
  }

  return (
    <section className="account-section">
      <PageTitle
        eyebrow="Delivery"
        title="Addresses"
        description="Keep delivery destinations organized for your next build."
        action={<button type="button" className="btn btn--secondary btn--sm" onClick={() => openForm()}><Plus size={16} /> Add address</button>}
      />
      {feedback && <p className="account-feedback" role="status"><Check size={16} />{feedback}</p>}
      {draft && <AddressForm draft={draft} errors={errors} onChange={update} onSave={save} onCancel={() => setDraft(null)} editing={Boolean(editingId)} />}
      {addresses.length === 0 && !draft ? (
        <EmptyState icon={MapPin} title="No saved addresses">Add a delivery address to keep it ready for checkout.</EmptyState>
      ) : (
        <div className="account-address-list">
          {addresses.map((address) => (
            <article className="account-panel-card account-address-card" key={address.id}>
              <div className="account-address-card__top">
                <div>
                  <h2>{address.fullName}</h2>
                  {address.isDefault && <span className="account-tag account-tag--accent">Default</span>}
                </div>
                <div className="account-inline-actions">
                  <button type="button" className="icon-btn" aria-label={`Edit ${address.fullName} address`} onClick={() => openForm(address)}><Pencil size={16} /></button>
                  <button type="button" className="icon-btn account-icon-danger" aria-label={`Delete ${address.fullName} address`} onClick={() => setDeleteId(address.id)}><Trash2 size={16} /></button>
                </div>
              </div>
              <address>{address.street}<br />{address.city}, {address.postalCode}<br />{address.country}</address>
              <p className="account-address-card__phone">{address.phone}</p>
              {deleteId === address.id ? (
                <div className="account-confirm-row" role="alert">
                  <span>Remove this address?</span>
                  <button type="button" className="account-text-action account-text-action--danger" onClick={removeAddress}>Delete</button>
                  <button type="button" className="account-text-action" onClick={() => setDeleteId(null)}>Keep</button>
                </div>
              ) : !address.isDefault && (
                <button type="button" className="account-text-action account-address-default" onClick={() => setDefault(address.id)}>Set as default</button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function BuildCard({ build, partsById, onView, onEdit, onDelete }) {
  const parts = buildParts(build.configuration, partsById)
  return (
    <article className="account-panel-card account-build-card">
      <div className="account-build-card__head">
        <span className="account-build-icon"><Monitor size={19} /></span>
        <div className="account-build-card__title">
          <p className="account-card-kicker">{build.isCurrent ? 'CURRENT BROWSER BUILD' : 'SAVED CONFIGURATION · DEMO'}</p>
          <h2>{build.name}</h2>
          <p>{parts.length} components · {build.isCurrent ? 'Updated in this browser' : `Updated ${dateLabel(build.updatedAt)}`}</p>
        </div>
        <strong className="account-build-card__price">{price(buildTotal(build.configuration, partsById))}</strong>
      </div>
      <div className="account-build-components">
        {parts.slice(0, 4).map((part) => <span key={part.id}>{part.name}</span>)}
        {parts.length > 4 && <span>+{parts.length - 4} more</span>}
      </div>
      <div className="account-card-actions">
        <button type="button" className="account-text-action" onClick={() => onView(build)}>View build <ChevronRight size={15} /></button>
        <button type="button" className="account-text-action" onClick={() => onEdit(build)}><Pencil size={14} /> Edit build</button>
        <button type="button" className="account-text-action account-text-action--danger" onClick={() => onDelete(build)}><Trash2 size={14} /> {build.isCurrent ? 'Clear build' : 'Delete'}</button>
      </div>
    </article>
  )
}

function BuildSection({ builds, partsById, onView, onEdit, onDelete }) {
  return (
    <section className="account-section">
      <PageTitle eyebrow="Your configurations" title="My builds" description="Example builds use the same component IDs and slot mapping as the PC Builder. Compatibility is not independently verified here." />
      {builds.length ? (
        <div className="account-build-list">
          {builds.map((build) => <BuildCard key={build.id} build={build} partsById={partsById} onView={onView} onEdit={onEdit} onDelete={onDelete} />)}
        </div>
      ) : (
        <EmptyState icon={Cpu} title="No saved builds yet">
          Start a configuration in the builder and it will appear here as your current browser build.
          <Link className="btn btn--secondary btn--sm" to="/builder">Open PC Builder <ArrowRight size={15} /></Link>
        </EmptyState>
      )}
    </section>
  )
}

function OrderStatus({ status }) {
  return <span className={`account-order-status account-order-status--${status.toLowerCase()}`}>{status}</span>
}

function OrderCard({ order, partsById, onView }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0)
  return (
    <article className="account-panel-card account-order-card">
      <div className="account-order-card__main">
        <div className="account-order-card__id">
          <p className="account-card-kicker">ORDER</p>
          <h2>{order.id}</h2>
          <p>{dateLabel(order.date)} <span aria-hidden="true">·</span> {itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
        </div>
        <OrderStatus status={order.status} />
        <strong className="account-order-card__total">{price(orderTotal(order, partsById))}</strong>
        <button type="button" className="account-text-action" onClick={() => onView(order)}>View details <ChevronRight size={15} /></button>
      </div>
    </article>
  )
}

function OrderSection({ orders, partsById, onView }) {
  return (
    <section className="account-section">
      <PageTitle eyebrow="Purchase history" title="My orders" description="A sample history for the account experience preview." />
      {orders.length ? (
        <div className="account-order-list">{orders.map((order) => <OrderCard key={order.id} order={order} partsById={partsById} onView={onView} />)}</div>
      ) : (
        <EmptyState icon={ShoppingBag} title="No orders to show">Orders placed with FORGE will appear here.</EmptyState>
      )}
    </section>
  )
}

function PasswordInput({ id, label, value, onChange, autoComplete, error }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={`form-field${error ? ' has-error' : ''}`}>
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="account-password-wrap">
        <input id={id} className="input" type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} maxLength={128} aria-invalid={error ? 'true' : undefined} />
        <button className="account-password-toggle" type="button" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <p className="form-field__error" role="alert">{error}</p>}
    </div>
  )
}

function SecuritySection({ userEmail }) {
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState('')
  const [resetMode, setResetMode] = useState('closed')
  const [resetEmail, setResetEmail] = useState(userEmail || '')
  const [resetError, setResetError] = useState('')

  function submitPassword(event) {
    event.preventDefault()
    const nextErrors = {}
    if (!passwords.current) nextErrors.current = 'Enter your current password.'
    if (passwords.next.length < 8 || !/[A-Za-z]/.test(passwords.next) || !/\d/.test(passwords.next)) nextErrors.next = 'Use at least 8 characters, including a letter and a number.'
    if (passwords.confirm !== passwords.next) nextErrors.confirm = 'The passwords do not match.'
    setErrors(nextErrors)
    setFeedback('')
    if (Object.keys(nextErrors).length) return
    setPasswords({ current: '', next: '', confirm: '' })
    setFeedback('Password update preview complete. No account password was changed.')
  }

  function submitReset(event) {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(text(resetEmail))) {
      setResetError('Enter a valid email address.')
      return
    }
    setResetError('')
    setResetMode('sent')
  }

  if (resetMode !== 'closed') {
    return (
      <section className="account-section">
        <PageTitle eyebrow="Account security" title={resetMode === 'sent' ? 'Check your inbox' : 'Reset password'} description={resetMode === 'sent' ? 'This is a confirmation screen only; no message was sent.' : 'Enter an email to preview the password reset flow.'} />
        <div className="account-panel-card account-reset-card">
          {resetMode === 'sent' ? (
            <>
              <span className="account-large-icon"><Mail size={21} /></span>
              <h2>Reset request previewed</h2>
              <p>A real reset email is not sent by this demonstration.</p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setResetMode('closed')}>Back to security</button>
            </>
          ) : (
            <form className="account-reset-form" onSubmit={submitReset} noValidate>
              <label className="form-field">
                <span className="field-label">Email address</span>
                <input className="input" type="email" autoComplete="email" value={resetEmail} onChange={(event) => { setResetEmail(event.target.value); setResetError('') }} aria-invalid={resetError ? 'true' : undefined} />
                {resetError && <span className="form-field__error">{resetError}</span>}
              </label>
              <p className="account-subtle-note">Email delivery is not configured in this preview.</p>
              <div className="account-form-actions">
                <button type="submit" className="btn btn--primary btn--sm">Continue</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setResetMode('closed')}>Cancel</button>
              </div>
            </form>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="account-section">
      <PageTitle eyebrow="Account security" title="Security" description="Password controls are interactive previews and do not update a real credential." />
      {feedback && <p className="account-feedback" role="status"><Check size={16} />{feedback}</p>}
      <form className="account-panel-card account-security-form" onSubmit={submitPassword} noValidate>
        <div className="account-panel-card__heading">
          <div><h2>Change password</h2><p>Choose a strong password for your account.</p></div>
          <KeyRound size={20} className="account-panel-heading-icon" />
        </div>
        <div className="account-form-grid account-form-grid--single">
          <PasswordInput id="password-current" label="Current password" autoComplete="current-password" value={passwords.current} onChange={(value) => { setPasswords((current) => ({ ...current, current: value })); setErrors((current) => ({ ...current, current: '' })) }} error={errors.current} />
          <PasswordInput id="password-new" label="New password" autoComplete="new-password" value={passwords.next} onChange={(value) => { setPasswords((current) => ({ ...current, next: value })); setErrors((current) => ({ ...current, next: '' })) }} error={errors.next} />
          <PasswordInput id="password-confirm" label="Confirm new password" autoComplete="new-password" value={passwords.confirm} onChange={(value) => { setPasswords((current) => ({ ...current, confirm: value })); setErrors((current) => ({ ...current, confirm: '' })) }} error={errors.confirm} />
        </div>
        <div className="account-form-actions">
          <button type="submit" className="btn btn--primary btn--sm"><Shield size={15} /> Preview password change</button>
          <button type="button" className="account-text-action" onClick={() => { setResetMode('form'); setResetEmail(userEmail || '') }}>Forgot password?</button>
        </div>
      </form>
      <div className="account-security-footnote"><CircleAlert size={16} /><p>Forgot-password screens are for demonstration only. No reset email is sent and no password is changed.</p></div>
    </section>
  )
}

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <label className="account-toggle-row">
      <span><strong>{title}</strong><small>{description}</small></span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

function PreferencesSection({ preferences, setPreferences }) {
  const [feedback, setFeedback] = useState('')
  function update(field, value) {
    setPreferences((current) => ({ ...current, [field]: value }))
    setFeedback('')
  }
  return (
    <section className="account-section">
      <PageTitle eyebrow="Your setup" title="Preferences" description="Set how prices and account messages appear in this preview." />
      <div className="account-panel-card account-preferences">
        <div className="account-panel-card__heading">
          <div><h2>Region & currency</h2><p>These choices only affect this interface preview.</p></div>
          <Globe2 size={20} className="account-panel-heading-icon" />
        </div>
        <div className="account-form-grid">
          <label className="form-field"><span className="field-label">Country or region</span><select className="input" value={preferences.country} onChange={(event) => update('country', event.target.value)}>{ACCOUNT_COUNTRIES.map((country) => <option key={country}>{country}</option>)}</select></label>
          <label className="form-field"><span className="field-label">Currency</span><select className="input" value={preferences.currency} onChange={(event) => update('currency', event.target.value)}>{ACCOUNT_CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>
        </div>
        <p className="account-subtle-note">Currency selection is a preference preview. Catalog and sample order prices remain in USD and are not converted.</p>
      </div>
      <div className="account-panel-card account-preferences">
        <div className="account-panel-card__heading">
          <div><h2>Communication</h2><p>Choose the sample notifications shown in your account.</p></div>
          <Bell size={20} className="account-panel-heading-icon" />
        </div>
        <div className="account-toggle-list">
          <ToggleRow title="Order updates" description="Status changes for orders placed with FORGE." checked={preferences.orderUpdates} onChange={(value) => update('orderUpdates', value)} />
          <ToggleRow title="Security alerts" description="Sign-in and account security notices." checked={preferences.securityAlerts} onChange={(value) => update('securityAlerts', value)} />
          <ToggleRow title="Build tips" description="Occasional component and configuration guidance." checked={preferences.buildTips} onChange={(value) => update('buildTips', value)} />
          <ToggleRow title="Product updates" description="New catalog additions and feature announcements." checked={preferences.productUpdates} onChange={(value) => update('productUpdates', value)} />
        </div>
        <p className="account-subtle-note">These are local preview controls; no emails or external notifications are sent.</p>
        <div className="account-preferences-foot">
          {feedback ? <span role="status"><Check size={15} /> Preferences updated for this visit.</span> : <span>Changes remain in memory for this visit only.</span>}
        </div>
      </div>
    </section>
  )
}

function OverviewSection({ user, builds, orders, partsById, onNavigate, onViewOrder, onViewBuild }) {
  const recentOrder = orders[0]
  const recentBuild = builds[0]
  return (
    <section className="account-section account-overview">
      <PageTitle eyebrow="Account overview" title={`Good to see you, ${firstName(user?.fullName)}.`} description="Your FORGE account at a glance." />
      <DemoNotice />
      <div className="account-stat-grid">
        <button type="button" className="account-stat" onClick={() => onNavigate('builds')}>
          <span className="account-stat__label"><Cpu size={15} /> Saved builds</span><strong>{builds.length}</strong><span>Open your configurations <ArrowRight size={14} /></span>
        </button>
        <button type="button" className="account-stat" onClick={() => onNavigate('orders')}>
          <span className="account-stat__label"><Package size={15} /> Orders</span><strong>{orders.length}</strong><span>Review order history <ArrowRight size={14} /></span>
        </button>
      </div>
      <div className="account-overview-grid">
        <section className="account-panel-card account-overview-card">
          <div className="account-panel-card__heading">
            <div><p className="account-card-kicker">LATEST ORDER · DEMO</p><h2>{recentOrder?.id ?? 'No recent orders'}</h2></div>
            {recentOrder && <OrderStatus status={recentOrder.status} />}
          </div>
          {recentOrder ? (
            <>
              <p className="account-overview-meta">{dateLabel(recentOrder.date)} <span>·</span> {price(orderTotal(recentOrder, partsById))}</p>
              <button type="button" className="account-text-action" onClick={() => onViewOrder(recentOrder)}>View order details <ChevronRight size={15} /></button>
            </>
          ) : <p className="account-muted">Your recent orders will appear here.</p>}
        </section>
        <section className="account-panel-card account-overview-card">
          <div className="account-panel-card__heading">
            <div><p className="account-card-kicker">RECENT BUILD · DEMO</p><h2>{recentBuild?.name ?? 'No saved builds'}</h2></div>
            {recentBuild && <span className="account-build-icon"><Monitor size={17} /></span>}
          </div>
          {recentBuild ? (
            <>
              <p className="account-overview-meta">{buildParts(recentBuild.configuration, partsById).length} components <span>·</span> {price(buildTotal(recentBuild.configuration, partsById))}</p>
              <button type="button" className="account-text-action" onClick={() => onViewBuild(recentBuild)}>View build <ChevronRight size={15} /></button>
            </>
          ) : <Link className="account-text-action" to="/builder">Start a build <ChevronRight size={15} /></Link>}
        </section>
      </div>
      <section className="account-panel-card account-profile-summary">
        <span className="account-profile-summary__avatar"><UserRound size={21} /></span>
        <div className="account-profile-summary__body">
          <p className="account-card-kicker">PROFILE</p>
          <h2>{user?.fullName || 'FORGE member'}</h2>
          <p>{user?.email || 'Add an email address to your profile.'}</p>
        </div>
        <button type="button" className="account-text-action" onClick={() => onNavigate('personal')}>Personal information <ChevronRight size={15} /></button>
      </section>
      <div className="account-quick-links" aria-label="Account shortcuts">
        <button type="button" onClick={() => onNavigate('addresses')}><MapPin size={16} /> Delivery addresses <ArrowRight size={14} /></button>
        <button type="button" onClick={() => onNavigate('security')}><Shield size={16} /> Security settings <ArrowRight size={14} /></button>
        <button type="button" onClick={() => onNavigate('preferences')}><Bell size={16} /> Preferences <ArrowRight size={14} /></button>
      </div>
    </section>
  )
}

function DetailDialog({ type, item, partsById, addresses, onClose }) {
  if (!item) return null
  const isOrder = type === 'order'
  const itemParts = isOrder
    ? item.items.map((entry) => ({ part: partsById.get(entry.partId), quantity: entry.quantity })).filter((entry) => entry.part)
    : BUILD_SLOTS.map((slot) => ({ part: partsById.get(item.configuration?.[slot.key]), quantity: 1 })).filter((entry) => entry.part)
  const address = isOrder ? addresses.find((entry) => entry.id === item.addressId) ?? addresses[0] : null
  const total = isOrder ? orderTotal(item, partsById) : buildTotal(item.configuration, partsById)

  return (
    <div className="account-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="account-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="account-detail-title">
        <header className="account-detail-dialog__head">
          <div><p className="account-card-kicker">{isOrder ? 'ORDER DETAILS · DEMO' : 'BUILD DETAILS · DEMO'}</p><h2 id="account-detail-title">{isOrder ? item.id : item.name}</h2></div>
          <button className="icon-btn" type="button" aria-label="Close details" onClick={onClose}><X size={18} /></button>
        </header>
        {isOrder && <div className="account-detail-order-meta"><span>Placed {dateLabel(item.date)}</span><OrderStatus status={item.status} /></div>}
        <div className="account-detail-lines">
          {itemParts.map(({ part, quantity }) => (
            <div className="account-detail-line" key={part.id}>
              <span><strong>{part.name}</strong><small>{part.category} {quantity > 1 ? `· Qty ${quantity}` : ''}</small></span>
              <strong>{price(Number(part.price || 0) * quantity)}</strong>
            </div>
          ))}
        </div>
        {isOrder && address && (
          <div className="account-detail-address">
            <p className="account-card-kicker">DELIVERY ADDRESS · DEMO</p>
            <strong>{address.fullName}</strong>
            <span>{address.street}</span>
            <span>{address.city}, {address.postalCode}, {address.country}</span>
            {item.tracking && <span className="account-detail-tracking">Tracking preview: {item.tracking}</span>}
          </div>
        )}
        <div className="account-detail-total"><span>{isOrder ? 'Order total' : 'Estimated build total'}</span><strong>{price(total)}</strong></div>
        <p className="account-detail-note">Demonstration content only. No transaction or compatibility verification is represented here.</p>
      </section>
    </div>
  )
}

export default function AccountPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, logout, applyUser } = useAuth()
  const { products } = useCatalog()
  const { selected, selectedParts, loadBuild, clearBuild } = useBuild()
  const [profile, setProfile] = useState(() => ({
    fullName: user?.fullName || 'Alex Morgan',
    email: user?.email || 'demo@forge.local',
    phone: user?.phone || '+1 415 555 0136',
    country: user?.country || 'United States',
  }))
  const [addresses, setAddresses] = useState(DEMO_ADDRESSES)
  const [demoBuilds, setDemoBuilds] = useState(DEMO_BUILDS)
  const [orders] = useState(DEMO_ORDERS)
  const [preferences, setPreferences] = useState(INITIAL_PREFERENCES)
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [deleteBuild, setDeleteBuild] = useState(null)
  const [message, setMessage] = useState(location.state?.logoutError || '')
  const partsById = useMemo(() => new Map(products.map((part) => [part.id, part])), [products])
  const sectionParam = searchParams.get('section')
  const activeSection = SECTIONS.some((section) => section.id === sectionParam) ? sectionParam : 'overview'
  const currentBuild = selectedParts.length
    ? [{
      id: 'current-browser-build',
      name: 'Current browser build',
      configuration: Object.fromEntries(BUILD_SLOTS.map((slot) => [slot.key, selected[slot.key]?.id]).filter(([, id]) => id)),
      updatedAt: null,
      isCurrent: true,
    }]
    : []
  const builds = [...currentBuild, ...demoBuilds]

  useEffect(() => {
    if (!sectionParam || activeSection !== sectionParam) {
      setSearchParams(sectionParam ? { section: 'overview' } : {}, { replace: true })
    }
  }, [sectionParam, activeSection, setSearchParams])

  function goToSection(section) {
    setMessage('')
    setSearchParams(section === 'overview' ? {} : { section })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function viewBuild(build) {
    setSelectedDetail({ type: 'build', item: build })
  }

  function editBuild(build) {
    loadBuild(build.configuration)
    navigate('/builder')
  }

  function removeBuild() {
    if (deleteBuild?.isCurrent) clearBuild()
    else setDemoBuilds((current) => current.filter((build) => build.id !== deleteBuild?.id))
    setMessage('Build removed from this preview.')
    setDeleteBuild(null)
  }

  async function signOut() {
    if (import.meta.env.DEV) {
      navigate('/logout', { replace: true })
      return
    }
    try {
      await logout()
      navigate('/', { replace: true })
    } catch (error) {
      navigate('/account', {
        replace: true,
        state: { logoutError: error?.message || 'Sign out could not be completed. Please try again.' },
      })
    }
  }

  function saveProfile(nextProfile) {
    applyUser?.({ ...user, fullName: nextProfile.fullName, email: nextProfile.email, phone: nextProfile.phone, country: nextProfile.country })
  }

  const sectionContent = {
    overview: <OverviewSection user={profile} builds={builds} orders={orders} partsById={partsById} onNavigate={goToSection} onViewOrder={(item) => setSelectedDetail({ type: 'order', item })} onViewBuild={viewBuild} />,
    personal: <ProfileSection profile={profile} setProfile={setProfile} onSaved={saveProfile} />,
    addresses: <AddressSection addresses={addresses} setAddresses={setAddresses} />,
    builds: <BuildSection builds={builds} partsById={partsById} onView={viewBuild} onEdit={editBuild} onDelete={setDeleteBuild} />,
    orders: <OrderSection orders={orders} partsById={partsById} onView={(item) => setSelectedDetail({ type: 'order', item })} />,
    security: <SecuritySection userEmail={profile.email} />,
    preferences: <PreferencesSection preferences={preferences} setPreferences={setPreferences} />,
  }

  return (
    <div className="account-shell">
      <aside className="account-sidebar">
        <div className="account-sidebar__top">
          <Link className="account-wordmark" to="/" aria-label="FORGE home">FORGE<span>.</span></Link>
          <Link className="account-back-link" to="/"><ArrowLeft size={15} /> Back to FORGE</Link>
        </div>
        <div className="account-sidebar__label">ACCOUNT</div>
        <nav className="account-nav" aria-label="Account sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`account-nav__item${activeSection === id ? ' is-active' : ''}`} onClick={() => goToSection(id)} aria-current={activeSection === id ? 'page' : undefined}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>{activeSection === id && <span className="account-nav__indicator" />}
            </button>
          ))}
        </nav>
        <div className="account-sidebar__bottom">
          <div className="account-sidebar__user">
            <span className="account-sidebar__avatar">{firstName(profile.fullName).slice(0, 1).toUpperCase()}</span>
            <span><strong>{profile.fullName}</strong><small>{profile.email}</small></span>
          </div>
          <button type="button" className="account-signout" onClick={signOut}><LogOut size={16} /> Sign out</button>
          <span className="account-sidebar__version">FORGE ACCOUNT PREVIEW</span>
        </div>
      </aside>

      <main className="account-main">
        <header className="account-mobile-head">
          <Link className="account-wordmark" to="/" aria-label="FORGE home">FORGE<span>.</span></Link>
          <Link className="account-mobile-back" to="/"><ArrowLeft size={15} /> Back to FORGE</Link>
        </header>
        <div className="account-mobile-nav-wrap">
          <nav className="account-mobile-nav" aria-label="Account sections">
            {SECTIONS.map(({ id, label }) => (
              <button key={id} type="button" className={activeSection === id ? 'is-active' : ''} onClick={() => goToSection(id)} aria-current={activeSection === id ? 'page' : undefined}>{label}</button>
            ))}
            <button type="button" className="account-mobile-signout" onClick={signOut}><LogOut size={14} /> Sign out</button>
          </nav>
        </div>
        <div className="account-content">
          {message && <p className="account-feedback account-feedback--global" role="status"><Check size={16} />{message}</p>}
          {sectionContent[activeSection]}
        </div>
      </main>

      {selectedDetail && (
        <DetailDialog
          type={selectedDetail.type}
          item={selectedDetail.item}
          partsById={partsById}
          addresses={addresses}
          onClose={() => setSelectedDetail(null)}
        />
      )}
      {deleteBuild && (
        <div className="account-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteBuild(null) }}>
          <section className="account-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-build-title">
            <span className="account-large-icon"><FileText size={20} /></span>
            <h2 id="delete-build-title">{deleteBuild.isCurrent ? 'Clear current build?' : 'Delete this example build?'}</h2>
            <p>{deleteBuild.isCurrent ? 'This removes the parts from your local builder configuration.' : 'This only removes the example from this page preview.'}</p>
            <div className="account-form-actions">
              <button type="button" className="btn btn--danger btn--sm" onClick={removeBuild}><Trash2 size={14} /> {deleteBuild.isCurrent ? 'Clear build' : 'Delete build'}</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDeleteBuild(null)}>Cancel</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
