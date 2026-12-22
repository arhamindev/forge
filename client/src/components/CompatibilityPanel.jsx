import { AlertTriangle, CheckCircle2, CircleAlert, Info, ShieldCheck } from 'lucide-react'
import { BUILD_SLOTS, formatUSD } from '@shared/buildEngine.js'
import './CompatibilityPanel.css'

const severityIcon = {
  error: CircleAlert,
  warning: AlertTriangle,
  info: Info,
}

export default function CompatibilityPanel({ evaluation, showSummary = true, heading = 'Compatibility check', onSlotClick }) {
  const { issues, errors, warnings, infos, missingSlots, complete, compatible, noKnownConflicts, compatibilityStatus, ruleResults, total, items } = evaluation
  const filledCount = BUILD_SLOTS.filter((slot) => Boolean(items[slot.key])).length

  let statusLabel = 'Incomplete build'
  let statusTone = 'neutral'
  if (!noKnownConflicts) {
    statusLabel = 'Known incompatibility'
    statusTone = 'error'
  } else if (compatibilityStatus === 'needs-review') {
    statusLabel = 'Needs verification'
    statusTone = 'warn'
  } else if (complete && compatible) {
    statusLabel = 'Complete & verified'
    statusTone = 'ok'
  }

  return (
    <section className="compat-panel panel" aria-label={heading}>
      {showSummary && (
        <>
          <div className="compat-panel__head">
            <div>
              <p className="compat-panel__kicker"><ShieldCheck size={14} aria-hidden="true" /> {heading}</p>
              <h2>{statusLabel}</h2>
            </div>
            <div className="compat-panel__total">
              <span>Estimated total</span>
              <strong>{formatUSD(total)}</strong>
            </div>
          </div>

          <div className={`compat-panel__meter compat-panel__meter--${statusTone}`}>
            <div className="compat-panel__meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={BUILD_SLOTS.length} aria-valuenow={filledCount} aria-label="Build slots filled">
              <span style={{ width: `${(filledCount / BUILD_SLOTS.length) * 100}%` }} />
            </div>
            <span>{filledCount} of {BUILD_SLOTS.length} slots filled</span>
          </div>
        </>
      )}

      {missingSlots.length > 0 && (
        <div className="compat-panel__missing">
          <p>Still needed:</p>
          <div className="compat-panel__chips">
            {BUILD_SLOTS.filter((slot) => missingSlots.includes(slot.key)).map((slot) => (
              <button key={slot.key} type="button" className="tag" onClick={() => onSlotClick?.(slot.key)}>
                + {slot.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {issues.length > 0 && (
        <ul className="compat-panel__issues">
          {issues.map((issue, index) => {
            const Icon = severityIcon[issue.severity] ?? Info
            return (
              <li key={`${issue.code}-${index}`} className={`compat-issue compat-issue--${issue.severity}`}>
                <Icon size={17} aria-hidden="true" />
                <div>
                  <strong>{issue.title}</strong>
                  <p>{issue.detail}</p>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {ruleResults.length > 0 && (
        <details className="compat-panel__rules">
          <summary>Detailed rule results and evidence</summary>
          <ul>
            {ruleResults.map((rule) => (
              <li key={rule.ruleId}>
                <strong>{rule.ruleId}: {rule.status}</strong>
                <p>{rule.explanation} {rule.technicalReason}</p>
                <p>Evidence: {rule.confidence}</p>
                {rule.missingInformation.length > 0 && <p>Missing: {rule.missingInformation.join(', ')}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {complete && compatible && (
        <p className="compat-panel__ok">
          <CheckCircle2 size={17} aria-hidden="true" />
          All required checks are complete and the selected component sources are SKU-verified.
        </p>
      )}

      {errors.length === 0 && warnings.length === 0 && infos.length === 0 && complete && (
        <p className="compat-panel__foot">Checks cover CPU socket, cooler mounting, motherboard form factor, memory generation, and radiator clearance.</p>
      )}
    </section>
  )
}
