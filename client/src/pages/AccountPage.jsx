import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  CircleAlert,
  Cpu,
  Globe2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Save,
  Shield,
  ShoppingBag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useBuild } from '../context/BuildContext.jsx'
import { authApi } from '../services/auth.js'
import { validateDeliveryFields, validateEmail } from '../lib/validate.js'
import {
  ACCOUNT_COUNTRIES,
  ACCOUNT_CURRENCIES,
} from '../data/accountDemoData.js'
import FormField from '../components/FormField.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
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

const INITIAL_PREFERENCES = {
  country: 'United States',
  currency: 'USD',
  productUpdates: false,
  buildTips: true,
  orderUpdates: true,
  securityAlerts: true,
}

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
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function orderTotal(order) {
  return Number(order.subtotal) || 0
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

function ProfileSection({ user, updateProfile }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(user)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setFeedback('')
    setFormError('')
  }

  async function save(event) {
    event.preventDefault()
    if (saving) return
    const nextErrors = validateDeliveryFields(draft)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setSaving(true)
    setErrors({})
    setFormError('')
    setFeedback('')
    const payload = {
      fullName: text(draft.fullName),
      phone: text(draft.phone),
      country: text(draft.country),
      city: text(draft.city),
      areaCode: text(draft.areaCode),
      address: text(draft.address),
    }
    try {
      await updateProfile(payload)
      setEditing(false)
      setFeedback('Your profile was updated.')
    } catch (error) {
      if (error?.fields) setErrors(error.fields)
      setFormError(error?.message || 'We could not save your profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="account-section">
      <PageTitle eyebrow="Your account" title="Personal information" description="Manage the profile and delivery details saved to your FORGE account." />
      {feedback && <p className="account-feedback" role="status"><Check size={16} />{feedback}</p>}
      {formError && <p className="account-feedback account-feedback--error" role="alert"><CircleAlert size={16} />{formError}</p>}
      <form className="account-panel-card account-profile-form" onSubmit={save} noValidate>
        <div className="account-panel-card__heading">
          <div>
            <h2>Profile details</h2>
            <p>Changes are saved to your account through FORGE.</p>
          </div>
          {!editing && (
            <button type="button" className="account-text-action" onClick={() => { setDraft(user); setEditing(true); setFeedback(''); setFormError('') }}>
              <Pencil size={15} /> Edit information
            </button>
          )}
        </div>
        <div className="account-form-grid">
          <AccountField id="profile-full-name" label="Full name" autoComplete="name" value={editing ? draft.fullName ?? '' : user.fullName ?? ''} onChange={(value) => update('fullName', value)} error={editing ? errors.fullName : ''} disabled={!editing || saving} />
          <AccountField id="profile-email" label="Email address" type="email" autoComplete="email" value={user.email ?? ''} disabled readOnly />
          <AccountField id="profile-phone" label="Phone number" type="tel" autoComplete="tel" value={editing ? draft.phone ?? '' : user.phone ?? ''} onChange={(value) => update('phone', value)} error={editing ? errors.phone : ''} disabled={!editing || saving} />
          <label className="form-field">
            <span className="field-label">Country</span>
            <select className="input" value={editing ? draft.country ?? '' : user.country ?? ''} onChange={(event) => update('country', event.target.value)} disabled={!editing || saving}>
              {user.country && !ACCOUNT_COUNTRIES.includes(user.country) && <option value={user.country}>{user.country}</option>}
              {ACCOUNT_COUNTRIES.map((country) => <option key={country}>{country}</option>)}
            </select>
            {editing && errors.country && <span className="form-field__error" role="alert">{errors.country}</span>}
          </label>
          <AccountField id="profile-city" label="City" autoComplete="address-level2" value={editing ? draft.city ?? '' : user.city ?? ''} onChange={(value) => update('city', value)} error={editing ? errors.city : ''} disabled={!editing || saving} />
          <AccountField id="profile-area-code" label="City / area code" autoComplete="postal-code" value={editing ? draft.areaCode ?? '' : user.areaCode ?? ''} onChange={(value) => update('areaCode', value)} error={editing ? errors.areaCode : ''} disabled={!editing || saving} />
          <AccountField id="profile-address" label="Complete delivery address" value={editing ? draft.address ?? '' : user.address ?? ''} onChange={(value) => update('address', value)} error={editing ? errors.address : ''} disabled={!editing || saving} multiline wide />
        </div>
        {editing && (
          <div className="account-form-actions">
            <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>{saving ? 'Saving…' : <><Save size={15} /> Save changes</>}</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setDraft(user); setErrors({}); setFormError(''); setEditing(false) }} disabled={saving}>Cancel</button>
          </div>
        )}
      </form>
    </section>
  )
}

function AddressSection({ user, onEditProfile }) {
  const hasSavedAddress = Boolean(text(user.address))

  return (
    <section className="account-section">
      <PageTitle eyebrow="Delivery" title="Addresses" description="The account service currently stores delivery details as part of your profile, not as a separate address book." />
      {hasSavedAddress ? (
        <article className="account-panel-card account-address-card">
          <div className="account-address-card__top">
            <div><h2>{user.fullName}</h2><span className="account-tag">Saved profile address</span></div>
          </div>
          <address>
            {user.address}<br />
            {[user.city, user.areaCode].filter(Boolean).join(', ')}<br />
            {user.country}
          </address>
          {user.phone && <p className="account-address-card__phone">{user.phone}</p>}
          <button type="button" className="account-text-action" onClick={onEditProfile}>Edit delivery details <ChevronRight size={15} /></button>
        </article>
      ) : (
        <EmptyState
          icon={MapPin}
          title="No saved address"
          action={<button type="button" className="btn btn--secondary btn--sm" onClick={onEditProfile}>Add delivery details <ArrowRight size={15} /></button>}
        >
          No delivery address has been saved to your account. Add one in Personal Information to pre-fill checkout.
        </EmptyState>
      )}
    </section>
  )
}

function SavedBuildCard({ build, onLoad, onRename, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(build.name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const componentCount = Object.keys(build.selectedParts || {}).length

  async function saveName(event) {
    event.preventDefault()
    if (saving) return
    const name = draftName.trim()
    if (!name || [...name].length > 60) {
      setError('Enter a build name between 1 and 60 characters.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await onRename(build, name)
      setDraftName(saved.name)
      setEditing(false)
    } catch (renameError) {
      setError(renameError?.message || 'We could not rename this build.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="account-panel-card account-saved-build">
      <div className="account-build-card__head">
        <span className="account-build-icon"><Cpu size={18} aria-hidden="true" /></span>
        <div className="account-build-card__title">
          <p className="account-card-kicker">SAVED CONFIGURATION</p>
          {editing ? (
            <form className="account-saved-build__rename" onSubmit={saveName}>
              <label className="sr-only" htmlFor={`saved-build-name-${build.id}`}>Build name</label>
              <input
                id={`saved-build-name-${build.id}`}
                className="input"
                value={draftName}
                onChange={(event) => { setDraftName(event.target.value); setError('') }}
                maxLength={60}
                autoFocus
                disabled={saving}
              />
              <button type="submit" className="account-text-action" disabled={saving}>{saving ? 'Saving…' : <><Save size={14} /> Save name</>}</button>
              <button type="button" className="account-text-action" onClick={() => { setDraftName(build.name); setError(''); setEditing(false) }} disabled={saving}>Cancel</button>
            </form>
          ) : (
            <h2>{build.name}</h2>
          )}
          <p>{componentCount} {componentCount === 1 ? 'component' : 'components'} <span aria-hidden="true">·</span> Updated {dateLabel(build.updatedAt)}</p>
        </div>
      </div>
      {error && <p className="account-feedback account-feedback--error" role="alert"><CircleAlert size={15} />{error}</p>}
      {!editing && (
        <div className="account-card-actions account-inline-actions">
          <button type="button" className="account-text-action" onClick={() => onLoad(build)}>Load in Builder <ArrowRight size={14} /></button>
          <button type="button" className="account-text-action" onClick={() => { setDraftName(build.name); setEditing(true); setError('') }}><Pencil size={14} /> Rename</button>
          <button type="button" className="account-text-action account-text-action--danger" onClick={() => onDelete(build)}><Trash2 size={14} /> Delete</button>
        </div>
      )}
    </article>
  )
}

function BuildSection({ builds, loading, error, actionError, onRetry, onLoad, onRename, onDelete }) {
  return (
    <section className="account-section">
      <PageTitle eyebrow="Your configurations" title="My builds" description="Saved PC configurations linked to your FORGE account." />
      {actionError && <p className="account-feedback account-feedback--error" role="alert"><CircleAlert size={16} />{actionError}</p>}
      {loading ? (
        <p className="account-muted" role="status">Loading your saved builds…</p>
      ) : error ? (
        <div className="account-panel-card" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>Try again</button>
        </div>
      ) : builds.length ? (
        <div className="account-build-list">
          {builds.map((build) => (
            <SavedBuildCard key={build.id} build={build} onLoad={onLoad} onRename={onRename} onDelete={onDelete} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Cpu}
          title="No saved builds"
          action={<Link className="btn btn--secondary btn--sm" to="/builder">Open PC Builder <ArrowRight size={15} /></Link>}
        >
          Save a configuration from the PC Builder to keep it with your FORGE account.
        </EmptyState>
      )}
    </section>
  )
}

function OrderStatus({ status }) {
  const label = status === 'recorded' ? 'Recorded' : status
  return <span className={`account-order-status account-order-status--${String(status).toLowerCase()}`}>{label}</span>
}

function OrderCard({ order, onView }) {
  const itemCount = order.itemCount ?? order.items.reduce((sum, item) => sum + Number(item.qty || 1), 0)
  return (
    <article className="account-panel-card account-order-card">
      <div className="account-order-card__main">
        <div className="account-order-card__id">
          <p className="account-card-kicker">ORDER</p>
          <h2>{order.ref || order.id}</h2>
          <p>{dateLabel(order.createdAt)} <span aria-hidden="true">·</span> {itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
        </div>
        <OrderStatus status={order.status} />
        <strong className="account-order-card__total">{price(orderTotal(order))}</strong>
        <button type="button" className="account-text-action" onClick={() => onView(order)}>View details <ChevronRight size={15} /></button>
      </div>
    </article>
  )
}

function OrderSection({ orders, loading, error, onRetry, onView }) {
  return (
    <section className="account-section">
      <PageTitle eyebrow="Purchase history" title="My orders" description="Orders loaded from the existing FORGE account order service." />
      {loading ? (
        <p className="account-muted" role="status">Loading your orders…</p>
      ) : error ? (
        <div className="account-panel-card" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>Try again</button>
        </div>
      ) : orders.length ? (
        <div className="account-order-list">{orders.map((order) => <OrderCard key={order.id} order={order} onView={onView} />)}</div>
      ) : (
        <EmptyState icon={ShoppingBag} title="No orders yet">Orders placed through FORGE will appear here.</EmptyState>
      )}
    </section>
  )
}

function SecuritySection({ userEmail }) {
  const [email, setEmail] = useState(userEmail || '')
  const [emailError, setEmailError] = useState('')
  const [formError, setFormError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submitReset(event) {
    event.preventDefault()
    if (submitting) return
    const validationError = validateEmail(email)
    if (validationError) {
      setEmailError(validationError)
      return
    }
    setEmailError('')
    setFormError('')
    setFeedback('')
    setSubmitting(true)
    try {
      const data = await authApi.forgotPassword({ email: text(email).toLowerCase() })
      setFeedback(data?.message || 'The password reset request was accepted by the account service.')
    } catch (error) {
      setFormError(error?.message || 'The account service could not process the reset request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="account-section">
      <PageTitle eyebrow="Account security" title="Security" description="Password changes are not currently exposed by the FORGE account API." />
      {feedback && <p className="account-feedback" role="status"><Check size={16} />{feedback}</p>}
      {formError && <p className="account-feedback account-feedback--error" role="alert"><CircleAlert size={16} />{formError}</p>}
      <form className="account-panel-card account-security-form" onSubmit={submitReset} noValidate>
        <div className="account-panel-card__heading">
          <div><h2>Request a password reset</h2><p>The account service handles reset availability and feedback.</p></div>
          <Shield size={20} className="account-panel-heading-icon" />
        </div>
        <AccountField
          id="account-reset-email"
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(value) => { setEmail(value); setEmailError(''); setFormError(''); setFeedback('') }}
          error={emailError}
          disabled={submitting}
        />
        <div className="account-form-actions">
          <button type="submit" className="btn btn--primary btn--sm" disabled={submitting}>{submitting ? 'Sending…' : 'Request reset'}</button>
        </div>
      </form>
      <div className="account-security-footnote"><CircleAlert size={16} /><p>The current server may report that password reset is unavailable. The account page does not claim that a password or email was changed.</p></div>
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

function OverviewSection({
  user,
  orders,
  ordersLoading,
  ordersError,
  builds,
  buildsLoading,
  buildsError,
  onNavigate,
  onViewOrder,
  onRetryOrders,
  onRetryBuilds,
}) {
  const recentOrder = orders[0]
  const recentBuild = builds[0]
  return (
    <section className="account-section account-overview">
      <PageTitle eyebrow="Account overview" title={`Good to see you, ${firstName(user?.fullName)}.`} description="Your FORGE account at a glance." />
      <div className="account-stat-grid">
        <button type="button" className="account-stat" onClick={() => onNavigate('builds')}>
          <span className="account-stat__label"><Cpu size={15} /> Saved builds</span><strong>{buildsLoading || buildsError ? '—' : builds.length}</strong><span>Open your configurations <ArrowRight size={14} /></span>
        </button>
        <button type="button" className="account-stat" onClick={() => onNavigate('orders')}>
          <span className="account-stat__label"><Package size={15} /> Orders</span><strong>{ordersLoading ? '—' : orders.length}</strong><span>Review order history <ArrowRight size={14} /></span>
        </button>
      </div>
      <div className="account-overview-grid">
        <section className="account-panel-card account-overview-card">
          <div className="account-panel-card__heading">
            <div><p className="account-card-kicker">LATEST ORDER</p><h2>{recentOrder?.ref || recentOrder?.id || (ordersLoading ? 'Loading orders…' : 'No recent orders')}</h2></div>
            {recentOrder && <OrderStatus status={recentOrder.status} />}
          </div>
          {recentOrder ? (
            <>
              <p className="account-overview-meta">{dateLabel(recentOrder.createdAt)} <span>·</span> {price(orderTotal(recentOrder))}</p>
              <button type="button" className="account-text-action" onClick={() => onViewOrder(recentOrder)}>View order details <ChevronRight size={15} /></button>
            </>
          ) : (
            <p className="account-muted">
              {ordersLoading ? 'Your account orders are being loaded.' : ordersError || 'Your recent orders will appear here.'}
              {ordersError && <> <button type="button" className="account-text-action" onClick={onRetryOrders}>Try again</button></>}
            </p>
          )}
        </section>
        <section className="account-panel-card account-overview-card">
          <div className="account-panel-card__heading">
            <div><p className="account-card-kicker">SAVED BUILDS</p><h2>{buildsLoading ? 'Loading saved builds…' : recentBuild?.name || 'No saved builds'}</h2></div>
          </div>
          <p className="account-muted">
            {buildsLoading
              ? 'Your account configurations are being loaded.'
              : buildsError
                ? <>{buildsError} <button type="button" className="account-text-action" onClick={onRetryBuilds}>Try again</button></>
                : recentBuild
                  ? `${builds.length} saved ${builds.length === 1 ? 'configuration' : 'configurations'} · Updated ${dateLabel(recentBuild.updatedAt)}`
                  : 'Saved configurations from the PC Builder will appear here.'}
          </p>
          <Link className="account-text-action" to="/builder">Open PC Builder <ChevronRight size={15} /></Link>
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

function DetailDialog({ item, onClose }) {
  if (!item) return null
  const delivery = item.delivery ?? {}

  return (
    <div className="account-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="account-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="account-detail-title">
        <header className="account-detail-dialog__head">
          <div><p className="account-card-kicker">ORDER DETAILS</p><h2 id="account-detail-title">{item.ref || item.id}</h2></div>
          <button className="icon-btn" type="button" aria-label="Close details" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="account-detail-order-meta"><span>Placed {dateLabel(item.createdAt)}</span><OrderStatus status={item.status} /></div>
        <div className="account-detail-lines">
          {(item.items ?? []).map((line, index) => (
            <div className="account-detail-line" key={`${line.partId || line.name || 'item'}-${index}`}>
              <span>
                <strong>{line.name || 'FORGE order item'}</strong>
                <small>{line.kind === 'build' ? 'Complete PC build' : line.category || 'Component'} · Qty {line.qty ?? 1}</small>
                {line.kind === 'build' && line.parts?.length > 0 && (
                  <small>{line.parts.map((part) => part.name).join(', ')}</small>
                )}
              </span>
              <strong>{price(line.total)}</strong>
            </div>
          ))}
        </div>
        {delivery.recipientName && (
          <div className="account-detail-address">
            <p className="account-card-kicker">DELIVERY ADDRESS</p>
            <strong>{delivery.recipientName}</strong>
            <span>{delivery.address}</span>
            <span>{[delivery.city, delivery.areaCode, delivery.country].filter(Boolean).join(', ')}</span>
            {delivery.phone && <span>{delivery.phone}</span>}
          </div>
        )}
        <div className="account-detail-total"><span>Order total</span><strong>{price(orderTotal(item))}</strong></div>
        <p className="account-detail-note">Order details are returned by the FORGE account order service.</p>
      </section>
    </div>
  )
}

export default function AccountPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, logout, updateProfile } = useAuth()
  const { loadSavedBuild, updateSavedBuildAssociation, clearSavedBuildAssociation } = useBuild()
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState('')
  const [orderRequestKey, setOrderRequestKey] = useState(0)
  const [savedBuilds, setSavedBuilds] = useState([])
  const [savedBuildsLoading, setSavedBuildsLoading] = useState(true)
  const [savedBuildsError, setSavedBuildsError] = useState('')
  const [savedBuildsRequestKey, setSavedBuildsRequestKey] = useState(0)
  const [buildToDelete, setBuildToDelete] = useState(null)
  const [deletingBuild, setDeletingBuild] = useState(false)
  const [buildActionError, setBuildActionError] = useState('')
  const [preferences, setPreferences] = useState(() => ({
    ...INITIAL_PREFERENCES,
    country: user?.country || INITIAL_PREFERENCES.country,
  }))
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [message, setMessage] = useState(location.state?.logoutError || '')
  const [signingOut, setSigningOut] = useState(false)
  const sectionParam = searchParams.get('section')
  const activeSection = SECTIONS.some((section) => section.id === sectionParam) ? sectionParam : 'overview'

  useEffect(() => {
    if (!sectionParam || activeSection !== sectionParam) {
      setSearchParams(sectionParam ? { section: 'overview' } : {}, { replace: true })
    }
  }, [sectionParam, activeSection, setSearchParams])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    authApi.listOrders(controller.signal)
      .then((data) => {
        if (!Array.isArray(data?.orders)) throw new Error('The account service returned an invalid order list.')
        if (active) setOrders(data.orders)
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') return
        setOrdersError(error?.message || 'We could not load your orders.')
      })
      .finally(() => {
        if (active) setOrdersLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [user.id, orderRequestKey])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    authApi.listSavedBuilds(controller.signal)
      .then((data) => {
        if (!Array.isArray(data?.builds)) throw new Error('The account service returned an invalid saved-build list.')
        if (active) setSavedBuilds(data.builds)
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') return
        setSavedBuildsError(error?.message || 'We could not load your saved builds.')
      })
      .finally(() => {
        if (active) setSavedBuildsLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [user.id, savedBuildsRequestKey])

  function retryOrders() {
    setOrdersError('')
    setOrdersLoading(true)
    setOrderRequestKey((value) => value + 1)
  }

  function retrySavedBuilds() {
    setSavedBuildsError('')
    setSavedBuildsLoading(true)
    setSavedBuildsRequestKey((value) => value + 1)
  }

  function loadAccountBuild(build) {
    loadSavedBuild(build.selectedParts, build)
    navigate('/builder')
  }

  async function renameAccountBuild(build, name) {
    const data = await authApi.updateSavedBuild(build.id, { name })
    setSavedBuilds((current) => current
      .map((item) => item.id === build.id ? data.build : item)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)))
    updateSavedBuildAssociation(data.build)
    setBuildActionError('')
    return data.build
  }

  async function deleteAccountBuild() {
    if (!buildToDelete || deletingBuild) return
    const build = buildToDelete
    setDeletingBuild(true)
    setBuildActionError('')
    try {
      await authApi.deleteSavedBuild(build.id)
      setSavedBuilds((current) => current.filter((item) => item.id !== build.id))
      clearSavedBuildAssociation(build.id)
      setBuildToDelete(null)
    } catch (error) {
      setBuildActionError(error?.message || 'We could not delete this saved build.')
      setBuildToDelete(null)
    } finally {
      setDeletingBuild(false)
    }
  }

  function goToSection(section) {
    setMessage('')
    setSearchParams(section === 'overview' ? {} : { section })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    setMessage('')
    try {
      await logout()
      navigate('/', { replace: true })
    } catch (error) {
      setMessage(error?.message || 'Sign out could not be completed. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  const sectionContent = {
    overview: (
      <OverviewSection
        user={user}
        orders={orders}
        ordersLoading={ordersLoading}
        ordersError={ordersError}
        builds={savedBuilds}
        buildsLoading={savedBuildsLoading}
        buildsError={savedBuildsError}
        onNavigate={goToSection}
        onRetryOrders={retryOrders}
        onRetryBuilds={retrySavedBuilds}
        onViewOrder={(item) => setSelectedDetail(item)}
      />
    ),
    personal: <ProfileSection user={user} updateProfile={updateProfile} />,
    addresses: <AddressSection user={user} onEditProfile={() => goToSection('personal')} />,
    builds: (
      <BuildSection
        builds={savedBuilds}
        loading={savedBuildsLoading}
        error={savedBuildsError}
        actionError={buildActionError}
        onRetry={retrySavedBuilds}
        onLoad={loadAccountBuild}
        onRename={renameAccountBuild}
        onDelete={setBuildToDelete}
      />
    ),
    orders: <OrderSection orders={orders} loading={ordersLoading} error={ordersError} onRetry={retryOrders} onView={(item) => setSelectedDetail(item)} />,
    security: <SecuritySection userEmail={user.email} />,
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
            <span className="account-sidebar__avatar">{firstName(user.fullName).slice(0, 1).toUpperCase()}</span>
            <span><strong>{user.fullName}</strong><small>{user.email}</small></span>
          </div>
          <button type="button" className="account-signout" onClick={signOut} disabled={signingOut} aria-busy={signingOut}>
            {signingOut ? <span className="account-signout__spinner" aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />}
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          <span className="account-sidebar__version">FORGE ACCOUNT</span>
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
            <button type="button" className="account-mobile-signout" onClick={signOut} disabled={signingOut} aria-busy={signingOut}>
              {signingOut ? <span className="account-signout__spinner" aria-hidden="true" /> : <LogOut size={14} aria-hidden="true" />}
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </nav>
        </div>
        <div className="account-content">
          {message && <p className="account-feedback account-feedback--global" role="status"><Check size={16} />{message}</p>}
          {sectionContent[activeSection]}
        </div>
      </main>

      {selectedDetail && (
        <DetailDialog
          item={selectedDetail}
          onClose={() => setSelectedDetail(null)}
        />
      )}
      <ConfirmDialog
        open={Boolean(buildToDelete)}
        title="Delete saved build?"
        description={buildToDelete ? `"${buildToDelete.name}" will be removed from your FORGE account.` : ''}
        confirmLabel={deletingBuild ? 'Deleting…' : 'Delete build'}
        cancelLabel="Keep build"
        tone="danger"
        confirmDisabled={deletingBuild}
        onConfirm={deleteAccountBuild}
        onCancel={() => { if (!deletingBuild) setBuildToDelete(null) }}
      />
    </div>
  )
}
