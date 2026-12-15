import React from 'react';
import { format } from 'date-fns';
import RiskVectors from './RiskVectors';
import KeyObservations from './KeyObservations';
import ScoreLedger from './ScoreLedger';
import TechnicalDetails from './TechnicalDetails';
import NerdEvidence from './NerdEvidence';

const CHIPS = [
  ['staticHtml', 'Static HTML'],
  ['securityHeaders', 'Security Headers'],
  ['redirects', 'Redirect Inspection'],
  ['trackers', 'Tracker Detection'],
  ['privacyPolicy', 'Privacy Policy'],
  ['termsOfService', 'Terms of Service'],
  ['browserBehavior', 'Browser Behavior'],
  ['tlsCertificate', 'TLS Certificate'],
  ['certificateLog', 'Certificate Log'],
  ['domainRegistry', 'Domain Registry'],
  ['reviews', 'Independent Reviews']
];

function chip(state) {
  if (state === 'completed') return ['border-emerald-500/40 text-emerald-600 dark:text-emerald-400', '✓', 'completed'];
  if (state === 'blocked') return ['border-amber-500/40 text-amber-600 dark:text-amber-400', '⛔', 'blocked by the site'];
  if (state === 'not_found' || state === 'unreachable') return ['border-amber-500/40 text-amber-600 dark:text-amber-400', '⚠', state.replace('_', ' ')];
  return ['border-border text-muted-foreground', '○', state || 'unavailable'];
}

const card = 'rounded-2xl border border-border bg-card/60 p-5';

export default function ScanExtras({ scan, score, verdict, mode = 'nerd' }) {
  const checked = scan.checkedAt ? format(new Date(scan.checkedAt), 'MMM d, yyyy • h:mm a') : '';
  const limited = scan.coverage?.staticHtml === 'blocked';
  return (
    <div className="space-y-6 mb-6">
      <div className={card}>
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">Scan coverage</p>
        <p className="mt-2 text-sm text-muted-foreground break-all">{scan.url} • {checked} • HTTP {scan.status}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {CHIPS.map(([key, label]) => {
            const [cls, icon, text] = chip(scan.coverage?.[key]);
            return <span key={key} className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${cls}`}>{icon} {label}: {text}</span>;
          })}
        </div>
        {limited && (
          <p className="mt-3 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
            This site refused automated visitors, so its page content could not be read. The verdict rests on the
            address, the connection and the response headers only.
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