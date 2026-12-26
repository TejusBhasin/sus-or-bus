import React from 'react';
import { Layers, Cpu, MousePointerClick, KeyRound, TriangleAlert } from 'lucide-react';

const Section = ({ icon: Icon, title, children }) => (
  <section className="mt-8">
    <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
      <Icon className="h-4 w-4" />
      {title}
    </h2>
    <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
  </section>
);

const Item = ({ term, children }) => (
  <li className="flex flex-col gap-0.5">
    <span className="font-mono text-xs uppercase tracking-wider text-foreground">{term}</span>
    <span>{children}</span>
  </li>
);

// Plain-language tour of the human check, written for the owner rather than for
// a visitor. Every number here is the one the server actually uses.
export default function CaptchaExplainer() {
  return (
    <div>
      <Section icon={Layers} title="Three layers, cheapest first">
        <p>
          Nothing is shown until the first two layers have failed. That is why an ordinary visit never sees a puzzle.
        </p>
        <ul className="space-y-2">
          <Item term="Layer 1 · the cookie">
            A signed clearance token (<span className="font-mono">sob_hc</span>) is kept in an HttpOnly cookie for 30 days and
            renewed after 15. Its signature is an HMAC, so it cannot be edited or forged in the browser. While it is valid, the
            server answers without asking anything.
          </Item>
          <Item term="Layer 2 · the silent check">
            Every gated call also looks at the request itself: a browser user agent with no automation markers, and a network that
            is not on the cloud provider list (refreshed daily). A real browser on a home or mobile connection passes here, silently.
          </Item>
          <Item term="Layer 3 · the puzzle">
            Only a scripted client, or a request arriving from a datacenter range, reaches the visible card. That is the one with the
            small sum in it.
          </Item>
        </ul>
      </Section>

      <Section icon={Cpu} title="What the server builds">
        <p>
          The puzzle is made on the server and its answer never leaves it. What the browser receives is the question, a challenge
          id, and the proof-of-work seed.
        </p>
        <ul className="space-y-2">
          <Item term="the question">A random sum of two small numbers, so it can be read at a glance and typed on a phone.</Item>
          <Item term="the answer">
            Stored only as SHA-256 of a random 16-byte salt plus the normalized answer. A copy of the database cannot tell you the
            answer to a live challenge.
          </Item>
          <Item term="the proof of work">
            The browser hashes <span className="font-mono">seed:nonce</span> until the digest starts with three zeros (four after
            three recent failures). One machine finds it in a fraction of a second; a script paying that cost on every attempt pays
            more than a person does.
          </Item>
          <Item term="the limits">
            Five minutes to use it, one use only, five attempts, tied to a device cookie. Thirty challenges per network and ten per
            device every ten minutes, and five wrong answers means a fifteen minute wait.
          </Item>
        </ul>
      </Section>

      <Section icon={MousePointerClick} title="What a person actually experiences">
        <p>
          Usually nothing. When the card does appear, it shows one line of text, one number field and two buttons. The proof of work
          runs first, behind the label that says the browser is being checked, and the field stays disabled until it finishes.
        </p>
        <p>
          Solving it issues a fresh clearance cookie, so that browser is not asked again for a month, for scans, signups or the game.
        </p>
      </Section>

      <Section icon={KeyRound} title="Where it is used">
        <ul className="space-y-1.5">
          <li>Checks made without an account, once the free per-network allowance is being counted.</li>
          <li>Creating an account.</li>
          <li>Submitting a leaderboard score.</li>
          <li>
            Getting or regenerating a yeskey, where a puzzle is always required and must have been solved in the last ten minutes.
            A month-old cookie is not enough there.
          </li>
        </ul>
      </Section>

      <Section icon={TriangleAlert} title="What it cannot do">
        <p>
          It cannot prove someone is a person. A user agent can claim anything, and any person can solve a sum. It raises the cost
          of automated traffic and keeps scripts out of the parts of the site that cost money, and that is all it is asked to do.
        </p>
      </Section>
    </div>
  );
}