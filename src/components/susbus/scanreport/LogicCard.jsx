import React from 'react';
import { Check, X, Scale } from 'lucide-react';

function tone(score) {
  if (score >= 90) return { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' };
  if (score >= 75) return { bar: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400' };
  if (score >= 50) return { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' };
  return { bar: 'bg-red-500', text: 'text-red-600 dark:text-red-400' };
}

export default function LogicCard({ logic }) {
  if (!logic || !logic.checks?.length) return null;
  const colors = tone(logic.score);
  const failed = logic.checks.filter((c) => c.status === 'fail');

  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Scale className="w-3.5 h-3.5" />
          Logic factor
        </span>
        <span>{logic.checked} claims cross-checked</span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <span className={`text-2xl font-black tabular-nums ${colors.text}`}>{logic.score}%</span>
        <div className="flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
            <div className={`h-full ${colors.bar}`} style={{ width: `${logic.score}%` }} />
          </div>
          <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{logic.label}</p>
        </div>
      </div>

      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
        {failed.length === 0
          ? 'Nothing on this page contradicts itself: the claims it makes fit what the scan actually observed.'
          : `${failed.length} claim${failed.length === 1 ? '' : 's'} on this page contradict what the scan observed.`}
      </p>

      <ul className="mt-3 space-y-2">
        {logic.checks.map((c) => {
          const bad = c.status === 'fail';
          return (
            <li key={c.id} className="flex gap-2 text-sm">
              <span className={`mt-0.5 shrink-0 ${bad ? 'text-red-500 dark:text-red-400' : 'text-emerald-500 dark:text-emerald-400'}`}>
                {bad ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
              </span>
              <div>
                <p className={`font-semibold ${bad ? 'text-foreground' : 'text-muted-foreground'}`}>{c.label}</p>
                <p className="text-muted-foreground leading-relaxed">{bad ? c.detail : c.simple}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}