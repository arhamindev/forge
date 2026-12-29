import { Link } from 'react-router-dom'
import { ArrowUpRight, Wrench } from 'lucide-react'
import './MaintenancePage.css'

export default function MaintenancePage({
  title = 'A little tuning under the hood.',
  message = 'FORGE is getting a few upgrades. We’ll be back shortly with a smoother build experience.',
}) {
  return (
    <main className="maintenance-page">
      <header className="maintenance-page__header">
        <Link className="maintenance-page__brand" to="/" aria-label="FORGE home">FORGE<span>.</span></Link>
        <span className="maintenance-page__status"><span aria-hidden="true" /> SYSTEM UPDATE</span>
      </header>
      <section className="maintenance-page__content" aria-labelledby="maintenance-title">
        <div className="maintenance-page__mark" aria-hidden="true">
          <Wrench size={24} strokeWidth={1.6} />
        </div>
        <p className="maintenance-page__eyebrow">UPGRADING THE EXPERIENCE</p>
        <h1 id="maintenance-title">{title}</h1>
        <p className="maintenance-page__message">{message}</p>
        <Link className="maintenance-page__link" to="/">
          Return to FORGE <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>
      <footer className="maintenance-page__footer">FORGE · PC building, made clearer</footer>
    </main>
  )
}
