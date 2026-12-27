import React from 'react';
import { format } from 'date-fns';
import RiskVectors from './RiskVectors';
import KeyObservations from './KeyObservations';
import ScoreLedger from './ScoreLedger';
import TechnicalDetails from './TechnicalDetails';
import NerdEvidence from './NerdEvidence';

const CHIPS = [
  ['staticHtml', 'Static HTML'],
  ['securityHeaders', 'Security headers'],
  ['redirects', 'Redirects'],
  ['trackers', 'Trackers'],
  ['privacyPolicy', 'Privacy policy'],
  ['termsOfService', 'Terms of service'],
  ['browserBehavior', 'Browser behaviour'],
  ['tlsCertificate', 'TLS certificate'],
  ['certificateLog', 'Certificate log'],
  ['domainRegistry', 'Domain registry'],
  ['reviews', 'Independent reviews']
];

function stateOf(state) {
  if (state === 'completed') return ['text-emerald-600 dark:text-emerald-400', '✓', 'done'];
  if (state === 'blocked') return ['text-amber-600 dark:text-amber-400', '⚠', 'blocked by the site'];
  if (state === 'not_found' || state === 'unreachable') return ['text-amber-600 dark:text-amber-400', '⚠', state.replace('_', ' ')];
  return ['text-muted-foreground', '·', state || 'n/a'];
}

const section = 'border-t border-border pt-5';

export default function ScanExtras({ scan, score, verdict, mode = 'nerd' }) {
  const checked = scan.checkedAt ? format(new Date(scan.checkedAt), 'MMM d, yyyy · h:mm a') : '';
  const limited = scan.coverage?.staticHtml === 'blocked';
  return (
    <div className="space-y-6 mb-6">
      <div className={section}>
        <h2 className="text-sm font-semibold text-foreground">Scan coverage</h2>
        <p className="mt-1 font-mono text-[11px] text-muted-foreground break-all">
          {scan.url} · {checked} · HTTP {scan.status}
        </p>
        <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {CHIPS.map(([key, label]) => {
            const [tone, glyph, text] = stateOf(scan.coverage?.[key]);
            return (
              <li key={key} className="flex items-baseline justify-between gap-3 font-mono text-[11px]">
                <span className="text-muted-foreground">{label}</span>
                <span className={tone}>{glyph} {text}</span>
              </li>
            );
          })}
        </ul>
        {limited && (
          <p className="mt-3 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
            This site refused automated visitors, so its page content could not be read. The verdict rests on the address, the
            connection and the response headers only.
          </p>
        )}
      </div>
      <RiskVectors vectors={scan.vectors} confidence={scan.confidence} />
      <KeyObservations observations={scan.observations} actions={scan.actions} mode={mode} />
      {scan.findings?.length > 0 && (
        <ScoreLedger findings={scan.findings} score={score} verdict={verdict} mode={mode} />
      )}
      {mode !== 'simple' && <NerdEvidence scan={scan} />}
      <TechnicalDetails headers={scan.headers} chain={scan.chain} trust={scan.trust} />
    </div>
  );
}