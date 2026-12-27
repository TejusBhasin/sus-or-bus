import React from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

const severityStyles = {
  good: { icon: CheckCircle2, iconColor: 'text-emerald-500 dark:text-emerald-400' },
  warning: { icon: AlertTriangle, iconColor: 'text-amber-500 dark:text-amber-400' },
  bad: { icon: XCircle, iconColor: 'text-red-500 dark:text-red-400' }
};

// A finding row: severity glyph, title, prose. No tinted panel, no category
// pill, no icon chip — the glyph is the only colour on the row.
export default function PointCard({ point, mode = 'nerd' }) {
  const s = severityStyles[point.severity] || severityStyles.warning;
  const SevIcon = s.icon;

  const tech = point.description;
  const simple = point.simple_description || point.description;

  const showSimple = mode === 'simple' || mode === 'both';
  const showTech = mode === 'nerd' || mode === 'both';

  return (
    <div className="border-b border-border pb-4 last:border-b-0 last:pb-0">
      <div className="flex items-start gap-2.5">
        <SevIcon className={cn('mt-1 h-4 w-4 shrink-0', s.iconColor)} />
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-foreground">
            {mode === 'simple' && point.simple_title ? point.simple_title : point.title}
            <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">{point.category}</span>
          </h4>

          {showSimple && simple && (
            <p className="mt-1 text-sm leading-relaxed text-foreground/90">
              {showTech && <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">simple</span>}
              {simple}
            </p>
          )}

          {showTech && tech && tech !== simple && (
            <p className={cn('mt-1 text-sm leading-relaxed', showSimple ? 'text-muted-foreground' : 'text-foreground/90')}>
              {showSimple && <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">nerd</span>}
              {tech}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}