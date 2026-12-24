import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Trophy, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { invoke } from '@/lib/backend';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// One sentence per refusal the score endpoint can give.
function messageFor(reason) {
  if (reason === 'name_rejected' || reason === 'name_length' || reason === 'name_characters') {
    return 'That name cannot go on the board. Try another.';
  }
  if (reason === 'Score rejected') {
    return 'That score could not be verified for the time it took. Play another round.';
  }
  if (reason === 'play_token_required' || reason === 'play_token_invalid') {
    return 'This run has no score token. Play another round to post a score.';
  }
  if (reason === 'play_token_used') {
    return 'This run is already on the board.';
  }
  if (reason === 'too_many_scores' || reason === 'too_many_starts') {
    return 'Too many scores from this network. Try again later.';
  }
  return 'Could not save your score. Try again.';
}

export default function Leaderboard({ score, correct, time, mode, playToken }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mine, setMine] = useState(null);

  const load = async () => {
    // Filtered on the server: at a busy fair one mode can fill fifty rows on
    // its own, which would leave the other two boards empty.
    const page = await base44.entities.GameScore.filter({ mode }, { sort: '-score', limit: 50 });
    const items = (page.items || page)
      .sort((a, b) => b.score - a.score || (a.time ?? 9999) - (b.time ?? 9999))
      .slice(0, 10);
    setRows(items);
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    load();
  }, [mode]);

  const submit = async () => {
    if (sending || !name.trim()) return;
    setError('');
    setSending(true);
    try {
      const res = await invoke('submitScore', { name, score, correct, time, mode, playToken });
      if (res.data?.error) {
        setError(messageFor(res.data.error));
        return;
      }
      setMine(res.data.id);
      await load();
    } catch (e) {
      setError(messageFor(e?.response?.data?.error));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-8">
      {mine ? (
        <p className="text-center text-xs text-emerald-600 dark:text-emerald-400">You are on the board.</p>
      ) : (
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            placeholder="Your name"
            className="flex-1 min-h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
          />
          <button
            onClick={submit}
            disabled={sending || !name.trim()}
            className="inline-flex items-center gap-2 min-h-11 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
          >
            {sending && <Loader2 className="w-4 h-4 animate-spin" />}
            Save
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-500 dark:text-red-400">{error}</p>}

      <div className="mt-5 rounded-xl border border-border bg-card/60 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Leaderboard</span>
        </div>
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted-foreground">No scores in this mode yet. Be the first.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row, i) => (
              <li
                key={row.id}
                className={cn(
                  'flex items-center gap-3 px-4 py-2.5 text-sm',
                  row.id === mine && 'bg-emerald-500/10'
                )}
              >
                <span className="w-5 font-mono text-xs text-muted-foreground">{i + 1}</span>
                <span className="flex-1 truncate">{row.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{row.correct ?? 0}/6</span>
                <span className="font-mono text-xs text-muted-foreground">{row.time ? fmt(row.time) : '--:--'}</span>
                <span className="w-10 text-right font-mono text-sm font-semibold">{row.score}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}