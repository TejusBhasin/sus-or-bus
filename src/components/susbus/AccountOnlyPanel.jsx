import React from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';

// Shown in place of the input box for the kinds the server keeps behind an
// account (HTML, code, policy text, document, image). It comes before any
// upload or request, so nothing is sent and nothing is refused.
export default function AccountOnlyPanel({ label }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-secondary/40 p-6 text-center">
      <Lock className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
      <p className="mt-3 text-sm font-semibold text-foreground">
        {label} checks need a Sus or Bus account
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        URL, email and text checks stay open to everyone. Sign in first — nothing is uploaded or
        checked until you do.
      </p>
      <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Link
          to="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Sign in
        </Link>
        <Link
          to="/register"
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/70"
        >
          Create a free account
        </Link>
      </div>
    </div>
  );
}