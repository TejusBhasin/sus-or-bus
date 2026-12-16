import React, { useState } from 'react';
import { invoke } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react';

// Sign up with an email and get a yeskey. The email is the account: signing up
// again with the same address returns the same key.
export default function YeskeySignup() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await invoke('developerApi', { action: 'signup', email: email.trim() });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      setResult(data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Could not create a key. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const copyKey = async () => {
    if (!result?.yeskey) return;
    try {
      await navigator.clipboard.writeText(result.yeskey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // the key stays selectable in the box
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-6">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
        <KeyRound className="w-4 h-4" />
        get a yeskey
      </div>

      {!result ? (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Sign up with an email address and you get a 5000-character key for 1000 checks a month, free.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="flex-1"
            />
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create key'}
            </Button>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-foreground">
            Key for <span className="font-mono">{result.email}</span>
            {result.created === false ? ' (this email already had one, so it is the same key).' : '.'}
          </p>
          <textarea
            readOnly
            value={result.yeskey}
            onFocus={(e) => e.target.select()}
            className="w-full h-32 resize-none rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed break-all"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="secondary" onClick={copyKey}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy key'}
            </Button>
            <span className="font-mono text-xs text-muted-foreground">
              {result.plan?.remaining ?? 1000} / {result.plan?.limit ?? 1000} checks left
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Keep it secret: it is your password to the API. Save it now, and sign up again with the same email if you
            lose it.
          </p>
        </div>
      )}
    </div>
  );
}