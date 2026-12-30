import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Code2, ShieldCheck, Terminal } from 'lucide-react';
import Footer from '@/components/susbus/Footer';
import YeskeyPanel from '@/components/developers/YeskeyPanel';
import CodeBlock from '@/components/developers/CodeBlock';
import FunctionList from '@/components/developers/FunctionList';

const ENDPOINT = 'https://susbus.base44.app/functions/developerApi';

const CURL_EXAMPLE = `curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{
    "action": "scan",
    "yeskey": "YOUR_YESKEY",
    "type": "url",
    "content": "https://example.com"
  }'`;

const JS_EXAMPLE = `const res = await fetch("${ENDPOINT}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "scan",
    yeskey: process.env.SUS_OR_BUS_KEY,
    type: "email",
    content: "Dear customer, your account will close in 24 hours..."
  })
});

const report = await res.json();
console.log(report.verdict, report.score); // "sus" | "bus", 0-100`;

const RESPONSE_EXAMPLE = `{
  "type": "url",
  "verdict": "bus",              // "bus" = fine, "sus" = suspicious
  "score": 88,                   // 0-100, higher is safer
  "summary": "Plain-language verdict for the reader.",
  "simple_summary": "One line a non-technical person understands.",
  "points": [                    // what was found, one entry per signal
    {
      "title": "No Credential Fields Detected",
      "severity": "good",        // "good" | "warning" | "bad"
      "category": "security",
      "description": "Technical explanation.",
      "simple_description": "Plain-language explanation."
    }
  ],
  "details": { "redFlags": [], "greenFlags": [], "trackers": [] },
  "report_id": "68f1c0a9e2b7d40013c8a1f2"
}`;

const CREATE_EXAMPLE = `curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{ "action": "create", "token": "YOUR_ACCOUNT_TOKEN" }'`;

const REGENERATE_EXAMPLE = `curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{ "action": "regenerate", "token": "YOUR_ACCOUNT_TOKEN" }'`;

const USAGE_EXAMPLE = `curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{ "action": "usage", "yeskey": "YOUR_YESKEY" }'`;

const ACTIONS = [
  { name: 'status', body: '{ token }', result: 'Whether the signed-in account has a key, and its quota.' },
  { name: 'create', body: '{ token }', result: 'A new yeskey, shown once. It works once the site owner approves it.' },
  { name: 'regenerate', body: '{ token }', result: 'A replacement yeskey, shown once. The old one dies immediately.' },
  { name: 'usage', body: '{ yeskey }', result: 'Checks used, checks left and when the counter resets.' },
  { name: 'scan', body: '{ yeskey, type, content }', result: 'Verdict, score, points and a report id.' }
];

const ERRORS = [
  { code: '400', meaning: 'The body was not JSON, the type is not url / text / email, or content is missing.' },
  { code: '401', meaning: 'No yeskey was sent, the account session is missing, or the request came from outside the app.' },
  { code: '403', meaning: 'The yeskey is wrong, turned off, invalidated, or not approved yet.' },
  { code: '409', meaning: 'The account already has a yeskey. Regenerate it instead of creating another.' },
  { code: '429', meaning: 'The key has used its 1000 checks for this month.' }
];

function Section({ icon: Icon, eyebrow, title, children }) {
  return (
    <section className="mt-12">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
        <Icon className="w-4 h-4" />
        {eyebrow}
      </div>
      {title && <h2 className="text-xl font-semibold text-foreground mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export default function DeveloperDocs() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-3xl px-5 pt-safe pb-safe">
        <div className="sticky top-0 z-10 -mx-5 mb-6 flex items-center gap-3 border-b border-border bg-background/90 px-5 py-3 backdrop-blur">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <span className="ml-auto font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">developers</span>
        </div>

        <header>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Sus or Bus API</h1>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            One endpoint that answers whether a website, a message or an email looks safe. Same deterministic engine the
            app and the browser extension run, no AI in the decision. Sign in, request a yeskey, and call it from
            anything once the site owner has approved it.
          </p>
        </header>

        <div className="mt-6">
          <YeskeyPanel />
        </div>

        <Section icon={Terminal} eyebrow="the endpoint" title="POST one JSON body, get a verdict">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Every call is a POST to a single URL with an <span className="font-mono text-foreground">action</span> in the
            body. Five actions exist:
          </p>
          <div className="mt-4 rounded-xl border border-border overflow-hidden">
            <div className="divide-y divide-border">
              {ACTIONS.map((a) => (
                <div key={a.name} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="font-mono text-sm text-foreground sm:w-24 sm:shrink-0">{a.name}</span>
                  <span className="font-mono text-xs text-muted-foreground sm:w-56 sm:shrink-0">{a.body}</span>
                  <span className="text-sm text-muted-foreground">{a.result}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <CodeBlock label="endpoint" code={ENDPOINT} />
            <CodeBlock label="create a key (signed in)" code={CREATE_EXAMPLE} />
            <CodeBlock label="regenerate a key (signed in)" code={REGENERATE_EXAMPLE} />
            <CodeBlock label="scan a website" code={CURL_EXAMPLE} />
            <CodeBlock label="scan a message, from code" code={JS_EXAMPLE} />
            <CodeBlock label="check your quota" code={USAGE_EXAMPLE} />
          </div>
        </Section>

        <Section icon={Code2} eyebrow="what you get back" title="A verdict, a score and the reasons">
          <CodeBlock label="response" code={RESPONSE_EXAMPLE} />
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            <span className="font-mono text-foreground">verdict</span> is the answer: <span className="font-mono text-foreground">bus</span>{' '}
            means nothing suspicious was found, <span className="font-mono text-foreground">sus</span> means it was. The
            score runs 0 to 100 and rises with safety, so you can set your own threshold instead of using the verdict.
          </p>
        </Section>

        <Section icon={ShieldCheck} eyebrow="keys and limits" title="What a yeskey is">
          <ul className="space-y-3 text-sm text-muted-foreground leading-relaxed">
            <li>
              <span className="text-foreground">An account, not an email.</span> A key is issued to a Sus or Bus account
              and is requested only while signed in on this page. It does not work until the site owner approves it:
              approval is the gate, because a label a client claims about itself can be forged.
            </li>
            <li>
              <span className="text-foreground">Shown once.</span> The key appears a single time, when it is created or
              regenerated. Lost it? Regenerate: the old key stops working the moment the new one is made.
            </li>
            <li>
              <span className="text-foreground">5000 characters, alphanumeric.</span> Send it as{' '}
              <span className="font-mono text-foreground">yeskey</span> in the body or as an{' '}
              <span className="font-mono text-foreground">x-yeskey</span> header.
            </li>
            <li>
              <span className="text-foreground">1000 checks a month per key.</span> The counter resets on the 1st. Every
              scan counts one; status, create, regenerate and usage are free.
            </li>
            <li>
              <span className="text-foreground">The key lives with the account.</span> If the account is deleted the key
              goes inactive for 30 days and is then invalidated. Withdrawing approval stops it immediately.
            </li>
            <li>
              <span className="text-foreground">The owner can switch a key off.</span> A key turned off from the datasets
              is refused immediately and cannot be regenerated by its holder.
            </li>
            <li>
              <span className="text-foreground">A wrong key is refused.</span> Not ignored: an invalid, off or
              invalidated key gets 403, and an exhausted one gets 429. Nothing is checked until the key passes.
            </li>
            <li>
              <span className="text-foreground">The app itself does not need a key.</span> A signed-in visitor's
              session, or the browser extension's own account, is enough. A visitor who is not signed in can still
              check a website, pasted text or an email, metered per network at 60 checks an hour; anything else,
              including a plain curl, must send a yeskey.
            </li>
            <li>
              <span className="text-foreground">Types.</span> The public API checks websites (
              <span className="font-mono text-foreground">url</span>), pasted text (
              <span className="font-mono text-foreground">text</span>) and email messages (
              <span className="font-mono text-foreground">email</span>). HTML, source code, policy documents and image
              uploads stay inside the app.
            </li>
            <li>
              <span className="text-foreground">No AI, no agents.</span> Automated agents and AI models may not use this
              site, create an account, or obtain a yeskey, and may not impersonate a person to get one. It is prohibited
              by law, and such accounts and keys are removed.
            </li>
          </ul>
        </Section>

        <Section icon={Terminal} eyebrow="errors" title="Status codes">
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="divide-y divide-border">
              {ERRORS.map((e) => (
                <div key={e.code} className="flex items-start gap-4 p-4">
                  <span className="font-mono text-sm text-foreground w-12 shrink-0">{e.code}</span>
                  <span className="text-sm text-muted-foreground leading-relaxed">{e.meaning}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        <Section icon={Code2} eyebrow="webhooks and functions" title="Everything callable, and who may call it">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            Every function below is an HTTPS webhook at{' '}
            <span className="font-mono text-foreground">https://susbus.base44.app/functions/&lt;name&gt;</span>. The two
            marked <span className="font-mono text-foreground">yeskey</span> accept a developer key; the rest answer only
            the app itself.
          </p>
          <FunctionList />
        </Section>

        <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
          Questions about a key or an error? Email{' '}
          <a href="mailto:support@susorbus.com" className="font-mono underline hover:text-foreground">
            support@susorbus.com
          </a>
          .
        </p>

        <Footer />
      </div>
    </div>
  );
}