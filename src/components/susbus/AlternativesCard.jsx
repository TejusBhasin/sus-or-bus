import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ExternalLink, ShieldCheck } from 'lucide-react';
import { gatedInvoke } from '@/lib/appPass';

export default function AlternativesCard({ url, context }) {
  const [state, setState] = useState('loading'); // loading | done | error
  const [alts, setAlts] = useState([]);
  const [purpose, setPurpose] = useState('');

  const lookup = async () => {
    setState('loading');
    try {
      const res = await gatedInvoke('findAlternatives', { url, context: context || '' });
      if (res.data?.error) throw new Error(res.data.error);
      setAlts(res.data?.alternatives || []);
      setPurpose(res.data?.purpose || '');
      setState('done');
    } catch (err) {
      // 401 means the lookup itself needs a signed-in account; anything else
      // is a temporary failure worth another try.
      setState(err?.response?.status === 401 ? 'locked' : 'error');
    }
  };

  // Look it up as soon as the card appears: the visitor should not have to ask
  // twice for something the report already gives us the context for.
  useEffect(() => {
    lookup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  return (
    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-3">
        <ShieldCheck className="w-3.5 h-3.5" />
        safer alternatives
      </div>

      {state === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Working out what this site offers and who does it properly…
        </div>
      )}

      {state === 'locked' && (
        <p className="text-sm text-muted-foreground">
          Safer alternatives are looked up for signed-in accounts.{' '}
          <Link to="/login" className="text-indigo-500 dark:text-indigo-400 hover:underline">
            Sign in
          </Link>{' '}
          to see them.
        </p>
      )}

      {state === 'error' && (
        <>
          <p className="text-sm text-muted-foreground">Couldn't look up alternatives right now.</p>
          <button onClick={lookup} className="mt-3 text-sm text-indigo-500 dark:text-indigo-400 hover:underline">
            Try again
          </button>
        </>
      )}

      {state === 'done' &&
        (alts.length ? (
          <div className="space-y-2.5">
            {purpose && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                This site presents itself as: <span className="text-foreground font-medium">{purpose}</span>
              </p>
            )}
            {alts.map((a, i) => (
              <a
                key={i}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-border bg-card/60 p-4 hover:bg-card transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{a.name}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                </div>
                <span className="block text-xs font-mono text-muted-foreground break-all">{a.url}</span>
                {a.reason && <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{a.reason}</p>}
              </a>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No safer alternatives were found for this site.</p>
        ))}
    </div>
  );
}