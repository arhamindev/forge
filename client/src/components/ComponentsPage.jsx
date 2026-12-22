import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { formatUSD, parsePrice } from '@shared/buildEngine.js'
import { formatPartSpecs } from '@shared/catalog.js'
import { getDemoParts } from '../services/catalog.js'
import {
  CATALOG_CATEGORIES,
  belongsToCategory,
  manufacturerOf,
  metaForSlug,
} from '../lib/catalogMeta.js'
import { useBuild } from '../context/BuildContext.jsx'
import { usePageContext } from '../context/AgentContext.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PartCard from '../components/PartCard.jsx'
import SelectMenu from './SelectMenu.jsx'
import { sanitizePriceInput } from '../lib/priceInput.js'
import './ComponentsPage.css'

const SORT_OPTIONS = [
  { value: 'featured', label: 'Sort: Featured' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name: A to Z' },
]

export default function ComponentsPage() {
  const { categorySlug } = useParams()
  const navigate = useNavigate()
  const { selectedParts, evaluation } = useBuild()
  const activeMeta = categorySlug ? metaForSlug(categorySlug) : null
  const invalidCategory = Boolean(categorySlug) && !activeMeta

  const [products, setProducts] = useState([])
  const [loadState, setLoadState] = useState('loading')
  const [query, setQuery] = useState('')
  const [manufacturer, setManufacturer] = useState('all')
  const [maxPrice, setMaxPrice] = useState('')
  const [sort, setSort] = useState('featured')
  const [filterOpen, setFilterOpen] = useState(false)
  const [categoryKey, setCategoryKey] = useState(activeMeta?.slug ?? 'all')

  const nextCategoryKey = activeMeta?.slug ?? 'all'
  if (nextCategoryKey !== categoryKey) {
    setCategoryKey(nextCategoryKey)
    setManufacturer('all')
  }

  function loadCatalog() {
    setLoadState('loading')
    getDemoParts()
      .then((data) => {
        setProducts(Array.isArray(data) ? data : [])
        setLoadState('ready')
      })
      .catch(() => setLoadState('error'))
  }

  useEffect(() => {
    let active = true
    getDemoParts()
      .then((data) => {
        if (!active) return
        setProducts(Array.isArray(data) ? data : [])
        setLoadState('ready')
      })
      .catch(() => { if (active) setLoadState('error') })
    return () => { active = false }
  }, [])

  const categoryProducts = useMemo(() => {
    if (!activeMeta) return products
    return products.filter((product) => belongsToCategory(product, activeMeta.category))
  }, [products, activeMeta])

  const manufacturers = useMemo(
    () => [...new Set(categoryProducts.map(manufacturerOf).filter(Boolean))].sort(),
    [categoryProducts],
  )
  const activeManufacturer = manufacturer === 'all' || manufacturer === 'unspecified' || manufacturers.includes(manufacturer)
    ? manufacturer
    : 'all'
  const manufacturerOptions = useMemo(
    () => [
      { value: 'all', label: 'All manufacturers' },
      ...manufacturers.map((name) => ({ value: name, label: name })),
      { value: 'unspecified', label: 'Not listed' },
    ],
    [manufacturers],
  )
  const numericMaxPrice = Number(maxPrice.trim())
  const maxPriceValue = maxPrice.trim() !== '' && Number.isFinite(numericMaxPrice) ? numericMaxPrice : null

  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const filtered = categoryProducts.filter((product) => {
      const searchable = [product.name, product.category, product.mark, manufacturerOf(product), formatPartSpecs(product)]
        .join(' ')
        .toLowerCase()
      return (!normalized || searchable.includes(normalized))
        && (activeManufacturer === 'all' || (activeManufacturer === 'unspecified' ? !manufacturerOf(product) : manufacturerOf(product) === activeManufacturer))
        && (maxPriceValue === null || parsePrice(product.price) <= maxPriceValue)
    })
    if (sort === 'price-asc') return [...filtered].sort((a, b) => parsePrice(a.price) - parsePrice(b.price))
    if (sort === 'price-desc') return [...filtered].sort((a, b) => parsePrice(b.price) - parsePrice(a.price))
    if (sort === 'name') return [...filtered].sort((a, b) => a.name.localeCompare(b.name))
    return filtered
  }, [categoryProducts, query, activeManufacturer, maxPriceValue, sort])

  const activeFilterCount = [activeManufacturer !== 'all', maxPriceValue !== null].filter(Boolean).length
  const pageLabel = activeMeta ? `${activeMeta.name} catalog` : 'Component catalog'

  usePageContext({
    page: 'catalog',
    pageLabel,
    category: activeMeta?.category ?? null,
    categoryName: activeMeta?.name ?? 'All components',
    categorySlug: activeMeta?.slug ?? null,
    search: query,
    manufacturer: activeManufacturer,
    maxPrice: maxPrice || null,
    sort,
    visibleCount: visibleProducts.length,
    totalCount: products.length,
    visibleProductNames: visibleProducts.slice(0, 8).map((product) => product.name),
    suggestions: [
      'Help me choose a graphics card',
      'Which motherboards match an AM5 CPU?',
      'What can I build with a $1,200 budget?',
      'Review my current build',
    ],
  })

  function clearAllFilters() {
    setQuery('')
    setManufacturer('all')
    setMaxPrice('')
    if (categorySlug) navigate('/products')
  }

  const hasAnyFilter = Boolean(query || activeManufacturer !== 'all' || maxPrice || categorySlug)

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[
          { label: 'Home', to: '/' },
          { label: 'Components', to: activeMeta ? '/products' : undefined },
          ...(activeMeta ? [{ label: activeMeta.name }] : []),
        ]}
        eyebrow="Component catalog"
        title="Find your"
        accent="components."
        description={activeMeta
          ? activeMeta.blurb
          : 'Explore the FORGE catalog by category. Search, filter, and sort parts, then add them to your build to review compatibility checks.'}
        actions={(
          <>
            <Link className="btn btn--primary btn--sm" to="/builder">
              Open PC Builder <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn--secondary btn--sm" to="/budget">Budget finder</Link>
          </>
        )}
        meta={(
          <>
            <strong>{loadState === 'ready' ? `${categoryProducts.length} parts` : 'Loading catalog'}</strong>
            {CATALOG_CATEGORIES.length} categories · Compatibility-checked
          </>
        )}
      />

      <section className="page-section components-page" aria-label="Browse components">
        <div className="page-container">
          {invalidCategory && (
            <div className="parts-state panel">
              <span className="parts-state__icon"><Search size={22} aria-hidden="true" /></span>
              <h3>That category does not exist</h3>
              <p>The category “{categorySlug}” is not part of the FORGE catalog.</p>
              <Link className="btn btn--secondary btn--sm parts-state__reset" to="/products">Show all components</Link>
            </div>
          )}

          {!invalidCategory && (
            <>
              <div className="parts-section__top">
                <div>
                  <p className="parts-section__eyebrow">{activeMeta ? activeMeta.name.toUpperCase() : 'THE CATALOG'}</p>
                  <h2>{activeMeta ? `Shop ${activeMeta.name.toLowerCase()}` : 'Choose your parts'}</h2>
                </div>
                <p className="parts-section__count" aria-live="polite">
                  {loadState === 'ready'
                    ? `${visibleProducts.length} of ${categoryProducts.length} ${categoryProducts.length === 1 ? 'part' : 'parts'}`
                    : loadState === 'error' ? 'Catalog unavailable' : 'Loading catalog'}
                </p>
              </div>

              <div className="category-strip" role="group" aria-label="Browse component categories">
                <Link className={`category-pill${!categorySlug ? ' is-active' : ''}`} to="/products">
                  All components
                </Link>
                {CATALOG_CATEGORIES.map(({ name, slug, Icon }) => (
                  <Link
                    key={slug}
                    className={`category-pill${activeMeta?.slug === slug ? ' is-active' : ''}`}
                    to={`/products/category/${slug}`}
                    aria-current={activeMeta?.slug === slug ? 'page' : undefined}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span>{name}</span>
                  </Link>
                ))}
              </div>

              <div className="parts-toolbar">
                <label className="parts-search">
                  <Search size={17} aria-hidden="true" />
                  <span className="sr-only">Search components</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={`Search ${activeMeta ? activeMeta.name.toLowerCase() : 'components'}…`}
                  />
                </label>
                <button
                  className={`parts-filter-toggle${filterOpen ? ' is-active' : ''}`}
                  type="button"
                  aria-expanded={filterOpen}
                  aria-controls="parts-filters"
                  onClick={() => setFilterOpen((open) => !open)}
                >
                  <SlidersHorizontal size={16} aria-hidden="true" />
                  Filters
                  {activeFilterCount > 0 && <span className="parts-filter-toggle__count">{activeFilterCount}</span>}
                </button>
                <div className="parts-sort">
                  <ArrowDownWideNarrow size={16} aria-hidden="true" />
                  <SelectMenu value={sort} onChange={setSort} options={SORT_OPTIONS} ariaLabel="Sort components" />
                </div>
              </div>

              <div className={`parts-filter-panel${filterOpen ? ' is-open' : ''}`} id="parts-filters" aria-label="Additional filters">
                <div className="parts-filter-field">
                  <span>Manufacturer</span>
                  <SelectMenu value={activeManufacturer} onChange={setManufacturer} options={manufacturerOptions} ariaLabel="Filter by manufacturer" />
                </div>
                <label className="parts-filter-field">
                  <span>Maximum price</span>
                  <div className="parts-price-input">
                    <span>$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="Any price"
                      value={maxPrice}
                      onChange={(event) => setMaxPrice(sanitizePriceInput(event.target.value, 2))}
                    />
                  </div>
                </label>
                {(activeManufacturer !== 'all' || maxPrice) && (
                  <button className="parts-reset" type="button" onClick={() => { setManufacturer('all'); setMaxPrice('') }}>
                    <X size={14} aria-hidden="true" /> Clear filters
                  </button>
                )}
              </div>

              {loadState === 'loading' && (
                <div className="parts-state" role="status">
                  <span className="parts-loader" aria-hidden="true" />
                  <h3>Loading the catalog</h3>
                  <p>Loading components from the FORGE catalog.</p>
                </div>
              )}

              {loadState === 'error' && (
                <div className="parts-state parts-state--error panel" role="alert">
                  <h3>We couldn&apos;t load the catalog</h3>
                  <p>Something went wrong while loading the catalog. Please try again.</p>
                  <button type="button" className="parts-retry" onClick={loadCatalog}>
                    Try again <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>
              )}

              {loadState === 'ready' && visibleProducts.length === 0 && (
                <div className="parts-state panel">
                  <span className="parts-state__icon"><Search size={22} aria-hidden="true" /></span>
                  <h3>No components found</h3>
                  <p>
                    {categoryProducts.length === 0
                      ? 'There are no parts in this category yet.'
                      : 'No parts match your current search and filters. Try a different term or clear the filters.'}
                  </p>
                  {hasAnyFilter && (
                    <button type="button" className="btn btn--secondary btn--sm parts-state__reset" onClick={clearAllFilters}>
                      Clear search and filters <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {loadState === 'ready' && visibleProducts.length > 0 && (
                <>
                  <div className="parts-grid">
                    {visibleProducts.map((product) => (
                      <PartCard key={product.id} product={product} />
                    ))}
                  </div>
                  <p className="build-list-note" aria-live="polite">
                    {selectedParts.length > 0
                      ? `${selectedParts.length} of 8 build slots filled · Estimated total ${formatUSD(evaluation.total)} · ${evaluation.compatible ? 'Compatibility verified' : evaluation.noKnownConflicts ? 'No known conflict · review unknowns' : `${evaluation.errors.length} known conflict${evaluation.errors.length === 1 ? '' : 's'} to review`}`
                      : 'Your build is saved automatically in this browser when you add parts.'}
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </>
  )
}
