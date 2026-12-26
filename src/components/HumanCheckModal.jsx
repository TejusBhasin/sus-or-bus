import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ShieldCheck } from 'lucide-react';
import { onHumanCheck, humanChallenge, humanVerify } from '@/lib/humanGate';
import { solvePow } from '@/lib/proofOfWork';

// The visible fallback, shown only when the server's invisible check refused
// the request: a script, or a network the server recognises as a cloud range.
// An ordinary browser never reaches this, and once it is solved the clearance
// cookie keeps it away for a month.

export default function HumanCheckModal() {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const [challenge, setChallenge] = useState(null);
  const [answer, setAnswer] = useState('');
  const [nonce, setNonce] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState('');
  const resolver = useRef(null);
  const inputRef = useRef(null);

  useEffect(
    () =>
      onHumanCheck((resolve) => {
        resolver.current = resolve;
        setChallenge(null);
        setAnswer('');
        setNonce(null);
        setError('');
        setWorking('');
        setOpen(true);
        setRound((value) => value + 1);
      }),
    []
  );

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setWorking('Preparing the check…');
    (async () => {
      const data = await humanChallenge();
      if (cancelled) return;
      if (!data || data.error || !data.pow) {
        setError((data && data.error) || 'The check could not start. Try again.');
        setWorking('');
        return;
      }
      setChallenge(data);
      setWorking('Checking your browser…');
      const solved = await solvePow(data.pow.seed, data.pow.difficulty);
      if (cancelled) return;
      setNonce(solved);
      setWorking(solved ? '' : 'The check could not finish. Try a new one.');
      setTimeout(() => inputRef.current?.focus(), 60);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, round]);

  const close = (cleared) => {
    setOpen(false);
    const resolve = resolver.current;
    resolver.current = null;
    if (resolve) resolve(cleared);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!challenge || busy) return;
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
      close(true);
      return;
    }
    setError((data && data.error) || 'Verification failed. Try again with a new challenge.');
    setAnswer('');
    setNonce(null);
    setRound((value) => value + 1);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Human verification"
        className="w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold">Quick human check</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Sus or Bus is for people, not scripts. Answer once and this browser is remembered for a month.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div>
            <Label htmlFor="human-answer" className="text-sm">
              {challenge ? challenge.question : 'Loading…'}
            </Label>
            <Input
              id="human-answer"
              ref={inputRef}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              className="mt-1.5"
              disabled={!challenge || busy}
            />
          </div>

          {working && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {working}
            </p>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!challenge || !nonce || busy || !answer.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Continue'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => close(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}