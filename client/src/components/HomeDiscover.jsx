import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Layers,
  LayoutGrid,
  Wallet,
  Wrench,
} from 'lucide-react'
import { getPartsSync } from '../services/catalog.js'
import PartCard from './PartCard.jsx'
import './HomeDiscover.css'

const PATHS = [
  {
    icon: Wrench,
    title: 'PC Builder',
    description: 'Fill eight component slots, swap parts, and watch compatibility and estimated total update live.',
    to: '/builder',
    cta: 'Open PC Builder',
  },
  {
    icon: Wallet,
    title: 'Budget finder',
    description: 'Enter a budget and a workload to compare compatible plans with reasons for each part.',
    to: '/budget',
    cta: 'Find a plan',
  },
  {
    icon: LayoutGrid,
    title: 'Component catalog',
    description: 'Search and filter 80 components across eight categories, then add them to your build or cart.',
    to: '/products',
    cta: 'Browse parts',
  },
  {
    icon: Layers,
    title: 'Sample builds',
    description: 'Start from a complete planning configuration with no detected hard conflicts, then review its unresolved checks.',
    to: '/builds',
    cta: 'View sample builds',
  },
]

const FEATURED_IDS = ['cpu-03', 'gpu-04', 'memory-03', 'storage-03']

export function HomePaths() {
  return (
    <section className="home-section home-paths" aria-labelledby="home-paths-title">
      <div className="page-container">
        <div className="home-section__head">
          <div>
            <p className="eyebrow"><span aria-hidden="true" /> Four ways in</p>
            <h2 id="home-paths-title">Where do you want to start?</h2>
          </div>
          <p className="home-section__intro">Every entry point shares the same catalog, compatibility rules, and saved build.</p>
        </div>
        <div className="home-paths__grid">
          {PATHS.map(({ icon: Icon, title, description, to, cta }, index) => (
            <Link className="home-path" to={to} key={to}>
              <div className="home-path__top">
                <span className="home-path__icon" aria-hidden="true"><Icon size={20} /></span>
                <span className="home-path__index" aria-hidden="true">0{index + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="home-path__cta">{cta} <ArrowRight size={15} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

export function HomeFeatured() {
  const parts = getPartsSync()
  const featured = useMemo(
    () => FEATURED_IDS.map((id) => parts.find((part) => part.id === id)).filter(Boolean),
    [parts],
  )

  return (
    <section className="home-section home-featured" aria-labelledby="home-featured-title">
      <div className="page-container">
        <div className="home-section__head">
          <div>
            <p className="eyebrow"><span aria-hidden="true" /> Hardware discovery</p>
            <h2 id="home-featured-title">Featured components</h2>
          </div>
          <div className="home-section__aside">
            <p className="home-section__intro">A selection across processors, graphics, memory, and storage.</p>
            <Link className="home-section__link" to="/products">Browse all 80 parts <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
        </div>

        <div className="home-featured__grid">
          {featured.map((product) => (
            <PartCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  )
}
