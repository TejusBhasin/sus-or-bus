import React from 'react';
import { MAX_SCORE } from '@/components/game/gameData';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function PrizeScreen({ mode, score, time, onContinue }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-6 text-center">
        <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-amber-600 dark:text-amber-400">
          Prize pile
        </p>
        <p className="mt-1 text-7xl font-black tracking-tighter leading-none">{mode.pile}</p>
        <p className="mt-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">{mode.name} mode</p>

        <div className="mt-5 flex items-center justify-center gap-6 font-mono text-sm">
          <span>
            {score}
            <span className="text-muted-foreground"> / {MAX_SCORE}</span>
          </span>
          <span className="text-muted-foreground">{fmt(time)}</span>
        </div>

        <p className="mt-6 text-sm leading-relaxed">Present this screen for a prize at the Sus Or Bus booth.</p>
      </div>

      <button
        onClick={onContinue}
        className="mt-auto pt-0 w-full min-h-12 rounded-xl bg-primary text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Add your score to the leaderboard
      </button>
    </div>
  );
}