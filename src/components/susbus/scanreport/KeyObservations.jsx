import React from 'react';

const TONE = {
  good: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  bad: 'text-red-600 dark:text-red-400'
};

// Observations read as a definition list: label in the margin, sentence beside
// it, a hairline between. No box inside a box, no tone pill per row.
export default function KeyObservations({ observations = [], actions = [], mode = 'nerd' }) {
  const showSimple = mode === 'simple' || mode === 'both';
  const showNerd = mode === 'nerd' || mode === 'both';

  return (
    <div>
      <h2 className="text-sm font-semibold text-foreground">
        {showSimple && !showNerd ? 'What the scan noticed' : 'Key security observations'}
      </h2>

      <dl className="mt-2 divide-y divide-border border-t border-border">
        {observations.map((o) => (
          <div key={o.label} className="flex flex-col gap-0.5 py-2.5 sm:grid sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className={`font-mono text-[11px] ${TONE[o.tone] || TONE.good}`}>{o.label}</dt>
            <dd className="text-sm leading-relaxed text-foreground">{showSimple ? o.simpleText || o.text : o.text}</dd>
          </div>
        ))}
      </dl>

      {actions.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-semibold text-foreground">
            {showSimple && !showNerd ? 'What would make the score better' : 'Actions that would improve the score'}
          </h3>
          <ul className="mt-2 divide-y divide-border border-t border-border">
            {actions.map((a) => (
              <li key={a.action} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                <span className="text-foreground">{showSimple ? a.simpleAction || a.action : a.action}</span>
                <span className="shrink-0 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{a.points}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}