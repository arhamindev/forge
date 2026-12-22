import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ChevronDown,
  CircleAlert,
  CreditCard,
  Info,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
  Truck,
} from 'lucide-react'
import { SLOT_BY_KEY, formatUSD, getSlotForPart, parsePrice } from '@shared/buildEngine.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { usePageContext } from '../context/AgentContext.jsx'
import { authApi } from '../services/auth.js'
import { validateDeliveryFields } from '../lib/validate.js'
import AddressFields from '../components/AddressFields.jsx'
import AuthPanel from '../components/AuthPanel.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PartVisual from '../components/PartVisual.jsx'
import './CheckoutPage.css'

const DELIVERY_KEYS = ['fullName', 'phone', 'country', 'city', 'areaCode', 'address']

function userToDelivery(user) {
  const source = user ?? {}
  return {
    fullName: source.fullName ?? '',
    phone: source.phone ?? '',
    country: source.country ?? '',
    city: source.city ?? '',
    areaCode: source.areaCode ?? '',
    address: source.address ?? '',
  }
}

function trimmedDelivery(values) {
  return Object.fromEntries(DELIVERY_KEYS.map((key) => [key, (values[key] ?? '').trim()]))
}

function formatOrderDate(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
}

function OrderSummary({ lines, itemCount, subtotal }) {
  const [isOpen, setIsOpen] = useState(false)
  const detailsId = useId()
  return (
    <aside className={`checkout-summary panel${isOpen ? ' is-open' : ''}`} aria-label="Order summary">
      <div className="checkout-summary__head">
        <div className="checkout-summary__heading">
          <h2 className="checkout-summary__title">Order summary</h2>
          <p className="checkout-summary__brief">
            {itemCount} {itemCount === 1 ? 'item' : 'items'} · Total <strong>{formatUSD(subtotal)}</strong>
          </p>
        </div>
        <button
          type="button"
          className="checkout-summary__toggle"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={detailsId}
        >
          {isOpen ? 'Hide details' : 'Show details'}
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="checkout-summary__details" id={detailsId}>
        <ul className="checkout-summary__lines">
          {lines.map((line) => line.kind === 'part' ? (
            <li className="checkout-line" key={line.id}>
              <Link className="checkout-line__thumb" to={`/products/part/${line.part.id}`} aria-label={`View ${line.part.name}`}>
                <PartVisual product={line.part} size="sm" />
              </Link>
              <div className="checkout-line__info">
                <span className="checkout-line__kind">{line.part.category} · Single component</span>
                <Link className="checkout-line__name" to={`/products/part/${line.part.id}`}>{line.part.name}</Link>
                <span className="checkout-line__meta">Qty {line.qty} × {formatUSD(line.unitPrice)}</span>
              </div>
              <strong className="checkout-line__total">{formatUSD(line.total)}</strong>
            </li>
          ) : (
            <li className="checkout-line checkout-line--build" key={line.id}>
              <div className="checkout-line__info">
                <span className="checkout-line__kind">Complete PC build · {line.useCaseLabel}</span>
                <strong className="checkout-line__name">{line.name}</strong>
                <span className="checkout-line__meta">{line.strategyName} · {line.parts.length} parts</span>
                {line.compatibilityStatus !== 'compatible' && (
                  <span className="checkout-line__meta">Compatibility verification is incomplete; review before purchase.</span>
                )}
                <details className="checkout-line__details">
                  <summary>View {line.parts.length} parts</summary>
                  <ul>
                    {line.parts.map((part) => {
                      const slot = getSlotForPart(part)
                      return (
                        <li key={part.id}>
                          <span>
                            <small>{SLOT_BY_KEY[slot]?.label ?? part.category}</small>
                            <Link to={`/products/part/${part.id}`}>{part.name}</Link>
                          </span>
                          <span>{formatUSD(parsePrice(part.price))}</span>
                        </li>
                      )
                    })}
                  </ul>
                </details>
              </div>
              <strong className="checkout-line__total">{formatUSD(line.total)}</strong>
            </li>
          ))}
        </ul>
        <dl className="checkout-summary__totals">
          <div><dt>Items</dt><dd>{itemCount}</dd></div>
          <div><dt>Subtotal</dt><dd>{formatUSD(subtotal)}</dd></div>
          <div className="checkout-summary__grand"><dt>Total due on delivery</dt><dd>{formatUSD(subtotal)}</dd></div>
        </dl>
        <p className="checkout-summary__note">
          <Truck size={15} aria-hidden="true" /> Pay on delivery. FORGE does not collect card or bank details online.
        </p>
      </div>
    </aside>
  )
}

function CheckoutEmpty() {
  return (
    <div className="checkout-state panel">
      <span className="checkout-state__icon" aria-hidden="true"><ShoppingCart size={24} /></span>
      <h2>Your cart is empty</h2>
      <p>Add a single component from the catalog or a complete build from the PC Builder or Budget finder, then come back here to check out.</p>
      <div className="checkout-state__actions">
        <Link className="btn btn--primary btn--sm" to="/products">Browse components <ArrowRight size={15} aria-hidden="true" /></Link>
        <Link className="btn btn--secondary btn--sm" to="/budget">Find a plan by budget</Link>
        <Link className="btn btn--ghost btn--sm" to="/builder">Open PC Builder</Link>
      </div>
    </div>
  )
}

function CheckoutAuthGate({ lines, itemCount, subtotal }) {
  const { authView } = useAuth()
  const initialView = authView === 'signup' || authView === 'forgot' ? authView : 'login'
  return (
    <div className="checkout-layout">
      <div className="checkout-main">
        <div className="checkout-auth panel">
          <AuthPanel
            key={initialView}
            initialView={initialView}
            notice="Log in or create an account to continue to checkout. Your cart is saved and will be waiting for you."
          />
        </div>
      </div>
      <OrderSummary lines={lines} itemCount={itemCount} subtotal={subtotal} />
    </div>
  )
}

function OrderConfirmation({ order }) {
  const placedAt = formatOrderDate(order.createdAt)
  const firstName = (order.delivery?.recipientName ?? '').trim().split(/\s+/)[0] || 'there'
  return (
    <div className="checkout-confirmation panel" role="status">
      <div className="checkout-confirmation__head">
        <span className="checkout-confirmation__icon" aria-hidden="true"><PackageCheck size={26} /></span>
        <div>
          <p className="eyebrow">Order confirmed</p>
          <h2>Thanks, {firstName}. Your order has been placed.</h2>
          <p className="checkout-confirmation__meta">
            Reference <strong>{order.ref}</strong> · {placedAt} · Status: <strong>Recorded</strong>
          </p>
        </div>
      </div>

      <div className="checkout-confirmation__grid">
        <section aria-labelledby="confirmation-delivery-title">
          <h3 id="confirmation-delivery-title">Delivery details</h3>
          <address>
            <strong>{order.delivery.recipientName}</strong><br />
            {order.delivery.address}<br />
            {order.delivery.city}, {order.delivery.areaCode}<br />
            {order.delivery.country}<br />
            {order.delivery.phone}
          </address>
        </section>
        <section aria-labelledby="confirmation-payment-title">
          <h3 id="confirmation-payment-title">Payment</h3>
          <p><strong>Pay on delivery</strong></p>
          <p>Pay {formatUSD(order.subtotal)} when your order is delivered. No online payment was collected.</p>
        </section>
      </div>

      <section aria-labelledby="confirmation-items-title">
        <h3 id="confirmation-items-title">Items</h3>
        <ul className="checkout-confirmation__items">
          {order.items.map((item, index) => (
            <li key={`${item.kind}-${index}`}>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.kind === 'build'
                    ? `Complete PC build · ${item.useCaseLabel} · ${item.parts.length} parts${item.compatibilityStatus ? ` · ${item.compatibilityStatus === 'compatible' ? 'SKU-verified' : 'compatibility review acknowledged'}` : ''}`
                    : `Single component × ${item.qty}`}
                </small>
              </span>
              <span>{formatUSD(item.total)}</span>
            </li>
          ))}
        </ul>
      </section>

      <dl className="checkout-summary__totals checkout-confirmation__totals">
        <div><dt>Items</dt><dd>{order.itemCount}</dd></div>
        <div className="checkout-summary__grand"><dt>Total due on delivery</dt><dd>{formatUSD(order.subtotal)}</dd></div>
      </dl>

      <div className="notice notice--warning">
        <Truck size={16} aria-hidden="true" />
        <p>Your order is saved to your account and your cart has been cleared. No online payment was taken.</p>
      </div>

      <div className="checkout-confirmation__actions">
        <Link className="btn btn--primary btn--sm" to="/products">
          Continue shopping <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link className="btn btn--secondary btn--sm" to="/builder">Open PC Builder</Link>
        <Link className="btn btn--ghost btn--sm" to="/">Back to home</Link>
      </div>
    </div>
  )
}

function CheckoutContent({ user }) {
  const { lines, itemCount, subtotal, clearCart } = useCart()
  const { applyUser, refreshUser } = useAuth()
  const [order, setOrder] = useState(null)
  const savedDelivery = userToDelivery(user)
  const [delivery, setDelivery] = useState(savedDelivery)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [placing, setPlacing] = useState(false)
  const [saveToProfile, setSaveToProfile] = useState(false)
  const [compatibilityAcknowledged, setCompatibilityAcknowledged] = useState(false)

  const isModified = DELIVERY_KEYS.some((key) => (delivery[key] ?? '').trim() !== (savedDelivery[key] ?? '').trim())
  const requiresCompatibilityReview = lines.some((line) => line.kind === 'build' && line.compatibilityStatus !== 'compatible')

  if (order) return <OrderConfirmation order={order} />
  if (!lines.length) return <CheckoutEmpty />

  function handleDeliveryChange(field, value) {
    setDelivery((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setFormError('')
  }

  function handleUseSavedAddress() {
    setDelivery(savedDelivery)
    setErrors({})
    setFormError('')
    setSaveToProfile(false)
  }

  async function handlePlaceOrder(event) {
    event.preventDefault()
    if (placing || !lines.length) return
    const nextErrors = validateDeliveryFields(delivery)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setFormError('Check the highlighted delivery fields and try again.')
      return
    }
    if (requiresCompatibilityReview && !compatibilityAcknowledged) {
      setFormError('Acknowledge the incomplete compatibility verification before placing this build order.')
      return
    }
    setPlacing(true)
    setErrors({})
    setFormError('')
    const items = lines.map((line) => (line.kind === 'part'
      ? { kind: 'part', partId: line.part.id, qty: line.qty }
      : { kind: 'build', partIds: line.partIds }))
    try {
      const data = await authApi.createOrder({
        items,
        delivery: trimmedDelivery(delivery),
        paymentMethod: 'pay_on_delivery',
        acknowledgeCompatibilityReview: compatibilityAcknowledged,
        saveToProfile: isModified && saveToProfile,
      })
      applyUser(data.user)
      setOrder(data.order)
      clearCart()
    } catch (error) {
      if (error?.status === 401) {
        setFormError('Your session has expired. Log in again to place your order — your cart is still saved.')
        await refreshUser()
        return
      }
      if (error?.fields) setErrors(error.fields)
      setFormError(error?.message || 'We could not place your order right now. Please try again.')
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="checkout-layout">
      <div className="checkout-main">
        <form className="checkout-form panel" onSubmit={handlePlaceOrder} noValidate aria-labelledby="checkout-delivery-title">
          <section className="checkout-block">
            <div className="checkout-block__head">
              <h2 id="checkout-delivery-title">Delivery details</h2>
              <p>
                Pre-filled from your saved account details{user.fullName ? ` for ${user.fullName}` : ''}. Change anything below to send this order to a different recipient or address.
              </p>
            </div>

            {isModified && (
              <div className="notice notice--accent checkout-block__notice">
                <Info size={16} aria-hidden="true" />
                <p>
                  <strong>This order is using different delivery details.</strong> Your saved address stays the same.{' '}
                  <button type="button" className="checkout-inline-action" onClick={handleUseSavedAddress} disabled={placing}>
                    Use saved address
                  </button>
                </p>
              </div>
            )}

            <AddressFields
              idPrefix="checkout-delivery"
              nameLabel="Recipient full name"
              values={delivery}
              errors={errors}
              onChange={handleDeliveryChange}
              disabled={placing}
            />

            {isModified ? (
              <label className="checkbox-field checkout-save-option">
                <input
                  type="checkbox"
                  checked={saveToProfile}
                  onChange={(event) => setSaveToProfile(event.target.checked)}
                  disabled={placing}
                />
                <span>Also save this recipient and address to my account as my default delivery details.</span>
              </label>
            ) : (
              <p className="form-hint">
                Ordering a gift? Change the recipient name, phone, or address above. Those changes apply to this order only and never overwrite your saved address.
              </p>
            )}
          </section>

          <section className="checkout-block">
            <div className="checkout-block__head">
              <h2>Payment</h2>
              <p>Payment is collected when your order is delivered.</p>
            </div>
            <label className="checkout-payment">
              <input type="radio" name="paymentMethod" value="pay_on_delivery" checked readOnly />
              <span className="checkout-payment__icon" aria-hidden="true"><CreditCard size={18} /></span>
              <span className="checkout-payment__copy">
                <strong>Pay on delivery</strong>
                <small>FORGE does not collect card or bank details online, and nothing is charged when you place the order.</small>
              </span>
            </label>
          </section>

          {requiresCompatibilityReview && (
            <label className="checkbox-field checkout-save-option">
              <input
                type="checkbox"
                checked={compatibilityAcknowledged}
                onChange={(event) => setCompatibilityAcknowledged(event.target.checked)}
                disabled={placing}
              />
              <span>
                I understand that FORGE cannot verify every compatibility detail or exact product revision. I will confirm physical fit, power requirements, and manufacturer specifications before purchase.
              </span>
            </label>
          )}

          {formError && (
            <div className="notice notice--error checkout-form__error" role="alert">
              <CircleAlert size={17} aria-hidden="true" />
              <p>{formError}</p>
            </div>
          )}

          <div className="checkout-form__submit">
            <button type="submit" className="btn btn--primary checkout-place-order" disabled={placing}>
              {placing ? 'Placing order…' : `Place order · ${formatUSD(subtotal)}`}
            </button>
            <p className="form-hint">Your order is recorded against your account and your cart is cleared once it is placed.</p>
          </div>
        </form>
      </div>

      <OrderSummary lines={lines} itemCount={itemCount} subtotal={subtotal} />
    </div>
  )
}

export default function CheckoutPage() {
  const { status, bootError, user, refreshUser } = useAuth()
  const { lines, itemCount, subtotal } = useCart()

  usePageContext({
    page: 'checkout',
    pageLabel: 'Checkout',
    cartItemCount: itemCount,
    suggestions: ['How do I place an order?', 'Review my current build'],
  })

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Checkout' }]}
        eyebrow="Checkout"
        title="Review and"
        accent="place your order."
        description="Confirm your items, set the delivery details, and place your order. Browsing and building never require an account — you only sign in to check out."
      />

      <section className="page-section checkout-page">
        <div className="page-container">
          {status === 'loading' && (
            <div className="checkout-state panel" role="status">
              <RefreshCw size={20} className="checkout-state__spin" aria-hidden="true" />
              <h2>Checking your account…</h2>
              <p>Loading your session so your cart can be checked out.</p>
            </div>
          )}

          {status === 'error' && (
            <div className="checkout-state panel" role="alert">
              <CircleAlert size={22} aria-hidden="true" />
              <h2>The account service is unavailable</h2>
              <p>{bootError || 'We could not reach the FORGE account service. Your cart is safe — try again in a moment.'}</p>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => refreshUser()}>
                <RefreshCw size={15} aria-hidden="true" /> Try again
              </button>
            </div>
          )}

          {status === 'ready' && !user && lines.length === 0 && <CheckoutEmpty />}
          {status === 'ready' && !user && lines.length > 0 && <CheckoutAuthGate lines={lines} itemCount={itemCount} subtotal={subtotal} />}
          {status === 'ready' && user && <CheckoutContent key={user.id} user={user} />}
        </div>
      </section>
    </>
  )
}
