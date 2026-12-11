import React from 'react';
import { ShieldAlert, ShieldCheck, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function RoundCard({ question, step, verdict, reasonId, onVerdict, onReason, onNext }) {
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
          <div key={label} className="flex gap-3 px-3 py-2.5">
            <span className="w-28 shrink-0 pt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
            <span className="text-xs leading-snug">{value}</span>
          </div>
        ))}
      </div>

      {step === 'verdict' && (
        <>
          <p className="mt-5 text-xs uppercase tracking-[0.2em] text-muted-foreground">Your call</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button
              onClick={() => onVerdict('sus')}
              className="flex flex-col items-center justify-center gap-1 min-h-20 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/15 transition-colors"
            >
              <ShieldAlert className="w-5 h-5 text-red-500 dark:text-red-400" />
              <span className="text-base font-black tracking-tight">SUS</span>
            </button>
            <button
              onClick={() => onVerdict('bus')}
              className="flex flex-col items-center justify-center gap-1 min-h-20 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15 transition-colors"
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

          <p className="mt-4 text-xs uppercase tracking-[0.2em] text-muted-foreground">Why?</p>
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
                    'flex items-start gap-2 w-full text-left rounded-lg border px-3 py-2.5 text-xs leading-snug transition-colors',
                    chosen && right && 'border-emerald-500/60 bg-emerald-500/10',
                    chosen && !right && 'border-red-500/60 bg-red-500/10',
                    !chosen && reasonId && right && 'border-emerald-500/40 bg-emerald-500/5',
                    !reasonId && 'border-border bg-background/40 hover:bg-secondary/60'
                  )}
                >
                  {chosen && (right ? <Check className="w-4 h-4 shrink-0 mt-px text-emerald-500" /> : <X className="w-4 h-4 shrink-0 mt-px text-red-500" />)}
                  <span>{reason.text}</span>
                </button>
              );
            })}
          </div>

          {reasonId && (
            <>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{question.explain}</p>
              <button
                onClick={onNext}
                className="mt-4 w-full min-h-11 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                Next
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}