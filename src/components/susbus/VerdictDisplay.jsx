import React from 'react';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/lib/i18n';

// The verdict is set as type, not as a glowing badge. No text shadow, no halo.
export default function VerdictDisplay({ verdict }) {
  const { t } = useLanguage();
  const isBus = verdict === 'bus';
  return (
    <div className="flex flex-col items-center text-center select-none sm:items-start sm:text-left">
      <div
        className={cn(
          'text-6xl sm:text-7xl font-black tracking-tighter leading-none',
          isBus ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
        )}
      >
        {isBus ? 'BUS' : 'SUS'}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{isBus ? t('v_bus') : t('v_sus')}</p>
      <p
        className={cn(
          'mt-1 font-mono text-xs',
          isBus ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
        )}
      >
        {t('final_verdict')}: {isBus ? t('verdict_valid') : t('verdict_not_valid')}
      </p>
    </div>
  );
}