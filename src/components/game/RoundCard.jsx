import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TERM_HELP } from '@/components/game/gameData';

export default function RoundCard({ question, step, verdict, reasonId, isLast, onVerdict, onReason, onNext }) {
  const [openHelp, setOpenHelp] = useState(null);
  const verdictOk = verdict === question.verdict;

  return (
    <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-sm">{question.host}</span>
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
          {question.difficulty}
        </span>
      </div>

      <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-background/40">
        {question.facts.map(([label, value]) => (
          <div key={label} className="px-3 py-2.5">
            <div className="flex gap-3">
              <span className="flex w-28 shrink-0 items-start gap-1 pt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <span className="leading-tight">{label}</span>
                {TERM_HELP[label] && (
                  <button
                    type="button"
                    aria-label={`What ${label} means`}
                    aria-expanded={openHelp === label}
                    onClick={() => setOpenHelp(openHelp === label ? null : label)}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-[10px] font-bold leading-none text-muted-foreground transition-colors hover:text-foreground"
                  >
                    i
                  </button>
                )}
              </span>
              <span className="text-xs leading-snug">{value}</span>
            </div>
            {openHelp === label && (
              <p className="mt-2 rounded-lg border border-border bg-secondary/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                {TERM_HELP[label]}
              </p>
            )}
          </div>
        ))}
      </div>

      {step === 'verdict' && (
        <>
          <p className="mt-5 text-xs uppercase tracking-[0.2em] text-muted-foreground">Your call</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button
              onClick={() => onVerdict('sus')}
              className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-red-500/40 bg-red-500/10 transition-colors hover:bg-red-500/15"
            >
              <ShieldAlert className="w-5 h-5 text-red-500 dark:text-red-400" />
              <span className="text-base font-black tracking-tight">SUS</span>
            </button>
            <button
              onClick={() => onVerdict('bus')}
              className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 transition-colors hover:bg-emerald-500/15"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
              <span className="text-base font-black tracking-tight">BUS</span>
            </button>
          </div>
        </>
      )}

      {step === 'reason' && (
        <>
          <div
            className={cn(
              'mt-5 rounded-lg px-3 py-2 text-xs font-medium',
              verdictOk
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-red-500/10 text-red-600 dark:text-red-400'
            )}
          >
            You called it {verdict.toUpperCase()}: {verdictOk ? 'correct' : `it was ${question.verdict.toUpperCase()}`}
          </div>

          <p className="mt-4 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Why? <span className="normal-case tracking-normal text-muted-foreground/70">(select one to continue)</span>
          </p>
          <div className="mt-2 space-y-2">
            {question.reasons.map((reason) => {
              const chosen = reasonId === reason.id;
              const right = reason.id === question.correctReason;
              return (
                <button
                  key={reason.id}
                  onClick={() => onReason(reason.id)}
                  disabled={!!reasonId}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-lg border px-3 py-2.5 text-left text-xs leading-snug transition-colors',
                    chosen && right && 'border-emerald-500/60 bg-emerald-500/10',
                    chosen && !right && 'border-red-500/60 bg-red-500/10',
                    !chosen && reasonId && right && 'border-emerald-500/40 bg-emerald-500/5',
                    !reasonId && 'border-border bg-background/40 hover:bg-secondary/60'
                  )}
                >
                  {chosen &&
                    (right ? (
                      <Check className="mt-px h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <X className="mt-px h-4 w-4 shrink-0 text-red-500" />
                    ))}
                  <span>{reason.text}</span>
                </button>
              );
            })}
          </div>

          {reasonId && (
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{question.explain}</p>
          )}

          <button
            onClick={onNext}
            disabled={!reasonId}
            className="mt-4 min-h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
          >
            {isLast ? 'See your score' : 'Next round'}
          </button>
        </>
      )}
    </div>
  );
}