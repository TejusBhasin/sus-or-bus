import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, Mail, CheckCircle2, Users, FileText } from 'lucide-react';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';

const Section = ({ icon: Icon, title, children }) => (
  <section className="mt-10">
    <div className="mb-3 flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground">
      <Icon className="h-4 w-4" />
      {title}
    </div>
    <div className="space-y-2 text-[15px] leading-relaxed text-muted-foreground">{children}</div>
  </section>
);

const Item = ({ children }) => (
  <li className="flex items-start gap-2.5">
    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
    <span>{children}</span>
  </li>
);

export default function Enterprise() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="mx-auto max-w-2xl px-5 py-12 pb-safe">
        <div className="mb-3 flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground">
          <Building2 className="h-4 w-4" />
          for organizations
        </div>
        <h1 className="text-4xl font-black tracking-tighter">Enterprise</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Sus or Bus is free for people, for non-profits, and for US government: federal, state, local, tribal and territorial
          agencies, their subdivisions, and the contractors and affiliates working for them. Any other organization needs a written
          agreement with us before it uses the site, the browser extension, or the API.
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-card/60 p-6 backdrop-blur">
          <p className="text-sm font-semibold text-foreground">Not a non-profit or a government body? Talk to us first.</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Send one email saying who you are and what you want to do. We agree on the terms in writing, and then you can use it.
            Until that agreement exists, use by your organization is not permitted.
          </p>
          <a
            href="mailto:enterprise@susorbus.com?subject=Sus%20or%20Bus%20enterprise%20agreement"
            className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Mail className="h-4 w-4" />
            Email about an agreement
          </a>
          <p className="mt-3 font-mono text-xs text-muted-foreground">enterprise@susorbus.com</p>
        </div>

        <Section icon={Users} title="who can use it free">
          <ul className="space-y-2">
            <Item>Individuals checking their own links, messages, files, and code.</Item>
            <Item>Non-profit organizations, for their own work.</Item>
            <Item>US government agencies at every level: federal, state, local, tribal and territorial.</Item>
            <Item>Their subdivisions: counties, cities, towns, school districts and authorities.</Item>
            <Item>Contractors and affiliates acting on a government body's behalf.</Item>
            <Item>Students and educators using it for learning.</Item>
          </ul>
        </Section>

        <Section icon={Building2} title="who needs an agreement">
          <ul className="space-y-2">
            <Item>Any other company, contractor, or team, including contractors using it for their own commercial work.</Item>
            <Item>Any organization using Sus or Bus as part of paid work or a product it sells.</Item>
            <Item>Any organization that wants checks in volume, through the extension or the API.</Item>
          </ul>
        </Section>

        <Section icon={FileText} title="what the agreement covers">
          <p>
            What you may check, how much of it, how results are attributed, whether a fee applies, who supports it, and how long it
            lasts. Nothing about your organization is assumed: the terms are written down and agreed before use starts.
          </p>
        </Section>

        <Section icon={Mail} title="how to start">
          <p>
            Email us with your organization's name, what you would check, roughly how often, and when you would like to start. We
            reply within a few business days.
          </p>
        </Section>

        <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
          This page is a summary. The binding rule is in our{' '}
          <Link to="/terms" className="underline hover:text-foreground">
            Terms of Service
          </Link>
          .
        </p>

        <Footer />
      </div>
    </div>
  );
}