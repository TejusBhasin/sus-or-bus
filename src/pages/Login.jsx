import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogIn, Mail, Lock, Loader2, KeyRound, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthLayout from "@/components/AuthLayout";
import ProviderButtons from "@/components/auth/ProviderButtons";
import MfaFlow from "@/components/MfaFlow";
import { MfaScreen } from "@/components/MfaParts";
import { loginWithMfa } from "@/lib/authMfa";
import { redeemRecoveryCode, signIn } from "@/lib/auth/api";
import { saveSession, stashRecoveryCode } from "@/lib/auth/session";
import { cameFromProvider, linkPlatformAccount, startProvider } from "@/lib/auth/providers";
import { recallReturnTo, safeReturnTo } from "@/lib/auth/returnTo";

export default function Login() {
  const returnTo = safeReturnTo();
  const dest = returnTo !== "/" ? returnTo : "/account";
  const [mode, setMode] = useState(() =>
    new URLSearchParams(window.location.search).get("mode") === "recovery" ? "recovery" : "password"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [mfa, setMfa] = useState(null);

  // Back from Google / Microsoft / Apple: the platform session is live, so open
  // the account it belongs to.
  useEffect(() => {
    if (!cameFromProvider()) return;
    setFinishing(true);
    linkPlatformAccount().then((account) => {
      if (account) {
        window.location.href = recallReturnTo(dest);
        return;
      }
      setFinishing(false);
      setError(
        "We could not finish that sign-in. Try again, or sign in with your email and password."
      );
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pickProvider = async (provider) => {
    setError("");
    setProviderBusy(provider);
    try {
      await startProvider(provider, "/login");
    } catch (err) {
      setError(err.message || "Could not open that sign-in.");
      setProviderBusy("");
    }
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      try {
        const account = await signIn(email, password);
        if (!account.token) throw new Error("Could not sign you in. Try again.");
        saveSession(account);
        window.location.href = dest;
        return;
      } catch (err) {
        // No Sus or Bus account on this email: it may be the owner's platform
        // account, which signs in with the platform itself.
        if (!/no account/i.test(err.message || "")) throw err;
      }
      const result = await loginWithMfa(email, password);
      if (result?.mfa_required) {
        setMfa(result);
        setBusy(false);
        return;
      }
      const account = await linkPlatformAccount();
      if (!account) throw new Error("We could not open your account. Try again.");
      window.location.href = dest;
    } catch (err) {
      setError(err.message || "Could not sign you in.");
      setBusy(false);
    }
  };

  const submitRecovery = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (newPassword.length < 8) {
      setError("Choose a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const account = await redeemRecoveryCode(email, code, newPassword);
      saveSession(account);
      stashRecoveryCode(account.recoveryCode);
      window.location.href = dest;
    } catch (err) {
      setError(err.message || "That code did not work.");
      setBusy(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setError("");
  };

  if (mfa) {
    return (
      <MfaScreen>
        <MfaFlow challenge={mfa} returnTo={dest} />
      </MfaScreen>
    );
  }

  if (finishing) {
    return (
      <AuthLayout icon={LogIn} title="Signing you in" subtitle="One moment">
        <div className="flex justify-center py-6">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </AuthLayout>
    );
  }

  if (mode === "recovery") {
    return (
      <AuthLayout
        icon={KeyRound}
        title="Use a recovery code"
        subtitle="Sign back in with the code you saved"
        footer={
          <button
            type="button"
            onClick={() => switchMode("password")}
            className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to sign in
          </button>
        }
      >
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <form onSubmit={submitRecovery} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="recovery-email">Email</Label>
            <Input
              id="recovery-email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="recovery-code">Recovery code</Label>
            <Input
              id="recovery-code"
              type="text"
              autoComplete="one-time-code"
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="h-12 font-mono tracking-wider"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="recovery-password">New password</Label>
            <Input
              id="recovery-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-12"
              required
            />
          </div>
          <Button type="submit" className="w-full h-12 font-medium" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Recover account
          </Button>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The code is used up once it works, and a fresh one is issued for you right after.
          </p>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={LogIn}
      title="Welcome back"
      subtitle="Log in to your account"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            to={"/register" + (returnTo !== "/" ? "?returnTo=" + encodeURIComponent(returnTo) : "")}
            className="text-primary font-medium hover:underline"
          >
            Create one
          </Link>
        </>
      }
    >
      <ProviderButtons onPick={pickProvider} busy={providerBusy} disabled={busy} />

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={submitPassword} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Logging in...
            </>
          ) : (
            "Log in"
          )}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground mt-4">
        Lost your password?{" "}
        <button
          type="button"
          onClick={() => switchMode("recovery")}
          className="text-primary font-medium hover:underline"
        >
          Use a recovery code
        </button>
      </p>
    </AuthLayout>
  );
}