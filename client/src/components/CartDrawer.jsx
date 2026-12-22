import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Layers,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react'
import { SLOT_BY_KEY, formatUSD, getSlotForPart, parsePrice } from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { useCart } from '../context/CartContext.jsx'
import PartVisual from './PartVisual.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import './CartDrawer.css'

export default function CartDrawer() {
  const {
    isDrawerOpen,
    closeDrawer,
    lines,
    itemCount,
    subtotal,
    updateQty,
    removeEntry,
    clearCart,
  } = useCart()
  const navigate = useNavigate()
  const [confirmClear, setConfirmClear] = useState(false)
  const titleId = useId()
  const drawerRef = useRef(null)
  const closeRef = useRef(null)
  const previousFocusRef = useRef(null)
  const lineCount = lines.length

  const handleClose = useCallback(() => {
    setConfirmClear(false)
    closeDrawer()
  }, [closeDrawer])

  useEffect(() => {
    if (!isDrawerOpen) return undefined
    previousFocusRef.current = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus())
    return () => {
      window.cancelAnimationFrame(frame)
      document.body.style.overflow = previousOverflow
      const previous = previousFocusRef.current
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [isDrawerOpen])

  useEffect(() => {
    if (!isDrawerOpen || confirmClear) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        handleClose()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = drawerRef.current?.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      const list = focusable ? [...focusable].filter((element) => element.offsetParent !== null) : []
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isDrawerOpen, confirmClear, handleClose])

  function handleProceedToCheckout() {
    setConfirmClear(false)
    closeDrawer()
    navigate('/checkout')
  }

  function handleClear() {
    clearCart()
    setConfirmClear(false)
  }

  if (!isDrawerOpen) return null

  return createPortal(
    <>
      <div
        className="cart-drawer-overlay"
        role="presentation"
        onMouseDown={(event) => { if (event.target === event.currentTarget) handleClose() }}
      >
        <aside
          id="cart-drawer"
          className="cart-drawer"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          ref={drawerRef}
        >
          <header className="cart-drawer__head">
            <div>
              <p className="eyebrow">Cart</p>
              <h2 id={titleId}>Your cart</h2>
              <p className="cart-drawer__count">
                {itemCount} {itemCount === 1 ? 'item' : 'items'}
                {lineCount > 0 ? ` · ${lineCount} ${lineCount === 1 ? 'line' : 'lines'}` : ''}
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="cart-drawer__close"
              onClick={handleClose}
              aria-label="Close cart"
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>

          <div className="cart-drawer__body">
            {lineCount === 0 && (
              <div className="cart-drawer-empty">
                <span className="cart-drawer-empty__icon" aria-hidden="true"><ShoppingCart size={24} /></span>
                <h3>Your cart is empty</h3>
                <p>
                  Add a single component from the catalog, or use the Budget finder and PC Builder to add a complete checked build as one package.
                </p>
                <div className="cart-drawer-empty__actions">
                  <Link className="btn btn--primary btn--sm" to="/products" onClick={handleClose}>
                    Browse components <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Link className="btn btn--secondary btn--sm" to="/budget" onClick={handleClose}>Find a plan by budget</Link>
                  <Link className="btn btn--ghost btn--sm" to="/builder" onClick={handleClose}>Open PC Builder</Link>
                </div>
              </div>
            )}

            {lineCount > 0 && lines.map((line) => (
              line.kind === 'part' ? (
                <article className="cart-drawer-line cart-drawer-line--part" key={line.id}>
                  <Link
                    className="cart-drawer-line__thumb"
                    to={`/products/part/${line.part.id}`}
                    onClick={handleClose}
                    aria-label={`View ${line.part.name}`}
                  >
                    <PartVisual product={line.part} size="sm" />
                  </Link>
                  <div className="cart-drawer-line__info">
                    <span className="cart-drawer-line__kind">{line.part.category} · Single component</span>
                    <h3><Link to={`/products/part/${line.part.id}`} onClick={handleClose}>{line.part.name}</Link></h3>
                    <p className="cart-drawer-line__specs">{formatPartSpecs(line.part)}</p>
                    <span className="cart-drawer-line__unit">{formatUSD(line.unitPrice)} each</span>
                    <div className="cart-drawer-line__controls">
                      <div className="cart-drawer-qty" role="group" aria-label={`Quantity for ${line.part.name}`}>
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, line.qty - 1)}
                          aria-label={`Decrease quantity of ${line.part.name}`}
                        >
                          <Minus size={13} aria-hidden="true" />
                        </button>
                        <span aria-live="polite">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, line.qty + 1)}
                          disabled={line.qty >= 10}
                          aria-label={`Increase quantity of ${line.part.name}`}
                        >
                          <Plus size={13} aria-hidden="true" />
                        </button>
                      </div>
                      <strong className="cart-drawer-line__total">{formatUSD(line.total)}</strong>
                      <button
                        type="button"
                        className="cart-drawer-line__remove"
                        onClick={() => removeEntry(line.id)}
                        aria-label={`Remove ${line.part.name} from cart`}
                      >
                        <Trash2 size={13} aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </div>
                </article>
              ) : (
                <article className="cart-drawer-build" key={line.id}>
                  <div className="cart-drawer-build__head">
                    <span className="cart-drawer-line__kind"><Layers size={13} aria-hidden="true" /> Complete PC build · {line.useCaseLabel}</span>
                    <h3>{line.name}</h3>
                    <p>{line.strategyName} · {line.parts.length} parts · Package price {formatUSD(line.total)}</p>
                  </div>
                  <ul className="cart-drawer-build__parts">
                    {line.parts.map((part) => {
                      const slot = getSlotForPart(part)
                      return (
                        <li key={part.id}>
                          <Link
                            className="cart-drawer-build__thumb"
                            to={`/products/part/${part.id}`}
                            onClick={handleClose}
                            aria-label={`View ${part.name}`}
                          >
                            <PartVisual product={part} size="sm" />
                          </Link>
                          <span className="cart-drawer-build__name">
                            <small>{SLOT_BY_KEY[slot]?.label ?? part.category}</small>
                            <Link to={`/products/part/${part.id}`} onClick={handleClose}>{part.name}</Link>
                          </span>
                          <span className="cart-drawer-build__price">{formatUSD(parsePrice(part.price))}</span>
                        </li>
                      )
                    })}
                  </ul>
                  <div className="cart-drawer-build__foot">
                    <span className="cart-drawer-build__note">
                      <CheckCircle2 size={14} aria-hidden="true" /> Complete build added; review compatibility warnings before checkout
                    </span>
                    <div className="cart-drawer-build__actions">
                      <strong>{formatUSD(line.total)}</strong>
                      <button
                        type="button"
                        className="cart-drawer-line__remove"
                        onClick={() => removeEntry(line.id)}
                        aria-label={`Remove ${line.name} from cart`}
                      >
                        <Trash2 size={13} aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </div>
                </article>
              )
            ))}
          </div>

          {lineCount > 0 && (
            <footer className="cart-drawer__foot">
              <dl className="cart-drawer-summary">
                <div><dt>Items</dt><dd>{itemCount}</dd></div>
                <div><dt>Subtotal</dt><dd>{formatUSD(subtotal)}</dd></div>
                <div className="cart-drawer-summary__total"><dt>Total</dt><dd>{formatUSD(subtotal)}</dd></div>
              </dl>
              <button type="button" className="btn btn--primary cart-drawer__checkout" onClick={handleProceedToCheckout}>
                <CreditCard size={16} aria-hidden="true" /> Proceed to checkout
              </button>
              <div className="cart-drawer__foot-row">
                <p>Checkout is tied to your FORGE account and payment is collected on delivery.</p>
                <button type="button" className="cart-drawer__clear" onClick={() => setConfirmClear(true)}>Clear cart</button>
              </div>
            </footer>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear your cart?"
        description="This removes every single component and complete build package from your cart on this device."
        confirmLabel="Clear cart"
        cancelLabel="Keep items"
        tone="danger"
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </>,
    document.body,
  )
}
