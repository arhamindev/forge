import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  BadgeDollarSign,
  Box,
  BriefcaseBusiness,
  Clapperboard,
  Code2,
  Film,
  Gamepad2,
  Info,
  Music2,
  PenTool,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import {
  RECOMMENDATION_USE_CASES,
  formatUSD,
  generateRecommendations,
} from '@shared/buildEngine.js'
import { getPartsSync } from '../services/catalog.js'
import { useBuild } from '../context/BuildContext.jsx'
import { usePageContext } from '../context/AgentContext.jsx'
import PageHeader from '../components/PageHeader.jsx'
import BuildRecommendationCard from '../components/BuildRecommendationCard.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { sanitizePriceInput } from '../lib/priceInput.js'
import './BudgetPage.css'

const USE_CASE_ICONS = {
  gaming: Gamepad2,
  'video-editing': Film,
  'motion-graphics': Clapperboard,
  'graphic-design': PenTool,
  '3d-modeling': Box,
  'audio-production': Music2,
  'software-development': Code2,
  general: BriefcaseBusiness,
}

const BUDGET_PRESETS = [750, 1000, 1200, 1800, 2500]
const USE_CASE_IDS = new Set(RECOMMENDATION_USE_CASES.map((item) => item.id))

function normalizedBudgetParam(raw) {
  if (raw === null || raw === '') return ''
  const numeric = Number(raw)
  if (!Number.isFinite(numeric) || numeric <= 0) return ''
  return String(Math.round(numeric))
}

export default function BudgetPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { loadFromArray, selectedParts } = useBuild()
  const [pendingBuild, setPendingBuild] = useState(null)

  const urlBudget = searchParams.get('budget')
  const urlUse = searchParams.get('use')
  const urlSignature = `${urlBudget ?? ''}|${urlUse ?? ''}`
  const initialBudget = normalizedBudgetParam(urlBudget)
  const initialUse = USE_CASE_IDS.has(urlUse) ? urlUse : ''

  const [budgetInput, setBudgetInput] = useState(initialBudget)
  const [useCase, setUseCase] = useState(initialUse)
  const pendingSignaturesRef = useRef([])

  useEffect(() => {
    const pending = pendingSignaturesRef.current
    const pendingIndex = pending.indexOf(urlSignature)
    if (pendingIndex !== -1) {
      pendingSignaturesRef.current = pending.slice(pendingIndex + 1)
      return
    }
    pendingSignaturesRef.current = []
    setBudgetInput(normalizedBudgetParam(urlBudget))
    setUseCase(USE_CASE_IDS.has(urlUse) ? urlUse : '')
  }, [urlSignature, urlBudget, urlUse])

  const minimumBudget = useMemo(
    () => generateRecommendations(getPartsSync(), { budget: 0, useCase: 'gaming' }).minimumBudget,
    [],
  )

  const trimmedBudget = budgetInput.trim()
  const numericBudget = Number(trimmedBudget)
  const hasBudgetInput = trimmedBudget !== ''
  const budgetInRange = hasBudgetInput && Number.isFinite(numericBudget) && numericBudget >= 300 && numericBudget <= 20000
  const liveBudget = budgetInRange ? Math.round(numericBudget) : null

  let budgetError = ''
  if (hasBudgetInput) {
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      budgetError = 'Enter a valid budget amount in USD.'
    } else if (numericBudget < 300) {
      budgetError = 'Enter a budget of at least $300 to generate a complete plan.'
    } else if (numericBudget > 20000) {
      budgetError = 'Enter a budget of $20,000 or less.'
    }
  }

  const activeUseCase = useCase ? RECOMMENDATION_USE_CASES.find((item) => item.id === useCase) ?? null : null

  const result = useMemo(() => {
    if (!liveBudget || !activeUseCase) return null
    return generateRecommendations(getPartsSync(), { budget: liveBudget, useCase: activeUseCase.id })
  }, [liveBudget, activeUseCase])

  const builds = result?.builds ?? []

  usePageContext({
    page: 'budget',
    pageLabel: 'Budget finder',
    budget: liveBudget,
    useCase: activeUseCase?.id ?? null,
    useCaseLabel: activeUseCase?.label ?? null,
    planCount: builds.length,
    planTotals: builds.map((build) => ({ name: build.name, total: build.total })),
    minimumBudget: result?.minimumBudget ?? null,
    suggestions: builds.length > 0
      ? [
        `Which of these ${activeUseCase.label.toLowerCase()} plans is best?`,
        'Explain the tradeoffs between these plans',
        'Open my saved build review',
      ]
      : ['What is the cheapest compatible build?', 'What can I build with a $1,200 budget?', 'Review my current build'],
  })

  function syncQuery(nextBudgetInput, nextUse) {
    const numeric = Number(String(nextBudgetInput).trim())
    const budgetParam = Number.isFinite(numeric) && numeric >= 300 && numeric <= 20000 ? String(Math.round(numeric)) : ''
    const useParam = USE_CASE_IDS.has(nextUse) ? nextUse : ''
    const nextSignature = `${budgetParam}|${useParam}`
    if (nextSignature === urlSignature) return
    pendingSignaturesRef.current = [...pendingSignaturesRef.current, nextSignature]
    const next = new URLSearchParams(searchParams)
    if (budgetParam) next.set('budget', budgetParam)
    else next.delete('budget')
    if (useParam) next.set('use', useParam)
    else next.delete('use')
    setSearchParams(next, { replace: true })
  }

  function handleBudgetChange(value) {
    setBudgetInput(value)
    syncQuery(value, useCase)
  }

  function handleUseCaseChange(id) {
    setUseCase(id)
    syncQuery(budgetInput, id)
  }

  function applyBudget(rawBudget) {
    const value = String(rawBudget)
    setBudgetInput(value)
    syncQuery(value, useCase)
  }

  function loadSelectedPlan(build) {
    loadFromArray(build.slotItems.map((item) => item.part))
    setPendingBuild(null)
    navigate('/builder')
  }

  function handleLoadPlan(build) {
    if (selectedParts.length > 0) {
      setPendingBuild(build)
      return
    }
    loadSelectedPlan(build)
  }

  const missingInputs = !hasBudgetInput || !activeUseCase

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Budget finder' }]}
        eyebrow="Budget finder"
        title="A clear plan for every"
        accent="budget."
        description="Enter your own budget and choose a specific workload. FORGE builds complete, compatibility-checked plans from the catalog and updates them live as you adjust either choice."
        meta={(
          <>
            <strong>Compatible plans, explained live</strong>
            Estimated prices from the FORGE catalog. Confirm final pricing before purchase.
          </>
        )}
      />

      <section className="page-section budget-page">
        <div className="page-container">
          <section className="budget-form panel" aria-label="Budget recommendation controls">
            <div className="budget-form__block">
              <label className="field-label" htmlFor="budget-input">Your budget (USD)</label>
              <div className="budget-form__budget-row">
                <div className="budget-form__input-wrap">
                  <span aria-hidden="true">$</span>
                  <input
                    id="budget-input"
                    className="input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={budgetInput}
                    onChange={(event) => handleBudgetChange(sanitizePriceInput(event.target.value, 2))}
                    placeholder="Enter your budget"
                  />
                </div>
                <div className="budget-form__presets" role="group" aria-label="Optional budget presets">
                  {BUDGET_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`budget-preset${liveBudget === preset ? ' is-active' : ''}`}
                      onClick={() => applyBudget(preset)}
                    >
                      {formatUSD(preset)}
                    </button>
                  ))}
                </div>
              </div>
              <p className="budget-form__hint">
                {minimumBudget ? `Complete compatible plans start at about ${formatUSD(minimumBudget)}. Presets only fill the budget field.` : 'Complete compatible plans are generated from the catalog.'}
              </p>
            </div>

            <fieldset className="budget-form__block budget-form__uses">
              <legend className="field-label">What will you use it for?</legend>
              <div className="budget-uses">
                {RECOMMENDATION_USE_CASES.map((item) => {
                  const Icon = USE_CASE_ICONS[item.id] ?? SlidersHorizontal
                  const isChecked = useCase === item.id
                  return (
                    <label key={item.id} className={`budget-use${isChecked ? ' is-active' : ''}`}>
                      <input
                        type="radio"
                        name="use-case"
                        value={item.id}
                        checked={isChecked}
                        onChange={() => handleUseCaseChange(item.id)}
                      />
                      <span className="budget-use__icon"><Icon size={18} aria-hidden="true" /></span>
                      <span className="budget-use__copy">
                        <strong>{item.label}</strong>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {budgetError && <p className="notice notice--error budget-form__error" role="alert">{budgetError}</p>}

            <div className="budget-form__footer">
              <p><Info size={14} aria-hidden="true" /> Plans update live as soon as a valid budget and workload are set. You can edit every part after loading a plan.</p>
              <span className={`budget-live${result && builds.length > 0 ? ' is-ready' : ''}`} role="status" aria-live="polite">
                <span className="budget-live__dot" aria-hidden="true" />
                {result
                  ? builds.length > 0
                    ? `${builds.length} live ${builds.length === 1 ? 'plan' : 'plans'} for ${formatUSD(liveBudget)}`
                    : `No plan fits ${formatUSD(liveBudget)} yet`
                  : budgetError
                    ? 'Fix the budget field to see live plans'
                    : 'Waiting for a budget and workload'}
              </span>
            </div>
          </section>

          {!result && !budgetError && (
            <div className="budget-guidance panel">
              <SlidersHorizontal size={20} aria-hidden="true" />
              <div>
                <h2>Pick your own budget and workload</h2>
                <p>
                  {missingInputs && !hasBudgetInput && !activeUseCase && 'Nothing is pre-selected. Enter a budget above and choose what you will use the PC for, and compatible plans will appear here instantly.'}
                  {missingInputs && !hasBudgetInput && activeUseCase && `Workload set to ${activeUseCase.label}. Enter a budget above to see live plans.`}
                  {missingInputs && hasBudgetInput && !activeUseCase && 'Budget is ready. Choose a workload above to see plans tailored to how you will use the PC.'}
                </p>
              </div>
            </div>
          )}

          {!result && !budgetError && (
            <section className="budget-intro">
              <div className="budget-intro__card">
                <BadgeDollarSign size={20} aria-hidden="true" />
                <h2>How FORGE builds a plan</h2>
                <p>It starts from the cheapest compatible core, then allocates your remaining budget by workload priorities like graphics, CPU cores, memory, and storage.</p>
              </div>
              <div className="budget-intro__card">
                <Sparkles size={20} aria-hidden="true" />
                <h2>Compare strategies</h2>
                <p>Each result shows a value-focused, balanced, and future-room option where the budget allows, with reasons for every selected part.</p>
              </div>
              <div className="budget-intro__card">
                <Info size={20} aria-hidden="true" />
                <h2>Honest limits</h2>
                <p>Checks cover CPU socket, cooler mounting, motherboard form factor, memory generation, and radiator clearance.</p>
              </div>
            </section>
          )}

          {result && (
            <section className="budget-results" aria-live="polite">
              <div className="section-heading budget-results__head">
                <div>
                  <p className="eyebrow">Live plans</p>
                  <h2>{formatUSD(liveBudget)} · {activeUseCase.label}</h2>
                  <p>{activeUseCase.description}</p>
                </div>
                <span className="tag">{builds.length} {builds.length === 1 ? 'plan' : 'plans'} found</span>
              </div>

              {builds.length === 0 ? (
                <div className="budget-empty panel">
                  <h3>No complete plan fits this budget yet</h3>
                  <p>{result.message}</p>
                  <div className="budget-empty__actions">
                    {result.minimumBudget && (
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => applyBudget(Math.ceil(result.minimumBudget))}>
                        Try {formatUSD(Math.ceil(result.minimumBudget))}
                      </button>
                    )}
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => applyBudget(1200)}>
                      Try {formatUSD(1200)}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="budget-plans">
                    {builds.map((build) => (
                      <BuildRecommendationCard
                        key={build.id}
                        build={build}
                        budget={liveBudget}
                        onLoad={handleLoadPlan}
                        ctaLabel="Use this plan in Builder"
                      />
                    ))}
                  </div>
                  <div className="budget-results__note panel">
                    <Info size={16} aria-hidden="true" />
                    <p>
                      These are planning suggestions generated from FORGE catalog parts and prices. They are compatibility-checked
                      but are not verified retail builds, benchmarks, or quotes. Confirm final part dimensions, power needs, and prices before purchasing.
                    </p>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingBuild)}
        title="Replace your current build?"
        description={pendingBuild
          ? `This replaces the ${selectedParts.length} ${selectedParts.length === 1 ? 'part' : 'parts'} in your current saved build with “${pendingBuild.name}” for ${activeUseCase?.label ?? 'your selected workload'} (${formatUSD(pendingBuild.total)} estimated total) and opens it in the PC Builder.`
          : ''}
        confirmLabel="Replace build"
        cancelLabel="Keep my build"
        onConfirm={() => { if (pendingBuild) loadSelectedPlan(pendingBuild) }}
        onCancel={() => setPendingBuild(null)}
      />
    </>
  )
}
