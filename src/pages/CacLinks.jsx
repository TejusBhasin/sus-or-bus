import React, { useEffect } from 'react';
import { Home as HomeIcon, Puzzle, ShieldAlert, ShieldCheck } from 'lucide-react';
import LinkButton from '@/components/susbus/LinkButton';
import { useLanguage } from '@/lib/i18n';

// Two fixed examples the home screen opens pre-filled.
const SUS_EXAMPLE = 'https://free-iphone-15-giftcard-lol.xyz/claim-login';
const BUS_EXAMPLE = 'https://www.wikipedia.org';

const exampleLink = (url) => `/?type=url&content=${encodeURIComponent(url)}`;

export default function CacLinks() {
  const { t } = useLanguage();

  // A hidden page: nothing links here, and search engines are told to skip it.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground relative flex flex-col pt-safe">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <main className="relative w-full max-w-md mx-auto px-5 py-12 flex-1 flex flex-col">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-5">
            <ShieldAlert className="w-4 h-4" />
            {t('badge')}
          </div>
          <h1 className="text-4xl font-black tracking-tighter">
            <span className="text-red-500 dark:text-red-400">Sus</span>
            <span className="text-muted-foreground/60 mx-2">or</span>
            <span className="text-emerald-500 dark:text-emerald-400">Bus</span>
          </h1>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">{t('tagline')}</p>
        </div>

        <div className="mt-10 space-y-3">
          <LinkButton
            to="/"
            icon={HomeIcon}
            label="Go to the homepage"
            sub="Check any link, message, or file"
          />
          <LinkButton
            to="/extension"
            icon={Puzzle}
            label="Learn about the extension and app"
            sub="What it does and how to install it"
          />
        </div>

        <p className="mt-8 mb-3 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">Website examples</p>
        <div className="space-y-3">
          <LinkButton
            to={exampleLink(SUS_EXAMPLE)}
            icon={ShieldAlert}
            tone="sus"
            label="See a SUS example"
            sub="A fake giveaway address, opened pre-filled"
          />
          <LinkButton
            to={exampleLink(BUS_EXAMPLE)}
            icon={ShieldCheck}
            tone="bus"
            label="See a BUS example"
            sub="A well-known site, opened pre-filled"
          />
        </div>

        <div className="mt-auto pt-12 text-center text-xs font-mono text-muted-foreground">susorbus.com</div>
      </main>
    </div>
  );
}