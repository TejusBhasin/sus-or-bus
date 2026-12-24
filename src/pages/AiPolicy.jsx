import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Bot } from 'lucide-react';
import Footer from '@/components/susbus/Footer';

const Section = ({ title, children }) => (
  <section className="mt-8">
    <h2 className="text-base font-semibold text-foreground">{title}</h2>
    <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
  </section>
);

export default function AiPolicy() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Bot className="h-4 w-4" />
        Human-only site
      </div>
      <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-foreground">AI and automation policy</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Sus or Bus is built for people to use. AI agents, crawlers, bots and automated tools are not permitted on this site.
      </p>

      <div className="mt-6 rounded-lg border border-border bg-muted/40 p-4">
        <p className="text-sm font-semibold text-foreground">NO AI ALLOWED.</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          AI agents, crawlers, bots and automated tools may not access, browse, scan, register, create accounts, request or use a
          yeskey, or submit data. Automated and AI access violates our{' '}
          <Link to="/terms" className="underline hover:text-foreground">
            Terms of Service
          </Link>
          .
        </p>
      </div>

      <Section title="What is not allowed">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Reading, crawling, scraping or indexing any page of susorbus.com with an automated system.</li>
          <li>Using an AI agent, agent browser or automation framework to browse the site or run checks.</li>
          <li>Creating an account, or registering on behalf of someone else, by automated means.</li>
          <li>Requesting, obtaining or using a yeskey from an automated system, or reselling access to one.</li>
          <li>Submitting content to the scanner in bulk through any route other than the documented API with an approved yeskey.</li>
        </ul>
      </Section>

      <Section title="How it is enforced">
        <p>
          Several layers, none of them perfect on their own: an automated-client check on every request, a human verification step,
          per-network rate limits, and a public API that only works with an approved yeskey tied to a verified account. Automated
          accounts and keys are removed.
        </p>
        <p>
          We are honest about the limits. A user agent can be made to say anything, and anything a person can read can be copied.
          These layers stop scripts, command-line clients, simple bots and agent frameworks that skip the page. They do not claim to
          stop a determined person.
        </p>
      </Section>

      <Section title="Why is there a human check?">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            It is ours: built into Sus or Bus, with no third-party captcha and no outside requests. For an ordinary browser it runs
            invisibly in the background, so most people never see it at all. A puzzle only appears when the request looks scripted or
            arrives from a cloud network. Once it is solved, that browser is remembered for a month and is not asked again, for scans
            or for claiming a yeskey.
          </span>
        </p>
      </Section>

      <Section title="For developers">
        <p>
          The public API is for people building things, and yeskey calls never trigger the human check. Everything is documented at{' '}
          <Link to="/developers" className="underline hover:text-foreground">
            /developers
          </Link>
          .
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about this policy, or a legitimate use that the automated checks are blocking? Email{' '}
          <a href="mailto:TejusBhasin17@gmail.com" className="underline hover:text-foreground">
            TejusBhasin17@gmail.com
          </a>
          .
        </p>
      </Section>

      <div className="mt-10">
        <Footer />
      </div>
    </div>
  );
}