import React from 'react';
import { Lock, Globe } from 'lucide-react';

// Every backend function in the app, with what it does and who may call it.
const FUNCTIONS = [
  {
    name: 'developerApi',
    access: 'yeskey',
    purpose:
      'The public API. status, create and regenerate a yeskey from your account session, then usage and scan (url, text or email). Counts against your 1000-a-month quota.'
  },
  {
    name: 'analyzeContent',
    access: 'yeskey',
    purpose: 'The scanner behind everything. Accepts inputType url, text, email, html, code, terms, document or image and returns a verdict, score and findings.'
  },
  {
    name: 'findAlternatives',
    access: 'app',
    purpose: 'Safer alternatives for a site that scored SUS. Used by the report page.'
  },
  {
    name: 'extensionConfig',
    access: 'app',
    purpose:
      'Returns the trusted-domain list, cache settings and the announcement, for the browser extension and for the site popup.'
  },
  {
    name: 'saveExtensionConfig',
    access: 'app',
    purpose: 'Owner-only: writes the extension configuration from the datasets.'
  },
  {
    name: 'stressTest',
    access: 'app',
    purpose: 'Diagnostic sweep of the scan engine over a domain list. Owner tool, never public.'
  },
  {
    name: 'submitScore',
    access: 'app',
    purpose: 'Adds a finished quiz run to the leaderboard.'
  },
  {
    name: 'registerAccount / loginAccount / setAccountPassword',
    access: 'app',
    purpose: 'Accounts for the browser extension, separate from app sign-in.'
  },
  {
    name: 'linkProvider / accountLists / recoveryCode / platformSignIn',
    access: 'app',
    purpose: 'Extension account linking, whitelist and blacklist sync, recovery codes and provider sign-in.'
  }
];

const BADGE = {
  yeskey: { label: 'yeskey', icon: Globe, className: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400' },
  app: { label: 'app only', icon: Lock, className: 'border-border text-muted-foreground' }
};

export default function FunctionList() {
  return (
    <div className="rounded-2xl border border-border overflow-hidden">
      <div className="divide-y divide-border">
        {FUNCTIONS.map((fn) => {
          const badge = BADGE[fn.access] || BADGE.app;
          const Icon = badge.icon;
          return (
            <div key={fn.name} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4">
              <div className="flex items-center gap-2 sm:w-72 sm:shrink-0">
                <span className="font-mono text-sm text-foreground break-all">{fn.name}</span>
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${badge.className}`}>
                  <Icon className="w-3 h-3" />
                  {badge.label}
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">{fn.purpose}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}