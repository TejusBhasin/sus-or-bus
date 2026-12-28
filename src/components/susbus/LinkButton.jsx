import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

const tones = {
  default: 'border-border bg-card/60 hover:bg-secondary/60',
  sus: 'border-red-500/30 bg-red-500/5 hover:bg-red-500/10',
  bus: 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10'
};

const iconTones = {
  default: 'text-muted-foreground',
  sus: 'text-red-500 dark:text-red-400',
  bus: 'text-emerald-500 dark:text-emerald-400'
};

export default function LinkButton({ to, icon: Icon, label, sub, tone = 'default' }) {
  return (
    <Link
      to={to}
      className={cn(
        'flex items-center gap-4 w-full min-h-16 px-4 py-3 rounded-xl border backdrop-blur transition-colors',
        tones[tone] || tones.default
      )}
    >
      <span className="shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-lg bg-background/70 border border-border">
        <Icon className={cn('w-5 h-5', iconTones[tone] || iconTones.default)} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight">{label}</span>
        {sub && <span className="block mt-1 text-xs text-muted-foreground leading-snug">{sub}</span>}
      </span>
    </Link>
  );
}