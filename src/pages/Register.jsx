import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Mail, Lock, Loader2, ArrowLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import ProviderButtons from "@/components/auth/ProviderButtons";
import MfaFlow from "@/components/MfaFlow";
import { MfaScreen } from "@/components/MfaParts";
import { createAccount, signIn } from "@/lib/auth/api";
import { saveSession, stashRecoveryCode } from "@/lib/auth/session";
import { cameFromProvider, linkPlatformAccount, startProvider } from "@/lib/auth/providers";
import { recallReturnTo, safeReturnTo } from "@/lib/auth/returnTo";

export default function Register() {
  const returnTo = safeReturnTo();
  const dest = returnTo !== "/" ? returnTo : "/account";
  const [step, setStep] = useState("details");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [mfa, setMfa] = useState(null);

  // Back from a provider: open the account it belongs to, creating it if new.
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
        "We could not finish that sign-in. Try again, or create an account with your email and password."
      );
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pickProvider = async (provider) => {
    setError("");
    setProviderBusy(provider);
    try {
      await startProvider(provider, "/register");
    } catch (err) {
      setError(err.message || "Could not open that sign-in.");
      setProviderBusy("");
    }
  };

  const startSignUp = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (password !== confirmPassword) {
      setError("Those passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Choose a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await base44.auth.register({ email, password });
      setStep("code");
    } catch (err) {
      setError(err.message || "Could not create the account.");
    }
    setBusy(false);
  };

  const verifyCode = async () => {
    if (busy || otpCode.length < 6) return;
    setError("");
    setBusy(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.mfa_required) {
        setMfa(result);
        setBusy(false);
        return;
      }
      if (result?.access_token) base44.auth.setToken(result.access_token);

      // The verified email and password become the Sus or Bus account itself,
      // so the site and the browser extension share one account.
      let account = null;
      try {
        account = await createAccount(email, password);
      } catch {
        account = await signIn(email, password).catch(() => null);
      }
      if (account?.token) {
        saveSession(account, "password");
        stashRecoveryCode(account.recoveryCode);
      } else {
        await linkPlatformAccount();
      }
      window.location.href = dest;
    } catch (err) {
      setError(err.message || "That code did not work.");
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setNotice("");
    try {
      await base44.auth.resendOtp(email);
      setNotice("A new code is on its way.");
    } catch (err) {
      setError(err.message || "Could not send a new code.");
    }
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
      <AuthLayout icon={UserPlus} title="Creating your account" subtitle="One moment">
        <div className="flex justify-center py-6">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </AuthLayout>
    );
  }

  if (step === "code") {
    return (
      <AuthLayout
        icon={Mail}
        title="Verify your email"
        subtitle={`We sent a 6-digit code to ${email}`}
        footer={
          <button
            type="button"
            onClick={() => {
              setStep("details");
              setOtpCode("");
              setError("");
            }}
            className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Use a different email
          </button>
        }
      >
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm">
            {notice}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={verifyCode}
          disabled={busy || otpCode.length < 6}
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Verifying...
            </>
          ) : (
            "Verify and continue"
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          Didn&apos;t receive it?{" "}
          <button
            type="button"
            onClick={async () => {
              setNotice("");
              await base44.auth.resendOtp(email).catch(() => null);
              setNotice("A new code is on its way.");
            }}
            className="text-primary font-medium hover:underline"
          >
            Resend
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      subtitle="Sign up to get started"
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={"/login" + (returnTo !== "/" ? "?returnTo=" + encodeURIComponent(returnTo) : "")}
            className="text-primary font-medium hover:underline"
          >
            Log in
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

      <form onSubmit={startSignUp} className="space-y-4">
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
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Sending your code...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}