import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, Gauge, Layers, ShoppingCart, Sparkles } from 'lucide-react'
import { formatUSD, parsePrice } from '@shared/buildEngine.js'
import { useCart } from '../context/CartContext.jsx'
import './BuildRecommendationCard.css'

export default function BuildRecommendationCard({ build, onLoad, onOpen, budget, ctaLabel = 'Open in Builder' }) {
  const { addBuildToCart, isBuildInCart, openDrawer } = useCart()
  const remaining = typeof budget === 'number' ? budget - build.total : build.remaining
  const metrics = build.metrics ?? {}
  const inCart = isBuildInCart(build)
  const buildIsUsable = build.evaluation?.usable === true
  const isVerified = build.evaluation?.compatibilityStatus === 'compatible'

  function handleAddToCart() {
    if (buildIsUsable) addBuildToCart(build)
  }

  return (
    <article className="rec-card">
      <header className="rec-card__head">
        <div>
          <span className="rec-card__strategy"><Sparkles size={12} aria-hidden="true" /> {build.useCaseLabel} strategy</span>
          <h3>{build.name}</h3>
          <p>{build.summary}</p>
        </div>
        <div className="rec-card__pricing">
          <span>Estimated total</span>
          <strong>{formatUSD(build.total)}</strong>
          {typeof remaining === 'number' && (
            <small className={remaining >= 0 ? 'is-within' : 'is-over'}>{remaining >= 0 ? `${formatUSD(remaining)} left in budget` : `${formatUSD(Math.abs(remaining))} over budget`}</small>
          )}
        </div>
      </header>

      <div className="rec-card__badges">
        <span className={`tag${isVerified ? ' tag--success' : ''}`}>
          {isVerified ? <CheckCircle2 size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}
          {isVerified ? 'Complete & SKU-verified' : 'Complete · needs compatibility review'}
        </span>
        <span className="tag"><Layers size={12} aria-hidden="true" /> {build.slotItems.length} parts</span>
        {metrics.cpuCores > 0 && <span className="tag"><Gauge size={12} aria-hidden="true" /> {metrics.cpuCores} CPU cores · {metrics.gpuVramGB}GB VRAM · {metrics.ramGB}GB RAM</span>}
      </div>

      <div className="rec-card__parts">
        {build.slotItems.map(({ slot, label, part }) => (
          <div className="rec-card__row" key={slot}>
            <span className="rec-card__slot">{label}</span>
            <Link className="rec-card__name" to={`/products/part/${part.id}`}>{part.name}</Link>
            <span className="rec-card__price">{formatUSD(parsePrice(part.price))}</span>
          </div>
        ))}
      </div>

      <details className="rec-card__why">
        <summary><span><ChevronDown size={15} aria-hidden="true" /> Why these parts?</span></summary>
        <ul>
          {build.reasons.map((reason) => (
            <li key={`${reason.slot}-${reason.partId}`}>
              <strong>{reason.label}:</strong> {reason.reason}
            </li>
          ))}
        </ul>
      </details>

      <footer className="rec-card__foot">
        <p>Catalog specifications and prices are estimates. Compatibility is not manufacturer/SKU-verified; review warnings and confirm fit before purchase.</p>
        <div className="rec-card__actions">
          {inCart ? (
            <button type="button" className="btn btn--secondary btn--sm" onClick={openDrawer}>
              <ShoppingCart size={15} aria-hidden="true" /> In cart · View cart
            </button>
          ) : (
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleAddToCart} disabled={!buildIsUsable}>
              <ShoppingCart size={15} aria-hidden="true" /> Add build to cart
            </button>
          )}
          {onLoad && (
            <button type="button" className="btn btn--primary btn--sm" onClick={() => onLoad(build)}>
              {ctaLabel}
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          )}
          {onOpen && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpen(build)}>
              Load in Builder
            </button>
          )}
        </div>
      </footer>
    </article>
  )
}
