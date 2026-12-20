import { ArrowUpRight, CheckCircle2, ClipboardList, Cpu, Gauge, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import './HowItWorks.css'

const steps = [
  {
    title: 'Build your PC',
    description: 'Open the PC Builder to view and manage your build in one place: add, swap, or remove selected components in each slot and track your estimated total as you go.',
    icon: Target,
    note: 'Your build saves automatically in this browser.',
  },
  {
    title: 'Choose your components',
    description: 'Browse eight component categories with search, filters, and sorting, or load a complete plan to get started quickly.',
    icon: Cpu,
    note: '80 parts across processors, graphics, motherboards, memory, storage, power supplies, cases, and coolers.',
  },
  {
    title: 'Check compatibility',
    description: 'The PC Builder checks whether your selected components work together — CPU and motherboard socket, cooler mounting, case form factor support, memory generation, and radiator clearance.',
    icon: CheckCircle2,
    note: 'Checks cover socket, mounting, form factor, memory generation, and radiator clearance. GPU length, cooler height, and power draw are not calculated.',
  },
  {
    title: 'See game & software fit',
    description: 'After you create a build, open Games & Software to check its expected fit for specific games and applications using CPU cores, GPU memory, RAM, and storage targets.',
    icon: Gauge,
    note: 'Suitability is an estimate from spec-based scores, not benchmark or frame-rate data.',
  },
  {
    title: 'Review and iterate',
    description: 'Review your selected components and estimated total, compare compatible plans, update any part, and add the finished build to your cart when you are ready.',
    icon: ClipboardList,
    note: 'Builds auto-save locally in your browser.',
  },
]

export default function HowItWorks() {
  return (
    <section className="how-it-works" id="how-it-works" aria-labelledby="how-it-works-title">
      <div className="how-it-works__inner">
        <header className="how-it-works__heading">
          <p className="how-it-works__eyebrow">Your first build, made clearer</p>
          <h2 className="how-it-works__title" id="how-it-works-title">How it works</h2>
          <p className="how-it-works__intro">
            A simple guide to planning a PC, one decision at a time.
          </p>
        </header>

        <p className="how-it-works__status">
          <span aria-hidden="true" /> The PC Builder, Budget finder, and compatibility checks all run on the same FORGE catalog and build rules.
        </p>

        <ol className="how-steps">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <li className="how-step" key={step.title}>
                <div className="how-step__marker" aria-hidden="true">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                </div>
                <div className="how-step__card">
                  <span className="how-step__icon" aria-hidden="true"><Icon size={20} strokeWidth={1.8} /></span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                  <span className="how-step__note">{step.note}</span>
                </div>
              </li>
            )
          })}
        </ol>

        <div className="how-it-works__cta-row">
          <div>
            <h3>Ready to start building?</h3>
            <p>Open the PC Builder to pick parts, or ask the FORGE Agent in the corner for help.</p>
          </div>
          <Link className="how-it-works__cta" to="/builder">
            Open PC Builder <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}
