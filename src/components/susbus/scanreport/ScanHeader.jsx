import React from 'react';
import { Link } from 'react-router-dom';

const CHIPS = [
  ['staticHtml', 'Static HTML'],
  ['securityHeaders', 'Security headers'],
  ['redirects', 'Redirects'],
  ['trackers', 'Trackers'],
  ['privacyPolicy', 'Privacy policy'],
  ['termsOfService', 'Terms of service'],
  ['browserBehavior', 'Browser behaviour']
];

function stateOf(state) {
  if (state === 'completed') return ['text-emerald-600 dark:text-emerald-400', '✓', 'done'];
  if (state === 'not_found' || state === 'unreachable') return ['text-amber-600 dark:text-amber-400', '⚠', state.replace('_', ' ')];
  return ['text-muted-foreground', '·', state || 'n/a'];
}

// The coverage list is a footnote to the verdict, so it is set like one: small,
// monospaced, in a single line of text. It is not a row of status badges.
export default function ScanHeader({ report, scan, onCopy }) {
  const isBus = report.verdict === 'bus';
  const checked = scan.checkedAt ? new Date(scan.checkedAt).toLocaleString() : '';
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className={`text-5xl sm:text-6xl font-black tracking-tighter ${isBus ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
            {isBus ? 'BUS' : 'SUS'}
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">automated heuristic scan</p>
        </div>
        <div className="flex items-center gap-4">
          <span className={`text-5xl sm:text-6xl font-black leading-none ${isBus ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
            {Math.round(report.score)}
          </span>
          <div className="flex flex-col gap-1.5">
            <button onClick={onCopy} className="text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
              copy result
            </button>
            <Link to="/" className="text-sm font-medium text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground">
              new scan
            </Link>
          </div>
        </div>
      </div>

      <p className="mt-3 font-mono text-[11px] text-muted-foreground break-all">
        {scan.url} · {checked} · HTTP {scan.status}
      </p>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
        {CHIPS.map(([key, label]) => {
          const [tone, glyph, text] = stateOf(scan.coverage?.[key]);
          return (
            <span key={key} className="text-muted-foreground">
              {label} <span className={tone}>{glyph} {text}</span>
            </span>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">Absence of findings is never a guarantee of safety.</p>
    </div>
  );
}