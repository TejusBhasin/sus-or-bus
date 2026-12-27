import React from 'react';

const ROWS = [
  { key: 'transport', label: 'Transport & TLS' },
  { key: 'content', label: 'Content & scripts' },
  { key: 'telemetry', label: 'Telemetry surface' },
  { key: 'governance', label: 'Legal governance' }
];

function barColor(score) {
  if (score >= 70) return 'bg-emerald-500';
  if (score >= 40) return 'bg-amber-500';
  return 'bg-red-500';
}

export default function RiskVectors({ vectors, confidence }) {
  return (
    <div className="border-t border-border pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Risk vectors</h2>
        <span className="font-mono text-[11px] text-muted-foreground">confidence {confidence}%</span>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {ROWS.map(({ key, label }) => {
          const v = vectors?.[key];
          if (!v) return null;
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono text-xs text-foreground">{v.score}%</span>
              </div>
              <div className="mt-1.5 h-1 bg-secondary">
                <div className={`h-full ${barColor(v.score)}`} style={{ width: `${v.score}%` }} />
              </div>
              <div className="mt-1 font-mono text-[11px] text-muted-foreground">{v.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}