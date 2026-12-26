import React, { useEffect, useState } from 'react';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';
import CaptchaExplainer from '@/components/susbus/CaptchaExplainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { humanChallenge, humanVerify, humanStatus } from '@/lib/humanGate';
import { solvePow } from '@/lib/proofOfWork';
import { Loader2, Play, ShieldCheck } from 'lucide-react';

// Hidden trial page for the human check. It is not linked from anywhere, it is
// kept out of search engines, and it runs the real endpoints the site uses, so
// what happens here is exactly what a scripted client gets.

function when(value) {
  const time = Date.parse(String(value || ''));
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toLocaleString();
}

export default function Captcha() {
  const [phase, setPhase] = useState('idle'); // idle | solving | ready | done
  const [challenge, setChallenge] = useState(null);
  const [nonce, setNonce] = useState(null);
  const [solveMs, setSolveMs] = useState(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const start = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    setAnswer('');
    setChallenge(null);
    setNonce(null);
    setSolveMs(null);
    setPhase('solving');

    const data = await humanChallenge();
    if (!data || data.error || !data.pow) {
      setError((data && data.error) || 'The challenge could not start.');
      setPhase('idle');
      setBusy(false);
      return;
    }
    setChallenge(data);

    const started = performance.now();
    const solved = await solvePow(data.pow.seed, data.pow.difficulty);
    setSolveMs(Math.round(performance.now() - started));
    setNonce(solved);
    if (!solved) {
      setError('The proof of work could not be solved.');
      setPhase('idle');
    } else {
      setPhase('ready');
    }
    setBusy(false);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!challenge || !nonce || busy) return;
    setBusy(true);
    setError('');
    const data = await humanVerify({
      challengeId: challenge.challengeId,
      answer,
      powNonce: nonce,
      deviceId: challenge.deviceId
    });
    setBusy(false);
    if (data && data.ok) {
      setResult(data);
      setPhase('done');
      return;
    }
    setError((data && data.error) || 'Verification failed.');
  };

  const checkStatus = async () => {
    setStatus(await humanStatus());
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="mx-auto max-w-2xl px-5 py-12 pb-safe">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-muted-foreground">
          <ShieldCheck className="h-4 w-4" />
          human check
        </div>
        <h1 className="text-4xl font-black tracking-tighter">Try the check</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          This page is not linked anywhere. It runs the real challenge and verify endpoints, so whatever happens here is what a
          scripted client gets.
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-card/60 p-6 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={start} disabled={busy}>
              {busy && phase === 'solving' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
              {challenge ? 'New challenge' : 'Start a challenge'}
            </Button>
            <Button type="button" variant="outline" onClick={checkStatus}>
              Check my standing
            </Button>
          </div>

          {status && (
            <p className="mt-3 font-mono text-xs text-muted-foreground">
              cleared: {String(status.cleared)}
              {status.expiresAt ? ` · until ${when(status.expiresAt)}` : ''}
              {status.silent ? ' · issued silently' : ''}
            </p>
          )}

          {phase === 'solving' && (
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Requesting the puzzle and solving the proof of work…
            </p>
          )}

          {challenge && (
            <form onSubmit={submit} className="mt-5 space-y-3">
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">challenge</p>
                <ul className="mt-1 space-y-1 font-mono text-[11px] text-muted-foreground">
                  <li>question: {challenge.question}</li>
                  <li>difficulty: {challenge.pow?.difficulty} leading zeros</li>
                  <li>seed: {String(challenge.pow?.seed || '').slice(0, 16)}…</li>
                  <li>nonce: {nonce ?? 'solving…'}</li>
                  <li>solved in: {solveMs === null ? '—' : `${solveMs} ms`}</li>
                  <li>expires: {when(challenge.expiresAt)}</li>
                </ul>
              </div>

              <div>
                <label htmlFor="demo-answer" className="text-sm font-medium text-foreground">
                  {challenge.question}
                </label>
                <Input
                  id="demo-answer"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  className="mt-1.5"
                  disabled={!nonce || busy || phase === 'done'}
                />
              </div>

              <Button type="submit" disabled={!nonce || busy || !answer.trim() || phase === 'done'}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
              </Button>
            </form>
          )}

          {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

          {result && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <p className="text-sm font-semibold text-foreground">Cleared.</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                This browser now holds a clearance cookie until {when(result.expiresAt)}. It will not be asked again for a month,
                for scans, signups, the game, or getting a yeskey within ten minutes of solving.
              </p>
            </div>
          )}
        </div>

        <CaptchaExplainer />

        <Footer />
      </div>
    </div>
  );
}