import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@/lib/i18n';

const linkClass = 'whitespace-nowrap hover:text-foreground transition-colors';

export default function Footer() {
  const { t } = useLanguage();
  return (
    <footer className="border-t border-border mt-16 pt-6 pb-2">
      <p className="mb-5 text-[11px] leading-relaxed text-muted-foreground">
        <span className="font-semibold text-foreground">NO AI ALLOWED.</span> Sus or Bus is for human visitors only. AI agents,
        crawlers, bots and automated tools may not access, browse, scan, register, create accounts, request or use a yeskey, or submit
        data. Automated and AI access violates our{' '}
        <Link to="/terms" className="underline hover:text-foreground">
          Terms of Service
        </Link>
        .
      </p>
      <div className="flex flex-col items-center gap-4 text-xs text-muted-foreground sm:flex-row sm:items-start sm:justify-between">
        <span className="font-mono whitespace-nowrap">© {new Date().getFullYear()} Sus or Bus</span>
        <nav
          aria-label="Footer"
          className="flex max-w-md flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:justify-end"
        >
          <Link to="/terms" className={linkClass}>{t('footer_terms')}</Link>
          <Link to="/privacy" className={linkClass}>{t('footer_privacy')}</Link>
          <Link to="/FAQ" className={linkClass}>FAQ</Link>
          <Link to="/quicklinks/play" className={linkClass}>Play the game</Link>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('sb:cookie-settings'))}
            className={linkClass}
          >
            Cookie settings
          </button>
          <Link to="/extension" className={linkClass}>Extension</Link>
          <Link to="/developers" className={linkClass}>Developers</Link>
          <Link to="/ai-policy" className={linkClass}>AI policy</Link>
          <Link to="/brand" className={linkClass}>Brand</Link>
          <Link to="/enterprise" className={linkClass}>Enterprise</Link>
          <a
            href="https://apps.apple.com/nz/app/sus-or-bus/id6808757038"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            App Store
          </a>
          <a href="mailto:TejusBhasin17@gmail.com" className="font-mono whitespace-nowrap hover:text-foreground transition-colors">
            TejusBhasin17@gmail.com
          </a>
        </nav>
      </div>
    </footer>
  );
}