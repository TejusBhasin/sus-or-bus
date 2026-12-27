import React from 'react';
import { Link } from 'react-router-dom';
import { Chrome, Smartphone } from 'lucide-react';

// The marketing sections under the analyzer, set like the rest of the site:
// a heading, a paragraph, rules between blocks. No icon chips, no card grid.

const steps = [
  {
    title: 'Paste what you want checked',
    text: 'A link, an email, HTML, code, plain text — or upload a document or screenshot. The right mode is picked automatically.'
  },
  {
    title: 'Hit "Run the check"',
    text: 'A scan takes a few seconds. Every check runs fresh — the engine is rule-based, so nothing is cached and nothing is guessed.'
  },
  {
    title: 'Read the verdict',
    text: 'BUS or SUS at a glance — then open the full report for the score, every finding, and safer alternatives.'
  },
  {
    title: 'Take it into your browser',
    text: 'Optional: install the extension so every link you click gets checked before the page even loads.'
  }
];

const verdicts = [
  {
    tone: 'text-emerald-600 dark:text-emerald-400',
    title: 'BUS — looks legit',
    text: 'No red flags found. Safe to use — but keep your wits about you when logging in or paying anywhere.'
  },
  {
    tone: 'text-red-600 dark:text-red-400',
    title: 'SUS — proceed with caution',
    text: 'Red flags found. Stop and reconsider — or jump to one of the suggested safer alternatives on the report.'
  }
];

function Kicker({ children }) {
  return <p className="mb-3 font-mono text-[11px] text-muted-foreground">{children}</p>;
}

export default function HomeSections() {
  return (
    <div className="pt-12 space-y-14">
      {/* About */}
      <section className="border-t border-border pt-8">
        <Kicker>about</Kicker>
        <h2 className="mb-3 text-2xl font-black tracking-tight">One question: is it safe?</h2>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Sus or Bus is a free web-safety analyzer. Paste in a link, an email, code, a document, or any text, and it looks for
          scams, phishing, trackers, and other sketchy behavior — then gives you one honest verdict:{' '}
          <span className="font-semibold text-emerald-500 dark:text-emerald-400">BUS</span> (looks legit) or{' '}
          <span className="font-semibold text-red-500 dark:text-red-400">SUS</span> (proceed with caution). No account needed,
          and every report works in plain language — with a nerd mode for the technical version of every finding.
        </p>
      </section>

      {/* How to use */}
      <section className="border-t border-border pt-8">
        <Kicker>how to use</Kicker>
        <h2 className="mb-5 text-2xl font-black tracking-tight">From sketchy link to verdict in seconds</h2>
        <ol className="divide-y divide-border border-y border-border">
          {steps.map((s, i) => (
            <li key={s.title} className="flex items-start gap-4 py-4">
              <span className="pt-0.5 font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="mb-1 font-semibold">{s.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* How to interpret */}
      <section className="border-t border-border pt-8">
        <Kicker>how to interpret</Kicker>
        <h2 className="mb-5 text-2xl font-black tracking-tight">What the verdict means</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {verdicts.map((v) => (
            <div key={v.title}>
              <h3 className={`mb-1 font-semibold ${v.tone}`}>{v.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{v.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-border pt-4">
          <h3 className="mb-1 font-semibold">The score and the findings</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every report carries a 0–100 safety score — the higher, the safer — plus findings marked good, warning, or bad. Green
            flags are the reassuring parts; red flags are the reasons a site earned its SUS. Flip on nerd mode in settings to see
            the technical version of each one.
          </p>
        </div>
      </section>

      {/* Our story */}
      <section className="border-t border-border pt-8">
        <Kicker>our story</Kicker>
        <h2 className="mb-3 text-2xl font-black tracking-tight">Built in the open</h2>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Sus or Bus started as a small tool to answer one question friends kept asking: &ldquo;is this link safe?&rdquo; It grew
          into a full safety engine — this website, a Chrome and Safari extension, and an iOS app — all built by a student
          developer, in the open. The whole project is open source under MIT, so anyone can read exactly how a verdict gets made.
        </p>
      </section>

      {/* CTA */}
      <section className="border-t border-border pt-8 text-center">
        <h2 className="mb-2 text-xl font-black tracking-tight">Take Sus or Bus with you</h2>
        <p className="mx-auto mb-5 max-w-md text-sm leading-relaxed text-muted-foreground">
          Check sites before you even open them — in your browser or right on your phone.
        </p>
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/extension"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Chrome className="w-4 h-4" />
            Get the extension
          </Link>
          <a
            href="https://apps.apple.com/nz/app/sus-or-bus/id6808757038"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border px-6 text-base font-semibold text-foreground transition-colors hover:bg-secondary/60"
          >
            <Smartphone className="w-4 h-4" />
            Download on the App Store
          </a>
        </div>
      </section>
    </div>
  );
}