import React from 'react';

const BOXES = [
  ['good', 'good', 'text-emerald-600 dark:text-emerald-400'],
  ['warning', 'warning', 'text-amber-600 dark:text-amber-400'],
  ['bad', 'bad', 'text-red-600 dark:text-red-400']
];

// Three counts on one ruled strip, the way a printed report would set them,
// rather than three tinted stat cards.
export default function CountBoxes({ counts = {}, score }) {
  const filled = Math.round(score / 2);
  return (
    <div>
      <div className="grid grid-cols-3 divide-x divide-border border-y border-border">
        {BOXES.map(([key, label, color]) => (
          <div key={key} className="px-3 py-3 text-center">
            <div className={`font-mono text-2xl font-semibold ${color}`}>{counts[key] || 0}</div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        good = a verified safety indicator · warning = needs attention · bad = a serious risk
      </p>
      <div className="mt-3 flex gap-[3px]" aria-hidden="true">
        {Array.from({ length: 50 }).map((_, i) => (
          <span key={i} className={`h-2 flex-1 ${i < filled ? 'bg-emerald-500' : 'bg-secondary'}`} />
        ))}
      </div>
    </div>
  );
}