import React from 'react';
import { Link } from 'react-router-dom';
import { Chrome, Download, MousePointerClick, Zap, ListChecks, CheckCircle2, Puzzle, ShieldAlert, Maximize2, ShieldCheck, Compass, Smartphone, ArrowDown, History, Code2, ArrowRight } from 'lucide-react';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';

const features = [
  {
    icon: MousePointerClick,
    title: 'Click interception',
    text: 'Click a link and the rating shows before the page loads. Continue or cancel.'
  },
  {
    icon: Zap,
    title: 'Cache + auto-scan',
    text: 'Checked sites show their rating instantly. New ones scan in the background and stay fresh for 7 days.'
  },
  {
    icon: ListChecks,
    title: 'Mini findings',
    text: 'Verdict, score and top findings in plain language, with a link to the full report.'
  },
  {
    icon: Maximize2,
    title: 'Full-screen takeover',
    text: 'Open a site directly and the report covers the screen first. Safe sites get one Proceed button.'
  },
  {
    icon: ShieldCheck,
    title: 'Safer alternatives',
    text: 'A SUS site gets a one-tap lookup for safe sites that do the same job.'
  },
  {
    icon: History,
    title: 'Toolbar dashboard',
    text: 'Recent verdicts, account sign-in, and a pause switch.'
  }
];

const steps = [
  'Download the .zip file below and unzip it on your computer.',
  'Open Chrome and go to chrome://extensions.',
  'Turn on Developer mode (the toggle at the top right).',
  'Click "Load unpacked" and select the unzipped sus-or-bus folder.',
  'Browse as usual — click any link to another site and the rating pops up in the corner.'
];

const notes = [
  'Links within the site you\u2019re on pass straight through.',
  'Ctrl/Cmd-click and middle-click open new tabs without the check.',
  'Google Search pages are never checked.',
  '\u201cDon\u2019t ask again for this site\u201d whitelists a site for good.',
  'An account is optional — it syncs your lists with this website.',
  'For people only: AI agents, bots and automation may not use this extension. Organizations outside non-profits and US government need a written agreement first.'
];

export default function Extension() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="max-w-2xl mx-auto px-5 py-12 pb-safe">
        {/* Top-left jump link: skips down to the phone app section */}
        <a
          href="#the-app"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('the-app').scrollIntoView({ behavior: 'smooth' });
          }}
          className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          See the app
        </a>
        <h1 className="text-4xl font-black tracking-tighter">
          <span className="text-red-500 dark:text-red-400">Sus</span>
          <span className="text-muted-foreground/60 mx-2 font-normal lowercase">or</span>
          <span className="text-emerald-500 dark:text-emerald-400">Bus</span>{' '}
          for Chrome
        </h1>

        {/* Download */}
        <div className="mt-8 rounded-2xl border border-border bg-card/60 backdrop-blur p-6 text-center">
          <Chrome className="w-8 h-8 mx-auto text-muted-foreground" />
          <a
            href="/extension/sus-or-bus.zip"
            download
            className="mt-5 inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-xl bg-primary text-primary-foreground font-semibold text-base hover:bg-primary/90 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download the extension
          </a>
          <a
            href="https://chromewebstore.google.com/detail/jalmnkkkalmomjjkgdpaebfohonfaddm"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex mx-auto items-center justify-center gap-2 min-h-12 px-6 rounded-xl border border-border bg-secondary/60 text-foreground font-semibold text-base hover:bg-secondary transition-colors"
          >
            <Chrome className="w-4 h-4" />
            Get it on the Chrome Web Store
          </a>
          <p className="mt-3 text-xs text-muted-foreground font-mono leading-relaxed max-w-md mx-auto">
            Site downloads get updates 3–5 days before the store.
          </p>
          <p className="mt-2 text-xs text-muted-foreground font-mono">sus-or-bus.zip · v1.6.4 · free</p>
        </div>

        {/* What it is */}
        <section className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <ShieldAlert className="w-4 h-4" />
            what it is
          </div>
          <p className="text-muted-foreground leading-relaxed text-[15px]">
            It checks a site before you open it: click a link and the rating appears in the corner,
            then you continue or cancel. Open a site directly and the full report covers the screen
            until you proceed. Same engine as this app, terms and privacy policy included.
          </p>
        </section>

        {/* How it works */}
        <section className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <Zap className="w-4 h-4" />
            how it works
          </div>
          <div className="grid gap-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-xl border border-border bg-card/60 p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                    <h3 className="font-semibold">{f.title}</h3>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Install */}
        <section className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <Download className="w-4 h-4" />
            install in 5 steps
          </div>
          <ol className="rounded-2xl border border-border bg-card/60 divide-y divide-border">
            {steps.map((s, i) => (
              <li key={i} className="flex items-start gap-4 p-5">
                <span className="font-mono text-xs text-muted-foreground pt-1">{String(i + 1).padStart(2, '0')}</span>
                <p className="text-sm text-foreground leading-relaxed">{s}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Good to know */}
        <section className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <CheckCircle2 className="w-4 h-4" />
            good to know
          </div>
          <ul className="space-y-2">
            {notes.map((n, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-muted-foreground leading-relaxed">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                {n}
              </li>
            ))}
          </ul>
        </section>

        {/* Safari */}
        <section className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <Compass className="w-4 h-4" />
            safari users
          </div>
          <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-6 text-center">
            <Compass className="w-8 h-8 mx-auto text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
              The same extension for Safari on macOS needs a one-time conversion on your Mac.
            </p>
            <a
              href="/extension/sus-or-bus-safari.zip"
              download
              className="mt-5 inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-xl bg-primary text-primary-foreground font-semibold text-base hover:bg-primary/90 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download for Safari
            </a>
            <p className="mt-2 text-xs text-muted-foreground font-mono">sus-or-bus-safari.zip · v1.5.5 · macOS 12+</p>
          </div>
          <ol className="mt-4 rounded-2xl border border-border bg-card/60 divide-y divide-border">
            {[
              'Download the Safari .zip above and unzip it on your Mac.',
              'Install Xcode from the Mac App Store (free), then open Terminal.',
              'Run: xcrun safari-web-extension-converter /path/to/sus-or-bus-safari — this creates a Safari app project.',
              'Open the generated Xcode project and press Run.',
              'In Safari → Settings → Extensions, enable Sus or Bus and allow it on websites.'
            ].map((s, i) => (
              <li key={i} className="flex items-start gap-4 p-5">
                <span className="font-mono text-xs text-muted-foreground pt-1">{String(i + 1).padStart(2, '0')}</span>
                <p className="text-sm text-foreground leading-relaxed break-words">{s}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* iOS app */}
        <section id="the-app" className="mt-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            <Smartphone className="w-4 h-4" />
            on your phone
          </div>
          <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-6 text-center">
            <Smartphone className="w-8 h-8 mx-auto text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
              Also on iOS.
            </p>
            <a
              href="https://apps.apple.com/nz/app/sus-or-bus/id6808757038"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-xl bg-primary text-primary-foreground font-semibold text-base hover:bg-primary/90 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download on the App Store
            </a>
          </div>
        </section>

        {/* Developer docs */}
        <section className="mt-12">
          <Link
            to="/developers"
            className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/60 backdrop-blur p-5 transition-colors hover:bg-card"
          >
            <div className="flex items-center gap-3">
              <Code2 className="w-5 h-5 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium text-foreground">Developer docs &amp; webhooks</p>
                <p className="text-xs text-muted-foreground">
                  A yeskey gets you 1000 site, text and email checks a month.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0 text-muted-foreground" />
          </Link>
        </section>

        <Footer />
      </div>
    </div>
  );
}