import { useMemo, useState } from 'react'
import { ArrowUpRight, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatUSD, generateRecommendations } from '@shared/buildEngine.js'
import { getPartsSync } from '../services/catalog.js'
import { SAMPLE_SCENARIOS } from '../lib/sampleScenarios.js'
import { sanitizePriceInput } from '../lib/priceInput.js'
import everydayBuildVisual from '../assets/images/use-everyday.webp'
import creatorBuildVisual from '../assets/images/use-gaming.webp'
import './ReadyMadeBuilds.css'

const FEATURED_SCENARIOS = SAMPLE_SCENARIOS.filter((scenario) => scenario.cardTitle)

const VISUALS = {
  everyday: {
    image: everydayBuildVisual,
    alt: 'Everyday computer workspace with a laptop and monitor',
  },
  gaming: {
    image: creatorBuildVisual,
    alt: 'Desktop PC and gaming setup with vivid purple lighting',
  },
}

export default function ReadyMadeBuilds() {
  const [budgetInput, setBudgetInput] = useState('')

  const cards = useMemo(() => {
    const parts = getPartsSync()
    return FEATURED_SCENARIOS.map((scenario) => {
      const result = generateRecommendations(parts, { budget: scenario.budget, useCase: scenario.useCase })
      const build = result.builds.find((item) => item.strategyId === 'balanced') ?? result.builds[0] ?? null
      return { scenario, build }
    }).filter((card) => card.build)
  }, [])

  const trimmedBudget = budgetInput.trim()
  const numericBudget = Number(trimmedBudget)
  const hasBudgetInput = trimmedBudget !== ''
  const budgetError = hasBudgetInput && (!Number.isFinite(numericBudget) || numericBudget <= 0)
    ? 'Enter a budget greater than $0.'
    : ''
  const activeBudget = hasBudgetInput && !budgetError ? numericBudget : null
  const visibleCards = activeBudget === null
    ? cards
    : cards.filter(({ build }) => build.total <= activeBudget)
  const lowestTotal = cards.reduce((lowest, { build }) => Math.min(lowest, build.total), Infinity)

  function handleBudgetChange(value) {
    setBudgetInput(sanitizePriceInput(value, 2))
  }

  return (
    <section className="ready-builds" aria-labelledby="ready-builds-title">
      <div className="ready-builds__inner">
        <div className="ready-builds__heading">
          <div>
            <p className="ready-builds__eyebrow">Ready when you are</p>
            <h2 className="ready-builds__title" id="ready-builds-title">Built to get you started</h2>
            <p className="ready-builds__intro">
              Explore complete configurations generated from the catalog, then load one into the Builder and make it yours.
            </p>
          </div>
          <Link className="ready-builds__all" to="/builds">
            View all builds <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>

        <div className="ready-builds__filter panel">
          <label className="ready-builds__filter-field" htmlFor="readymade-budget">
            <span className="ready-builds__filter-label">Your budget (USD)</span>
            <div className={`ready-builds__budget-input${budgetError ? ' has-error' : ''}`}>
              <span aria-hidden="true">$</span>
              <input
                id="readymade-budget"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Enter a budget"
                value={budgetInput}
                onChange={(event) => handleBudgetChange(event.target.value)}
                aria-invalid={budgetError ? 'true' : undefined}
                aria-describedby={budgetError ? 'readymade-budget-error' : 'readymade-budget-hint'}
              />
              {hasBudgetInput && (
                <button
                  type="button"
                  className="ready-builds__budget-clear"
                  onClick={() => setBudgetInput('')}
                  aria-label="Clear budget filter"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </label>
          <p className="ready-builds__filter-hint" id="readymade-budget-hint">
            Show readymade builds with an estimated total at or under your budget.
          </p>
          <p className="ready-builds__filter-count" aria-live="polite">
            {activeBudget !== null
              ? `${visibleCards.length} of ${cards.length} ${cards.length === 1 ? 'build' : 'builds'} within ${formatUSD(activeBudget)}`
              : `${cards.length} readymade ${cards.length === 1 ? 'build' : 'builds'}`}
          </p>
        </div>

        {budgetError && (
          <p className="notice notice--error ready-builds__error" id="readymade-budget-error" role="alert">
            {budgetError}
          </p>
        )}

        {activeBudget !== null && visibleCards.length === 0 ? (
          <div className="ready-builds__empty panel" role="status">
            <span className="ready-builds__empty-icon" aria-hidden="true"><Wallet size={22} /></span>
            <h3>No readymade build fits {formatUSD(activeBudget)} yet</h3>
            <p>
              The lowest-priced readymade build starts at about {formatUSD(lowestTotal)}. Try a higher budget, clear the filter,
              or use the Budget finder to plan from scratch.
            </p>
            <div className="ready-builds__empty-actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setBudgetInput('')}>
                Clear budget filter
              </button>
              {activeBudget >= 300 && activeBudget <= 20000 && (
                <Link className="btn btn--secondary btn--sm" to={`/budget?budget=${Math.round(activeBudget)}`}>
                  Open Budget finder <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="ready-builds__grid">
            {visibleCards.map(({ scenario, build }) => {
              const visual = VISUALS[scenario.imageKey] ?? VISUALS.everyday
              return (
                <article className="ready-build-card" key={scenario.id}>
                  <div className="ready-build-card__image-wrap">
                    <img
                      className="ready-build-card__image"
                      src={visual.image}
                      alt={visual.alt}
                      loading="lazy"
                    />
                    <span className="ready-build-card__use">{scenario.use}</span>
                  </div>
                  <div className="ready-build-card__content">
                    <div className="ready-build-card__title-row">
                      <h3>{scenario.cardTitle}</h3>
                      <div className="ready-build-card__price">
                        <span>Estimated total</span>
                        <strong>{formatUSD(build.total)}</strong>
                      </div>
                    </div>
                    <p className="ready-build-card__summary">{scenario.summary}</p>
                    <Link className="ready-build-card__button" to={`/builds#${scenario.id}`}>
                      View sample build <ArrowUpRight size={17} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
