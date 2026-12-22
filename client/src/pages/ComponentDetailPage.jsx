import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Info,
  ShieldCheck,
  ShoppingCart,
  TriangleAlert,
} from 'lucide-react'
import {
  checkBuild,
  formatUSD,
  getRelatedGroups,
  getSlotForPart,
  parsePart,
  parsePrice,
} from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { getPartsSync } from '../services/catalog.js'
import { metaForCategoryName, manufacturerOf } from '../lib/catalogMeta.js'
import { useBuild } from '../context/BuildContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { usePageContext } from '../context/AgentContext.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PartVisual from '../components/PartVisual.jsx'
import PartCard from '../components/PartCard.jsx'
import NotFoundPage from './NotFoundPage.jsx'
import './ComponentDetailPage.css'

function specEntriesFromPart(product) {
  const attrs = parsePart(product)
  const entries = []
  const push = (label, value) => { if (value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)) entries.push({ label, value }) }
  push('Component slot', getSlotForPart(product))
  if (attrs.socket) push('CPU socket', attrs.socket)
  if (attrs.sockets?.length) push('Supported sockets', attrs.sockets.join(', '))
  if (attrs.formFactor) push('Form factor', attrs.formFactor)
  if (attrs.supportedFormFactors?.length) push('Supported board sizes', attrs.supportedFormFactors.join(', '))
  if (attrs.memoryType) push('Memory generation', attrs.memoryType)
  if (attrs.cpuCores) push('Cores', String(attrs.cpuCores))
  if (attrs.vramGB) push('VRAM', `${attrs.vramGB} GB`)
  if (attrs.ramGB) push('Capacity', `${attrs.ramGB} GB`)
  if (attrs.storageGB) push('Capacity', `${attrs.storageGB} GB`)
  if (attrs.watts) push('Listed wattage', `${attrs.watts} W`)
  if (attrs.radiatorMM) push('Radiator size', `${attrs.radiatorMM} mm`)
  if (attrs.coolerHeightMM) push('Cooler height', `${attrs.coolerHeightMM} mm`)
  if (attrs.radiatorMaxMM) push('Radiator support', `up to ${attrs.radiatorMaxMM} mm`)
  return entries
}

export default function ComponentDetailPage() {
  const { partId } = useParams()
  const parts = getPartsSync()
  const product = useMemo(() => parts.find((item) => item.id === partId), [parts, partId])
  const { selected, selectedParts, addPart, removeSlot } = useBuild()
  const { addPartToCart, partQuantity } = useCart()
  const [notice, setNotice] = useState('')

  const slot = product ? getSlotForPart(product) : null
  const existing = slot ? selected[slot] : null
  const isSelected = existing?.id === product?.id
  const otherPartsCount = selectedParts.filter((part) => part.id !== existing?.id).length
  const meta = product ? metaForCategoryName(product.category) : null
  const inCartQty = product ? partQuantity(product.id) : 0

  const compatibility = useMemo(() => {
    if (!product || !slot) return null
    const check = checkBuild({ ...selected, [slot]: product })
    const errors = check.errors.filter((issue) => issue.slots?.includes(slot))
    const warnings = check.warnings.filter((issue) => issue.slots?.includes(slot) && issue.code !== 'missing-parts')
    return { errors, warnings }
  }, [product, slot, selected])

  const specEntries = useMemo(() => (product ? specEntriesFromPart(product) : []), [product])
  const relatedGroups = useMemo(() => (product ? getRelatedGroups(product, parts) : []), [product, parts])

  usePageContext({
    page: 'part-detail',
    pageLabel: product ? product.name : 'Part not found',
    productId: product?.id ?? null,
    productName: product?.name ?? null,
    category: product?.category ?? null,
    slot: slot ?? null,
    price: product?.price ?? null,
    specs: product ? formatPartSpecs(product) : null,
    isSelected,
    inBuild: Boolean(existing),
    compatibilityErrors: compatibility?.errors?.map((issue) => issue.title) ?? [],
    compatibilityWarnings: compatibility?.warnings?.map((issue) => issue.title) ?? [],
    suggestions: product
      ? [
        `Is ${product.name} compatible with my build?`,
        `Show me compatible parts for ${product.name}`,
        'What should I check before buying?',
      ]
      : [],
  })

  if (!product) {
    return <NotFoundPage title="That component was not found" message="The part you opened does not exist in the FORGE catalog." />
  }

  function handleBuildClick() {
    if (!slot) return
    if (isSelected) {
      removeSlot(slot)
      setNotice(`${product.name} removed from your build.`)
      return
    }
    addPart(product)
    setNotice(existing
      ? `${product.name} replaced ${existing.name} in your build.`
      : `${product.name} added to your build.`)
  }

  function handleCartClick() {
    addPartToCart(product)
    setNotice(`${product.name} added to your cart.`)
  }

  const hasCompatibilityIssues = compatibility && compatibility.errors.length > 0

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[
          { label: 'Home', to: '/' },
          { label: 'Components', to: '/products' },
          { label: meta?.name ?? 'Components', to: meta ? `/products/category/${meta.slug}` : '/products' },
          { label: product.name },
        ]}
        eyebrow={`${product.category} · FORGE catalog`}
        title={product.name}
        description={formatPartSpecs(product)}
        actions={(
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleCartClick}>
              <ShoppingCart size={15} aria-hidden="true" />
              {inCartQty > 0 ? `Add to cart (${inCartQty} in cart)` : 'Add to cart'}
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleBuildClick}>
              {isSelected ? <Check size={15} aria-hidden="true" /> : null}
              {isSelected ? 'In build · Remove' : existing ? `Replace ${existing.name} in build` : 'Add to build'}
            </button>
            <Link className="btn btn--ghost btn--sm" to="/builder">
              Open PC Builder <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </>
        )}
        meta={(
          <>
            <strong>{formatUSD(parsePrice(product.price))} <small>estimated</small></strong>
            By {manufacturerOf(product) || 'FORGE'} · Part ID {product.id}
          </>
        )}
      />

      <section className="page-section part-detail-page">
        <div className="page-container">
          {notice && (
            <div className="notice notice--accent part-detail__notice" role="status">
              <Check size={16} aria-hidden="true" />
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
            </div>
          )}

          <div className="part-detail__top">
            <div className="part-detail__visual-col">
              <PartVisual product={product} size="lg" />
              <p className="part-detail__visual-note">
                <Info size={14} aria-hidden="true" />
                Product illustration. FORGE shows category artwork instead of product photography.
              </p>
              <div className="part-detail__price-card panel">
                <div>
                  <span>Estimated price</span>
                  <strong>{formatUSD(parsePrice(product.price))}</strong>
                </div>
                <p>Catalog price used across the PC Builder and Budget finder.</p>
              </div>
            </div>

            <div className="part-detail__info-col">
              <section className="panel part-detail__panel" aria-labelledby="specs-heading">
                <div className="part-detail__panel-head">
                  <div>
                    <p className="eyebrow">Component identity</p>
                    <h2 id="specs-heading">Specifications</h2>
                  </div>
                  <span className="tag">{product.category}</span>
                </div>
                <p className="part-detail__raw-spec">{formatPartSpecs(product) || 'Specifications not listed.'}</p>
                <dl className="part-detail__spec-list">
                  <div><dt>Category</dt><dd>{product.category}</dd></div>
                  <div><dt>Manufacturer</dt><dd>{manufacturerOf(product) || 'FORGE'}</dd></div>
                  <div><dt>Build slot</dt><dd>{slot ?? 'Unmapped'}</dd></div>
                  {specEntries.filter((entry) => !['Component slot'].includes(entry.label)).map((entry) => (
                    <div key={`${entry.label}-${entry.value}`}><dt>{entry.label}</dt><dd>{entry.value}</dd></div>
                  ))}
                </dl>
                <p className="part-detail__fine">
                  These attributes are read directly from the part specification text and drive FORGE&apos;s compatibility checks.
                </p>
              </section>

              <section className="panel part-detail__panel" aria-labelledby="compat-heading">
                <div className="part-detail__panel-head">
                  <div>
                    <p className="eyebrow">Compatibility</p>
                    <h2 id="compat-heading">How it fits your build</h2>
                  </div>
                  <ShieldCheck size={20} aria-hidden="true" className="part-detail__shield" />
                </div>

                {!slot && (
                  <p className="part-detail__compat-copy">
                    This category is not one of the eight PC Builder slots.
                  </p>
                )}

                {slot && otherPartsCount === 0 && (
                  <div className="part-detail__compat-empty">
                    <p>
                      {existing && !isSelected
                        ? `Your build currently has ${existing.name} in this slot. Replace it to test this part against your other components.`
                        : 'Your build does not have other parts selected yet. Add this part, then open the PC Builder to see socket, form factor, memory, cooler, and case checks.'}
                    </p>
                    <Link className="link-accent" to="/builder">Open PC Builder <ArrowRight size={14} aria-hidden="true" /></Link>
                  </div>
                )}

                {slot && otherPartsCount > 0 && compatibility && (
                  <div className="part-detail__compat-results">
                    {hasCompatibilityIssues ? (
                      <div className="notice notice--error">
                        <CircleAlert size={17} aria-hidden="true" />
                        <div>
                          <strong>Not compatible with your current build as configured</strong>
                          <ul>
                            {compatibility.errors.map((issue, index) => (
                              <li key={`${issue.code}-${index}`}><strong>{issue.title}.</strong> {issue.detail}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ) : (
                      <div className="notice notice--accent">
                        <CheckCircle2 size={17} aria-hidden="true" />
                        <div>
                          <strong>No issues detected with the other parts in your build</strong>
                          <p>
                            FORGE checked this {meta?.name?.toLowerCase() ?? 'part'} against your selected components using the listed part specifications.
                          </p>
                        </div>
                      </div>
                    )}

                    {compatibility.warnings.map((issue, index) => (
                      <div className="notice notice--warning" key={`${issue.code}-${index}`}>
                        <TriangleAlert size={17} aria-hidden="true" />
                        <div>
                          <strong>{issue.title}</strong>
                          <p>{issue.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <ul className="part-detail__checks">
                  <li>CPU and motherboard socket match</li>
                  <li>CPU cooler mounting support for the selected processor</li>
                  <li>Motherboard form factor supported by the case</li>
                  <li>Memory generation matches the motherboard (AM5 implies DDR5)</li>
                  <li>Radiator clearance warning when case support is not listed</li>
                </ul>
                <p className="part-detail__fine">
                  Not checked: GPU length, air-cooler height, case fan support, and exact component power draw. Always verify physical clearances and PSU requirements before purchasing.
                </p>
              </section>
            </div>
          </div>

          {relatedGroups.length > 0 && (
            <div className="part-detail__related">
              {relatedGroups.map((group) => (
                <section className="part-detail__group" key={group.title} aria-label={group.title}>
                  <div className="part-detail__group-head">
                    <div>
                      <h2>{group.title}</h2>
                      <p>{group.reason}</p>
                    </div>
                  </div>
                  <div className="part-detail__grid">
                    {group.items.map((part) => (
                      <PartCard key={part.id} product={part} compact />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          <div className="part-detail__cta panel">
            <div>
              <p className="eyebrow">Next step</p>
              <h2>Turn this part into a complete, checked build.</h2>
              <p>Add it to your build in the PC Builder, or let FORGE generate a compatible plan around your budget.</p>
            </div>
            <div className="part-detail__cta-actions">
              <Link className="btn btn--primary btn--sm" to="/budget">Explore budget plans <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link className="btn btn--secondary btn--sm" to="/builder">Go to PC Builder</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
