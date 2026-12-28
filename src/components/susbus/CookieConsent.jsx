import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';

// One store for the visitor's choice, shared by the banner, the footer link and
// the consent signal. Kept in localStorage (this device) and, when the visitor
// is signed in, on the account so a new device is not asked again.

const STORE_KEY = 'sb_cookie_choice';
const DEVICE_KEY = 'sb_device_id';
const OPEN_EVENT = 'sb:cookie-settings';

function deviceId() {
  let id = null;
  try {
    id = localStorage.getItem(DEVICE_KEY);
  } catch {
    id = null;
  }
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    try {
      localStorage.setItem(DEVICE_KEY, id);
    } catch {
      // storage blocked: the choice simply is not remembered
    }
  }
  return id;
}

function savedChoice() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.choice ? parsed.choice : null;
  } catch {
    return null;
  }
}

// Google Consent Mode v2: all four keys, on every load with a saved choice and
// on every change, so any tag on the page waits for this signal.
function signalConsent(choice) {
  const value = choice === 'accepted' ? 'granted' : 'denied';
  window.dataLayer = window.dataLayer || [];
  const gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };
  gtag('consent', 'update', {
    analytics_storage: value,
    ad_storage: value,
    ad_user_data: value,
    ad_personalization: value
  });
}

export default function CookieConsent() {
  const [choice, setChoice] = useState(undefined);

  useEffect(() => {
    const saved = savedChoice();
    if (saved) {
      signalConsent(saved);
      setChoice(saved);
      return;
    }
    let live = true;
    base44.auth
      .isAuthenticated()
      .then(async (authed) => {
        if (!live) return;
        if (!authed) {
          setChoice(null);
          return;
        }
        try {
          const me = await base44.auth.me();
          const accountChoice = me?.cookie_consent?.choice;
          if (!live) return;
          if (accountChoice) {
            localStorage.setItem(
              STORE_KEY,
              JSON.stringify({ choice: accountChoice, device: deviceId(), at: Date.now() })
            );
            signalConsent(accountChoice);
            setChoice(accountChoice);
          } else {
            setChoice(null);
          }
        } catch {
          if (live) setChoice(null);
        }
      })
      .catch(() => {
        if (live) setChoice(null);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const reopen = () => setChoice(null);
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, []);

  const save = (value) => {
    const device = deviceId();
    const at = Date.now();
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ choice: value, device, at }));
    } catch {
      // storage blocked: still apply the choice for this visit
    }
    signalConsent(value);
    setChoice(value);
    base44.auth
      .isAuthenticated()
      .then((authed) => {
        if (!authed) return null;
        return base44.auth.updateMe({ cookie_consent: { choice: value, device, at } });
      })
      .catch(() => {});
  };

  if (choice !== null) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-consent-title"
        className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl"
      >
        <p id="cookie-consent-title" className="text-base font-semibold">Cookies on Sus or Bus</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          We store cookies that keep you signed in, plus optional ones that show us how the site is used. New York
          privacy law lets you accept or decline the optional ones, and change your mind later from Cookie settings.
          Your choice is remembered on this device, and on your account when you are signed in.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={() => save('accepted')}
            className="min-h-11 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
          >
            Accept all
          </button>
          <button
            onClick={() => save('declined')}
            className="min-h-11 rounded-lg border border-border bg-background text-sm font-semibold"
          >
            Decline optional
          </button>
        </div>
        <div className="mt-2 text-[11px] text-muted-foreground">
          <Link to="/privacy" className="underline decoration-dotted underline-offset-2">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}