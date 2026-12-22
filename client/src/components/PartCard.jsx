import { ArrowUpRight, Check, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatUSD, getSlotForPart, parsePrice } from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { manufacturerOf } from '../lib/catalogMeta.js'
import { useBuild } from '../context/BuildContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import PartVisual from './PartVisual.jsx'
import './PartCard.css'

export default function PartCard({ product, compact = false }) {
  const { selected, addPart, removeSlot } = useBuild()
  const { addPartToCart, partQuantity } = useCart()
  const slot = getSlotForPart(product)
  const selectedPart = slot ? selected[slot] : null
  const isSelected = selectedPart?.id === product.id
  const inCartQty = partQuantity(product.id)
  const detailPath = `/products/part/${product.id}`

  function handleBuildClick() {
    if (!slot) return
    if (isSelected) {
      removeSlot(slot)
      return
    }
    addPart(product)
  }

  function handleCartClick() {
    addPartToCart(product)
  }

  let actionLabel = 'Add to build'
  if (isSelected) actionLabel = 'In build · Remove'
  else if (selectedPart) actionLabel = 'Replace in build'

  return (
    <article className={`part-card${compact ? ' part-card--compact' : ''}${isSelected ? ' part-card--selected' : ''}`}>
      <Link className="part-card__visual-link" to={detailPath} tabIndex={-1} aria-hidden="true">
        <PartVisual product={product} size="sm" />
      </Link>
      <div className="part-card__body">
        <div className="part-card__meta">
          <span>{product.category}</span>
          <span className="part-card__dot" aria-hidden="true" />
          <span>{manufacturerOf(product) || 'FORGE'}</span>
        </div>
        <h3><Link to={detailPath}>{product.name}</Link></h3>
        <p className="part-card__spec">{formatPartSpecs(product) || 'Specifications not listed.'}</p>
        <div className="part-card__foot">
          <div className="part-card__price">
            <span>Price</span>
            <strong>{formatUSD(parsePrice(product.price))}</strong>
          </div>
          <div className="part-card__actions">
            <button
              className="part-card__cart"
              type="button"
              onClick={handleCartClick}
              aria-label={`Add ${product.name} to cart`}
            >
              <ShoppingCart size={14} aria-hidden="true" />
              <span>{inCartQty > 0 ? `In cart · ${inCartQty}` : 'Add to cart'}</span>
            </button>
            <button
              className={`part-card__add${isSelected ? ' is-selected' : ''}`}
              type="button"
              onClick={handleBuildClick}
              aria-label={`${actionLabel}: ${product.name}`}
            >
              <span>{actionLabel}</span>
              {isSelected ? <Check size={15} aria-hidden="true" /> : <ArrowUpRight size={15} aria-hidden="true" />}
            </button>
          </div>
          <Link className="part-card__link" to={detailPath} aria-label={`View details for ${product.name}`}>
            View Details <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}
