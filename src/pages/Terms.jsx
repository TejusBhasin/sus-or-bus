import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import LanguageSwitcher from '@/components/susbus/LanguageSwitcher';
import ThemeToggle from '@/components/susbus/ThemeToggle';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';
import { useLanguage } from '@/lib/i18n';

const sections = [
  {
    h: '1. Acceptance of Terms',
    p: 'By accessing or using Sus or Bus ("the Service"), you agree to be bound by these Terms of Service. If you do not agree, do not use the Service.'
  },
  {
    h: '2. Description of Service',
    p: 'Sus or Bus is a web safety tool that analyzes links, HTML, code, emails, and text you submit and returns an automated safety assessment. The Service is provided for informational purposes only and does not constitute legal, professional, or security advice.'
  },
  {
    h: '3. No Warranties',
    p: 'The Service is provided "as is" and "as available" without warranties of any kind, express or implied. We do not guarantee that assessments are accurate, complete, or current. You rely on the Service entirely at your own risk.'
  },
  {
    h: '4. Limitation of Liability',
    p: 'To the maximum extent permitted by law, Sus or Bus and its operators shall not be liable for any direct, indirect, incidental, consequential, or special damages arising from your use of, or reliance on, the Service.'
  },
  {
    h: '5. Acceptable Use',
    p: 'You agree not to use the Service to harm others, to submit content you do not have the right to share, or to attempt to disrupt or compromise the Service. You are responsible for the content you submit.'
  },
  {
    h: '6. Organizations and Commercial Use',
    p: 'Sus or Bus is free for individuals, for non-profit organizations, and for United States government: federal, state, local, tribal, and territorial agencies, their political subdivisions such as counties, cities, towns, school districts, and authorities, and the affiliates and contractors acting on their behalf. Any other organization, meaning any company, contractor, or team that is not one of those, may not use the Service, the browser extension, or the public API until it has contacted us at TejusBhasin17@gmail.com and reached a written agreement with us. Use by such an organization without an agreement is a breach of these Terms, and access may be suspended without notice.'
  },
  {
    h: '7. User Content',
    p: 'Content you submit is processed to generate a safety assessment and stored as part of your report history. We do not claim ownership of your submitted content.'
  },
  {
    h: '8. Changes to These Terms',
    p: 'We may update these Terms from time to time. Continued use of the Service after changes constitutes acceptance of the revised Terms.'
  },
  {
    h: '9. Contact',
    p: 'If you have questions about these Terms, please contact us at support@susorbus.com.'
  }
];

export default function Terms() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="max-w-2xl mx-auto px-5 py-12 pb-safe">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-10">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-4 h-4" />
            {t('back_to_app')}
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
          <FileText className="w-4 h-4" />
          legal
        </div>
        <h1 className="text-4xl font-black tracking-tighter">{t('terms_title')}</h1>
        <p className="mt-2 text-sm text-muted-foreground font-mono">{t('last_updated')}: December 28, 2026</p>

        <div className="mt-10 space-y-8">
          {sections.map((s, i) => (
            <section key={i}>
              <h2 className="text-lg font-semibold text-foreground mb-2">{s.h}</h2>
              <p className="text-muted-foreground leading-relaxed text-[15px]">{s.p}</p>
            </section>
          ))}
        </div>

        <Footer />
      </div>
    </div>
  );
}