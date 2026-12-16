import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { invoke } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import { Check, Copy, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { getSession } from '@/lib/auth/session';
import { linkPlatformAccount, startProvider } from '@/lib/auth/providers';
import ProviderButtons from '@/components/auth/ProviderButtons';

async function call(payload) {
  const res = await invoke('developerApi', payload);
  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.error);
  return data;
}

// A yeskey belongs to a Sus or Bus account that has Google connected, and is
// only created here while signed in. The key is shown once, right when it is
// made; after that the owner regenerates it instead of signing up again.
export default function YeskeyPanel() {
  const [phase, setPhase] = useState('loading'); // loading | signed-out | no-google | ready
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [issued, setIssued] = useState(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [providerBusy, setProviderBusy] = useState('');

  const load = useCallback(async () => {
    setError('');
    let session = getSession();
    if (!session) {
      // A Google sign-in on the platform becomes the site's own account.
      await linkPlatformAccount().catch(() => null);
      session = getSession();
    }
    if (!session?.token) {
      setPhase('signed-out');
      return;
    }
    try {
      const data = await call({ action: 'status', token: session.token });
      setStatus(data);
      setPhase(data.google ? 'ready' : 'no-google');
    } catch (err) {
      setStatus(null);
      setPhase('signed-out');
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    const session = getSession();
    if (!session?.token) {
      setPhase('signed-out');
      return;
    }
    setBusy(action);
    setError('');
    try {
      const data = await call({ action, token: session.token });
      setIssued(data);
      setConfirming(false);
      const next = await call({ action: 'status', token: session.token }).catch(() => null);
      if (next) setStatus(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const pickProvider = async (provider) => {
    setError('');
    setProviderBusy(provider);
    try {
      await startProvider(provider, '/developers');
    } catch (err) {
      setError(err.message || 'Could not open that sign-in.');
      setProviderBusy('');
    }
  };

  const copyKey = async () => {
    if (!issued?.yeskey) return;
    try {
      await navigator.clipboard.writeText(issued.yeskey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // the key stays selectable in the box
    }
  };

  const shell = (children) => (
    <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-6">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
        <KeyRound className="w-4 h-4" />
        get a yeskey
      </div>
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {children}
    </div>
  );

  if (phase === 'loading') {
    return shell(
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" />
        Checking your account…
      </div>
    );
  }

  if (phase === 'signed-out') {
    return shell(
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed">
          A yeskey is issued to a Sus or Bus account, not to a bare email. Sign in here with Google to create one —
          that is the only sign-in a key is issued for.
        </p>
        <ProviderButtons onPick={pickProvider} busy={providerBusy} />
        <p className="text-xs text-muted-foreground leading-relaxed">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-foreground hover:underline">
            Sign in
          </Link>{' '}
          and come back here.
        </p>
      </div>
    );
  }

  if (phase === 'no-google') {
    return shell(
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed">
          <span className="font-mono text-foreground">{status?.email}</span> is signed in, but Google is not connected
          to it. A yeskey is only issued to an account with Google connected.
        </p>
        <Button asChild className="w-full sm:w-auto">
          <Link to="/account">Connect Google on your account</Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={load} className="text-muted-foreground">
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          I connected it — check again
        </Button>
      </div>
    );
  }

  if (issued?.yeskey) {
    return shell(
      <div className="space-y-3">
        <p className="text-sm text-foreground">
          Your yeskey for <span className="font-mono">{issued.email}</span>.
        </p>
        <textarea
          readOnly
          value={issued.yeskey}
          onFocus={(e) => e.target.select()}
          className="w-full h-32 resize-none rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed break-all"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={copyKey}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy key'}
          </Button>
          <span className="font-mono text-xs text-muted-foreground">
            {issued.plan?.remaining ?? 1000} / {issued.plan?.limit ?? 1000} checks left
          </span>
        </div>
        <p className="text-xs text-destructive leading-relaxed">
          This is the only time the key is shown. Save it now — to get a new one you regenerate, and the old key stops
          working the moment you do.
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setIssued(null)} className="text-muted-foreground">
          Done
        </Button>
      </div>
    );
  }

  return shell(
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground leading-relaxed">
        Signed in as <span className="font-mono text-foreground">{status?.email}</span> with Google connected. A key
        gets 1000 checks a month, free.
      </p>

      {status?.has_key ? (
        <>
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">your key</p>
            <p className="mt-1 text-sm text-foreground">
              {status.active
                ? `Active — ${status.plan?.remaining ?? 0} of ${status.plan?.limit ?? 1000} checks left this month.`
                : status.invalidated_reason
                  ? 'This key was invalidated.'
                  : 'This key was turned off by the site owner.'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              The key itself is never shown again. If you lost it, regenerate: the old key dies immediately.
            </p>
          </div>
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => run('regenerate')} disabled={busy === 'regenerate'}>
                {busy === 'regenerate' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Yes, replace my key'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)} className="text-muted-foreground">
                Cancel
              </Button>
            </div>
          ) : (
            <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Regenerate key
            </Button>
          )}
        </>
      ) : (
        <Button type="button" onClick={() => run('create')} disabled={busy === 'create'}>
          {busy === 'create' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create my yeskey'}
        </Button>
      )}
    </div>
  );
}