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
  good: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  bad: 'text-red-600 dark:text-red-400'
};

// One finding is a row in a list, not a card: the rule between rows does the
// separating, and the severity is a word in the margin rather than a stripe.
export default function FindingCard({
  level, category, title, simpleTitle, summary, simpleSummary, impact, delta, running,
  evidence, whyItMatters, simpleWhy, recommendation, simpleRecommendation, source, mode = 'nerd'
}) {
  const tone = LEVEL[level] || LEVEL.good;
  const d = delta !== undefined ? delta : -(impact || 0);
  const pts = `${d > 0 ? '+' : ''}${d} pts${running !== undefined ? ` → ${running}` : ''}`;
  const showSimple = mode === 'simple' || mode === 'both';
  const showNerd = mode === 'nerd' || mode === 'both';

  const heading = showSimple ? simpleTitle || title : title;
  const body = showSimple ? simpleSummary || summary : summary;
  const why = showSimple ? simpleWhy || (showNerd ? '' : whyItMatters) : whyItMatters;
  const fix = showSimple ? simpleRecommendation : recommendation;

  return (
    <div className="border-b border-border pb-4 last:border-b-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2 font-mono text-[11px]">
          <span className={tone}>{level}</span>
          <span className="text-muted-foreground">{CATEGORY[category] || category}</span>
          {source && showNerd && <span className="text-muted-foreground/70">{source}</span>}
        </div>
        <span className={`shrink-0 font-mono text-[11px] ${d < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
          {pts}
        </span>
      </div>

      <h3 className="mt-1 font-semibold text-foreground">
        {mode === 'both' && <span className="mr-2 font-mono text-[11px] font-normal text-muted-foreground">simple</span>}
        {heading}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
      {why && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Why it matters: </span>
          {why}
        </p>
      )}
      {fix && (
        <p className="mt-1 text-[13px] leading-relaxed text-emerald-700 dark:text-emerald-400">
          <span className="font-medium">Fix: </span>
          {fix}
        </p>
      )}

      {showNerd && (
        <div className={showSimple ? 'mt-3 border-t border-border pt-2' : ''}>
          {showSimple && <span className="font-mono text-[11px] text-muted-foreground">nerd</span>}
          {evidence && (
            <p className={`font-mono text-[11px] leading-relaxed text-muted-foreground break-words ${showSimple ? 'mt-1' : 'mt-2'}`}>
              {evidence}
            </p>
          )}
          {showSimple && whyItMatters && (
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Why it matters: </span>
              {whyItMatters}
            </p>
          )}
          {showSimple && recommendation && (
            <p className="mt-1 text-[13px] leading-relaxed text-emerald-700 dark:text-emerald-400">
              <span className="font-medium">Fix: </span>
              {recommendation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}