import React from 'react';

const CATEGORY = {
  security: 'Security',
  reputation: 'Reputation & Domain',
  content: 'Content',
  policy: 'Policies & Terms',
  privacy: 'Privacy',
  code: 'Code'
};

const LEVEL = {
  good: { text: 'text-emerald-600 dark:text-emerald-400', border: 'border-l-emerald-500' },
  warning: { text: 'text-amber-600 dark:text-amber-400', border: 'border-l-amber-500' },
  bad: { text: 'text-red-600 dark:text-red-400', border: 'border-l-red-500' }
};

const TAG = {
  simple: 'text-xs uppercase tracking-wider font-mono text-emerald-600 dark:text-emerald-400/70',
  nerd: 'text-xs uppercase tracking-wider font-mono text-indigo-600 dark:text-indigo-400/70'
};

export default function FindingCard({
  level, category, title, simpleTitle, summary, simpleSummary, impact, delta, running,
  evidence, whyItMatters, simpleWhy, recommendation, simpleRecommendation, source, mode = 'nerd'
}) {
  const style = LEVEL[level] || LEVEL.good;
  const d = delta !== undefined ? delta : -(impact || 0);
  const pts = `${d > 0 ? '+' : ''}${d} pts${running !== undefined ? ` → ${running}` : ''}`;
  const showSimple = mode === 'simple' || mode === 'both';
  const showNerd = mode === 'nerd' || mode === 'both';

  const heading = showSimple ? simpleTitle || title : title;
  const body = showSimple ? simpleSummary || summary : summary;
  const why = showSimple ? simpleWhy || (showNerd ? '' : whyItMatters) : whyItMatters;
  const fix = showSimple ? simpleRecommendation : recommendation;

  return (
    <div className={`rounded-lg border border-border border-l-4 ${style.border} bg-card p-4`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-bold uppercase tracking-wider ${style.text}`}>{level}</span>
          <span className="rounded border border-border px-2 py-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            {CATEGORY[category] || category}
          </span>
          {source && showNerd && <span className="text-[11px] uppercase tracking-wider text-muted-foreground/70">· {source}</span>}
        </div>
        <span className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${d < 0 ? 'bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'}`}>
          {pts}
        </span>
      </div>

      <h3 className="mt-2 font-bold text-foreground">
        {mode === 'both' && <span className={`mr-2 ${TAG.simple}`}>simple</span>}
        {heading}
      </h3>
      <p className="mt-1 text-sm text-foreground/90">{body}</p>
      {why && (
        <p className="mt-2 text-xs leading-relaxed text-foreground/70">
          <span className="font-bold text-foreground">Why it matters:</span> {why}
        </p>
      )}
      {fix && (
        <p className="mt-1.5 text-xs leading-relaxed text-emerald-700 dark:text-emerald-400">
          <span className="font-bold">Fix:</span> {fix}
        </p>
      )}

      {showNerd && (
        <div className={showSimple ? 'mt-3 border-t border-border pt-2' : ''}>
          {showSimple && <span className={TAG.nerd}>nerd</span>}
          {evidence && (
            <p className={`font-mono text-xs leading-relaxed text-muted-foreground break-words ${showSimple ? 'mt-1' : 'mt-2'}`}>
              {evidence}
            </p>
          )}
          {showSimple && whyItMatters && (
            <p className="mt-2 text-xs leading-relaxed text-foreground/70">
              <span className="font-bold text-foreground">Why it matters:</span> {whyItMatters}
            </p>
          )}
          {showSimple && recommendation && (
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-700 dark:text-emerald-400">
              <span className="font-bold">Fix:</span> {recommendation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}