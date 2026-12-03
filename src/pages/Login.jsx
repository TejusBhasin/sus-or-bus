import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { loginAccount } from "@/functions/loginAccount";
import { saveAccount, linkPlatformSession, finishProviderLink } from "@/lib/accountSession";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { MicrosoftIcon, AppleIcon } from "@/components/ProviderIcons";
import LegacyAccountNotice from "@/components/LegacyAccountNotice";
import { safeReturnTo } from "@/lib/authReturnTo";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Post-login destination (e.g. the MCP OAuth consent page sends users here
  // with returnTo so the grant flow can resume). Same-origin paths only.
  const returnTo = safeReturnTo();

  // Coming back from Google / Microsoft / Apple: the platform session is now
  // live, so link it to the matching Sus or Bus account and open it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("linked") !== "1") return;
    finishProviderLink(returnTo).then((ok) => {
      if (!ok) {
        setError(
          "We could not finish that sign-in. Try again, or sign in with your email and password."
        );
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      // Sign in with the Sus or Bus account first — that is the account this
      // site and the browser extension use.
      let handled = false;
      try {
        const res = await loginAccount({ email, password, source: "web" });
        const data = res.data || {};
        if (data.token) {
          saveAccount(data);
          window.location.href = returnTo !== "/" ? returnTo : "/account";
          handled = true;
        } else if (data.error) {
          throw new Error(data.error);
        }
      } catch (err) {
        const message = err?.response?.data?.error || err.message || "";
        // No Sus or Bus account with this email: fall through to the owner
        // (platform) account so the admin page stays reachable.
        if (!/no account/i.test(message)) throw new Error(message);
      }
      if (handled) return;

      await base44.auth.loginViaEmailPassword(email, password);
      await linkPlatformSession();
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  // Providers come back to this page with ?linked=1 so the identity is linked
  // to the account before the user lands anywhere.
  const providerReturn = "/login?linked=1" +
    (returnTo !== "/" ? "&returnTo=" + encodeURIComponent(returnTo) : "");

  const handleGoogle = () => {
    base44.auth.loginWithProvider("google", providerReturn);
  };

  const handleMicrosoft = () => {
    base44.auth.loginWithProvider("microsoft", providerReturn);
  };

  const handleApple = () => {
    base44.auth.loginWithProvider("apple", providerReturn);
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="Welcome back"
      subtitle="Log in to your account"
      footer={
        <>
          Don't have an account?{" "}
          <Link
            to={"/register" + (returnTo !== "/" ? "?returnTo=" + encodeURIComponent(returnTo) : "")}
            className="text-primary font-medium hover:underline"
          >
            Create one
          </Link>
        </>
      }
    >
      <LegacyAccountNotice />

      <div className="space-y-2.5 mb-6">
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          onClick={handleGoogle}
        >
          <GoogleIcon className="w-5 h-5 mr-2" />
          Continue with Google
        </Button>
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          onClick={handleMicrosoft}
        >
          <MicrosoftIcon className="w-5 h-5 mr-2" />
          Continue with Microsoft
        </Button>
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          onClick={handleApple}
        >
          <AppleIcon className="w-5 h-5 mr-2" />
          Continue with Apple
        </Button>
      </div>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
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
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Logging in...
            </>
          ) : (
            "Log in"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}