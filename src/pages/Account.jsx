import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';
import { Button } from '@/components/ui/button';
import { Loader2, LogOut, Mail, ShieldCheck, LogIn, UserPlus } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { linkProvider } from '@/functions/linkProvider';
import { loadAccount, saveLists } from '@/lib/auth/api';
import { clearSession, getSession, patchSession, stashRecoveryCode, takeRecoveryCode } from '@/lib/auth/session';
import { cameFromProvider, linkPlatformAccount, startProvider } from '@/lib/auth/providers';
import ProviderButtons from '@/components/auth/ProviderButtons';
import AccountListEditor from '@/components/susbus/AccountListEditor';
import SetPasswordPrompt from '@/components/susbus/SetPasswordPrompt';
import RecoveryCodeNotice from '@/components/susbus/RecoveryCodeNotice';
import SignInMethods from '@/components/susbus/SignInMethods';

export function normalizeOrigin(value) {
  let v = (value || '').trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) ? u.origin : '';
  } catch {
    return '';
  }
}

export default function Account() {
  const [session, setSession] = useState(() => getSession());
  const [lists, setLists] = useState({ whitelist: [], blacklist: [] });
  const [identities, setIdentities] = useState([]);
  const [hasPassword, setHasPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recoveryCodeValue, setRecoveryCodeValue] = useState(() => takeRecoveryCode());
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const [providerBusy, setProviderBusy] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [extSignedIn, setExtSignedIn] = useState(false);

  const applyAccount = (account) => {
    setLists({ whitelist: account.whitelist || [], blacklist: account.blacklist || [] });
    setIdentities(account.identities || []);
    setHasPassword(account.hasPassword !== false);
    if (account.recoveryCode) {
      stashRecoveryCode(account.recoveryCode);
      setRecoveryCodeValue(account.recoveryCode);
    }
    setSession(getSession());
  };

  // The platform session (Google / Microsoft / Apple, or the owner's email
  // sign-in) becomes the site's account. handToExtension also passes it to the
  // browser extension through the content script on this page.
  // `silent` is the background check on page load: a visitor who is signed in
  // to the platform but has no site account yet must not be shown an error
  // before they have clicked anything.
  const finishProviderSignIn = async (handToExtension, { silent = false } = {}) => {
    if (!silent) setError('');
    if (!silent) setFinishing(true);
    try {
      const account = await linkPlatformAccount();
      if (!account) {
        if (!silent) setError('Could not finish signing in — please try again.');
        return;
      }
      applyAccount(account);
      if (handToExtension) {
        setExtSignedIn(true);
        window.postMessage(
          { source: 'sb-site', type: 'sb:account', token: account.token, email: account.email },
          window.location.origin
        );
      }
    } catch {
      if (!silent) setError('Could not finish signing in — please try again.');
    } finally {
      if (!silent) setFinishing(false);
    }
  };

  // Connect another provider to the account signed in here.
  const connectProvider = async (provider) => {
    setLinkError('');
    setLinkBusy(true);
    try {
      const res = await linkProvider({ token: session.token, provider });
      const data = res?.data || {};
      if (data.error) setLinkError(data.error);
      else setIdentities(data.identities || []);
    } catch {
      setLinkError('Could not connect that provider — try again.');
    }
    setLinkBusy(false);
  };

  // The lists, sign-in methods and extension hand-off all start from the URL
  // markers a provider or the extension returns with.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const provider = params.get('provider');
    const viaExt = params.get('ext') === '1';
    const extDone = params.get('extdone') === '1';
    const returning = cameFromProvider();
    const saved = getSession();
    if (provider || viaExt || extDone) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (extDone) return finishProviderSignIn(true);
    if (provider && viaExt) return startProvider(provider, '/account?extdone=1');
    if (provider && saved && returning) return connectProvider(provider);
    if (provider && !saved) return startProvider(provider, '/account');
    if (returning) return finishProviderSignIn(false);
    if (saved) return undefined;

    // Signed in with the platform but not linked to a site account yet.
    base44.auth
      .isAuthenticated()
      .then((authed) => (authed ? base44.auth.me() : null))
      .then((user) => {
        if (user?.email) finishProviderSignIn(false, { silent: true });
      })
      .catch(() => {});
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Signed in: refresh the lists and the connected sign-in methods.
  useEffect(() => {
    if (!session?.token) return;
    loadAccount(session.token)
      .then((data) => {
        setLists({ whitelist: data.whitelist || [], blacklist: data.blacklist || [] });
        setIdentities(data.identities || []);
        setHasPassword(data.hasPassword !== false);
      })
      .catch((err) => {
        // A token rotated by a sign-in somewhere else is no longer valid.
        if (/sign in|expired/i.test(err.message || '')) signOut();
      });
  }, [session?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = () => {
    const wasProvider = session?.via === 'provider';
    clearSession();
    setSession(null);
    setLists({ whitelist: [], blacklist: [] });
    setIdentities([]);
    setHasPassword(true);
    setLinkError('');
    setRecoveryCodeValue('');
    // A provider session outlives this page — end it too, or the account would
    // silently sign itself back in on the next visit.
    if (wasProvider) base44.auth.logout(window.location.pathname).catch(() => {});
  };

  const pickProvider = async (provider) => {
    setError('');
    setProviderBusy(provider);
    try {
      await startProvider(provider, '/account');
    } catch (err) {
      setError(err.message || 'Could not open that sign-in.');
      setProviderBusy('');
    }
  };

  // Explicit add/remove deltas, so saving here never overwrites items the
  // extension added elsewhere.
  const applyDelta = async (delta, optimistic) => {
    if (optimistic) setLists(optimistic);
    setSaving(true);
    try {
      const data = await saveLists(session.token, delta);
      setLists({ whitelist: data.whitelist || [], blacklist: data.blacklist || [] });
    } catch {
      // keep the optimistic update — the server stays authoritative for sync
    }
    setSaving(false);
  };

  const addToList = (kind, value) => {
    const origin = normalizeOrigin(value);
    if (!origin || lists[kind].includes(origin)) return;
    applyDelta({ add: { [kind]: [origin] } }, { ...lists, [kind]: [...lists[kind], origin] });
  };

  const removeFromList = (kind, origin) => {
    applyDelta({ remove: { [kind]: [origin] } }, { ...lists, [kind]: lists[kind].filter((o) => o !== origin) });
  };

  return (
    <div className="min-h-screen bg-background text-foreground relative flex flex-col pt-safe">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[600px] rounded-full bg-indigo-600/10 blur-[130px]" />
      </div>

      <TopNav />

      <div className="relative max-w-2xl mx-auto px-5 py-8 flex-1 w-full">
        {!session ? (
          <>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
              <ShieldCheck className="w-4 h-4" />
              account
            </div>
            <h1 className="text-3xl font-black tracking-tighter">Sign in to sync</h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-md">
              Optional — checking sites never needs an account. An account syncs your safe-site and
              never-visit lists between the browser extension and this site.
            </p>

            {finishing ? (
              <div className="mt-8 flex items-center gap-3 rounded-2xl border border-border bg-card/60 backdrop-blur p-6 max-w-md">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Signing you in…</span>
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-border bg-card/60 backdrop-blur p-6 max-w-md">
                {error && <p className="mb-4 text-sm text-red-500 dark:text-red-400">{error}</p>}

                <ProviderButtons onPick={pickProvider} busy={providerBusy} />

                <div className="flex items-center gap-3 my-6">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">or</span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                <div className="space-y-2.5">
                  <Button asChild className="w-full h-12 font-semibold">
                    <Link to="/login">
                      <LogIn className="w-4 h-4 mr-2" />
                      Sign in with email
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full h-12 font-semibold bg-background/60 border-border text-foreground hover:bg-secondary">
                    <Link to="/register">
                      <UserPlus className="w-4 h-4 mr-2" />
                      Create an account
                    </Link>
                  </Button>
                </div>

                <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
                  Forgot your password?{" "}
                  <Link to="/login?mode=recovery" className="text-primary font-medium hover:underline">
                    Use a recovery code
                  </Link>{" "}
                  to sign back in and choose a new one.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-2">
                  <Mail className="w-3.5 h-3.5" />
                  signed in
                </div>
                <h1 className="text-2xl font-black tracking-tighter break-all">{session.email}</h1>
              </div>
              <Button variant="outline" size="sm" onClick={signOut} className="bg-card/60 border-border text-foreground hover:bg-secondary">
                <LogOut className="w-3.5 h-3.5 mr-1.5" />
                Sign out
              </Button>
            </div>

            {extSignedIn && (
              <p className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                Signed in — the Sus or Bus browser extension now uses this account too. Reopen the
                extension popup to see it.
              </p>
            )}

            <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-lg">
              These lists sync to the browser extension: whitelisted sites are never checked, and
              blacklisted sites warn you never to visit them.
            </p>

            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 mt-4 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Open your threat-landscape dashboard →
            </Link>

            {session.mustSetPassword && (
              <SetPasswordPrompt
                token={session.token}
                onDone={() => {
                  patchSession({ mustSetPassword: false });
                  setSession(getSession());
                }}
              />
            )}

            {recoveryCodeValue && (
              <div className="mt-6 max-w-md">
                <RecoveryCodeNotice code={recoveryCodeValue} />
                <button
                  onClick={() => setRecoveryCodeValue('')}
                  className="mt-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                >
                  I&apos;ve saved it — dismiss
                </button>
              </div>
            )}

            <div className="mt-6 space-y-4">
              <AccountListEditor
                title="Whitelist — never check these sites"
                hint="Sus or Bus stays completely out of the way on these sites."
                items={lists.whitelist}
                onAdd={(v) => addToList('whitelist', v)}
                onRemove={(o) => removeFromList('whitelist', o)}
                saving={saving}
              />
              <AccountListEditor
                title="Blacklist — never visit these sites"
                hint="A full-screen warning stops you before opening these sites, on the web and in the extension."
                items={lists.blacklist}
                onAdd={(v) => addToList('blacklist', v)}
                onRemove={(o) => removeFromList('blacklist', o)}
                saving={saving}
              />
            </div>

            <div className="mt-6">
              <SignInMethods
                token={session.token}
                hasPassword={hasPassword}
                identities={identities}
                busy={linkBusy}
                error={linkError}
                onConnect={(provider) => {
                  setLinkError('');
                  startProvider(provider, `/account?provider=${provider}`).catch(() =>
                    setLinkError('Could not open that provider — try again.')
                  );
                }}
                onPasswordSet={() => setHasPassword(true)}
              />
            </div>
          </>
        )}
      </div>

      <div className="relative max-w-2xl mx-auto px-5 w-full pb-safe">
        <Footer />
      </div>
    </div>
  );
}