import { Link } from 'react-router-dom'
import { ArrowUpRight, Gamepad2, LockKeyhole, Wrench } from 'lucide-react'
import { useBuild } from '../context/BuildContext.jsx'
import PageHeader from './PageHeader.jsx'
import './GamesGate.css'

export default function GamesGate({ children }) {
  const { selectedParts, evaluation } = useBuild()
  if (evaluation.complete) return children

  const partCount = selectedParts?.length ?? 0
  const hasParts = partCount > 0

  return (
    <>
      <PageHeader
        compact
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Games & software' }]}
        eyebrow="Games & software"
        title="Create a build to unlock"
        accent="Games & software."
        description="Games & Software compares your PC build with planning targets for specific games and applications. Build your PC first, then check how it is expected to perform."
      />
      <section className="page-section games-page">
        <div className="page-container">
          <div className="games-lock panel">
            <span className="games-lock__icon" aria-hidden="true">
              <LockKeyhole size={24} />
            </span>
            <p className="games-lock__eyebrow"><Gamepad2 size={14} aria-hidden="true" /> Build required</p>
            <h2>{hasParts ? `Your build is ${partCount} of 8 parts` : 'You have not created a PC build yet'}</h2>
            <p className="games-lock__copy">
              {hasParts
                ? 'Finish the remaining slots in the PC Builder to unlock game and software fit checks for your selected components.'
                : 'Games & software is available once you have a PC build. Add your components in the PC Builder to see how your build compares with game and application planning targets.'}
            </p>
            <div className="games-lock__actions">
              <Link className="btn btn--primary" to="/builder">
                <Wrench size={16} aria-hidden="true" /> Open PC Builder
              </Link>
              <Link className="btn btn--secondary" to="/builds">
                Browse sample builds <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <p className="games-lock__hint">
              Your build saves automatically in this browser. Games & software unlocks as soon as all eight slots are filled.
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
