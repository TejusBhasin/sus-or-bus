import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminGate } from '@/functions/adminGate';
import { Loader2, Lock } from 'lucide-react';

// Locked front door of /admin: the password is checked on the server.
export default function AdminPasswordGate({ onUnlock }) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!password || loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await adminGate({ password });
      if (res.data?.ok) {
        try {
          sessionStorage.setItem('sb_admin_unlocked', '1');
        } catch {
          /* private mode — the unlock simply lasts this page view */
        }
        onUnlock();
        return;
      }
      setError(res.data?.error || 'Wrong password');
    } catch (err) {
      setError(err?.response?.data?.error || 'Wrong password');
    }
    setLoading(false);
  };

  return (
    <form onSubmit={submit} className="max-w-md">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
        <Lock className="w-4 h-4" />
        admin
      </div>
      <h1 className="text-2xl font-black tracking-tighter">Enter the admin password</h1>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        This page is locked. Enter the admin password to continue.
      </p>

      <div className="mt-6 rounded-2xl border border-border bg-card/60 backdrop-blur p-6 space-y-4">
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Admin password"
          autoComplete="current-password"
          className="bg-background/60 border-border font-mono text-sm"
        />
        {error && <p className="text-sm text-red-500 dark:text-red-400">{error}</p>}
        <Button type="submit" disabled={loading || !password} className="w-full h-12 font-semibold">
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Checking…
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 mr-2" />
              Unlock
            </>
          )}
        </Button>
      </div>
    </form>
  );
}