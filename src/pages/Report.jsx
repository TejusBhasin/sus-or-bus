import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { invoke } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft, ExternalLink, Globe, Code2, FileText, Mail, Eye, ShieldAlert,
  BadgeCheck, Server, Share2, Download, Copy, Check, Clock, CheckCircle2, AlertTriangle, XCircle, User, Brain, Settings, RotateCw, Scale
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import ScoreGauge from '@/components/susbus/ScoreGauge';
import VerdictDisplay from '@/components/susbus/VerdictDisplay';
import PointCard from '@/components/susbus/PointCard';
import SourceCodeViewer from '@/components/susbus/SourceCodeViewer';
import ScrapedContent from '@/components/susbus/scanreport/ScrapedContent';
import TermsPrivacyCard from '@/components/susbus/TermsPrivacyCard';
import AlternativesCard from '@/components/susbus/AlternativesCard';
import LanguageSwitcher from '@/components/susbus/LanguageSwitcher';
import NerdModeToggle from '@/components/susbus/NerdModeToggle';
import ThemeToggle from '@/components/susbus/ThemeToggle';
import Footer from '@/components/susbus/Footer';
import AnalyzingLoader from '@/components/susbus/AnalyzingLoader';
import SiteOwnerFixPrompt from '@/components/susbus/SiteOwnerFixPrompt';
import ScanExtras from '@/components/susbus/scanreport/ScanExtras';
import ShareButtons from '@/components/susbus/ShareButtons';
import { analyzeContent } from '@/lib/analyzeContent';
import { setPendingReport, getPendingReport, clearPendingReport, setAnalyzeError } from '@/lib/pendingReport';
import { rememberReport } from '@/lib/myReports';

const typeIcon = { url: Globe, html: Code2, code: Code2, email: Mail, text: FileText, terms: Scale, document: FileText, image: FileText };
const typeLabelKey = { url: 'tab_url', html: 'tab_html', code: 'tab_code', email: 'tab_email', text: 'tab_text', terms: 'tab_terms', document: 'tab_doc', image: 'tab_image' };

function DetailList({ icon: Icon, title, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <div className="flex items-center gap-2 mb-2 text-sm font-semibold text-foreground">
        <Icon className="w-4 h-4 text-muted-foreground" />
        {title}
      </div>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="text-sm text-muted-foreground flex gap-2">
            <span className="text-muted-foreground/50">•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Report() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const isPending = id === 'pending';
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState('quick');
  const [toast, setToast] = useState('');
  const [rerunning, setRerunning] = useState(false);
  const [nerdMode, setNerdMode] = useState(() => localStorage.getItem('susbus_nerd_mode') || 'simple');

  useEffect(() => {
    if (nerdMode) localStorage.setItem('susbus_nerd_mode', nerdMode);
  }, [nerdMode]);

  useEffect(() => {
    if (isPending) return;
    // Reports are admin-only in the database, because one holds the exact text
    // a visitor pasted in. The function returns the single report whose id is
    // in the link, which is how a shared verdict stays viewable.
    invoke('getReport', { id })
      .then((res) => {
        const found = res?.data?.report;
        if (found) setReport(found);
        else setNotFound(true);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id, isPending]);

  // Optimistic flow: the analysis promise is already running — show the skeleton until it lands
  useEffect(() => {
    if (!isPending) return;
    const pending = getPendingReport();
    if (!pending) {
      navigate('/', { replace: true });
      return;
    }
    let cancelled = false;
    pending
      .then((res) => {
        if (cancelled) return;
        clearPendingReport();
        const reportId = res.data?.reportId;
        if (!reportId) {
          setAnalyzeError('Something went wrong');
          navigate('/', { replace: true });
          return;
        }
        rememberReport(reportId);
        navigate(`/report/${reportId}`, { replace: true });
      })
      .catch((err) => {
        if (cancelled) return;
        clearPendingReport();
        setAnalyzeError(err.message || 'Something went wrong');
        navigate('/', { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [isPending, navigate]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  const handleShare = () => {
    const link = `${window.location.origin}/report/${id}`;
    navigator.clipboard.writeText(link);
    showToast(t('share_copied'));
  };

  const handleCopyVerdict = () => {
    const text = `${report.verdict === 'bus' ? 'BUS' : 'SUS'} — ${report.score}/100. ${report.summary}`;
    navigator.clipboard.writeText(text);
    showToast(t('verdict_copied'));
  };

  const handleRerun = () => {
    if (rerunning) return;
    const source = report.input_type === 'url' ? report.url : report.input_content;
    if (!source) return;
    const payload = { inputType: report.input_type, content: source };
    if ((report.input_type === 'document' || report.input_type === 'image') && report.url) payload.fileUrl = report.url;
    setRerunning(true);
    const promise = analyzeContent(payload).then((res) => {
      if (res.data?.error) throw new Error(res.data.error);
      return res;
    });
    promise.catch(() => {}); // rejection is surfaced on the report route
    setPendingReport(promise);
    navigate('/report/pending');
  };

  const handleExportPdf = async () => {
    const { jsPDF } = await import('jspdf');
    const isBus = report.verdict === 'bus';
    const doc = new jsPDF();
    let y = 20;
    doc.setFontSize(32);
    doc.setTextColor(isBus ? 16 : 200, isBus ? 145 : 50, isBus ? 70 : 50);
    doc.text(isBus ? 'BUS' : 'SUS', 20, y);
    doc.setTextColor(60);
    doc.setFontSize(12);
    y += 12;
    doc.text(`Safety score: ${Math.round(report.score)}/100`, 20, y);
    y += 10;
    const sumLines = doc.splitTextToSize(report.summary || '', 170);
    doc.text(sumLines, 20, y);
    y += sumLines.length * 6 + 8;
    doc.setFontSize(14);
    doc.text('Findings:', 20, y);
    doc.setFontSize(11);
    y += 8;
    (report.points || []).forEach((p) => {
      const lines = doc.splitTextToSize(`[${p.severity}] ${p.title}: ${p.description}`, 170);
      if (y + lines.length * 6 > 280) { doc.addPage(); y = 20; }
      doc.text(lines, 20, y);
      y += lines.length * 6 + 3;
    });
    doc.save('susorbus-report.pdf');
  };

  if (loading || isPending) {
    return <AnalyzingLoader />;
  }

  if (notFound || !report) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center text-center px-6">
        <p className="text-muted-foreground">{t('not_found')}</p>
        <Link to="/">
          <Button className="mt-4">{t('back_home')}</Button>
        </Link>
      </div>
    );
  }

  const isBus = report.verdict === 'bus';
  const Icon = typeIcon[report.input_type] || FileText;
  const d = report.details || {};
  // Worst first, so the reason for the verdict is the first thing read; the
  // checks that passed follow. Ties keep the order the engine found them in.
  const severityRank = { bad: 0, warning: 1, good: 2 };
  const points = [...(report.points || [])].sort(
    (a, b) => (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3)
  );
  const counts = {
    good: points.filter((p) => p.severity === 'good').length,
    warning: points.filter((p) => p.severity === 'warning').length,
    bad: points.filter((p) => p.severity === 'bad').length
  };
  const scoreLabel = report.score >= 75 ? t('safe') : report.score >= 50 ? t('caution') : t('dangerous');
  const created = report.created_date ? format(new Date(report.created_date), 'MMM d, yyyy • h:mm a') : '';

  return (
    <div className="min-h-screen bg-background text-foreground relative flex flex-col pt-safe">
      <div className="relative max-w-2xl mx-auto px-5 py-8 flex-1 w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-4 h-4" />
            {t('new_check')}
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <NerdModeToggle mode={nerdMode} onChange={setNerdMode} />
            <LanguageSwitcher />
            <Link
              to="/settings"
              aria-label="Settings"
              className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </Link>
            <ThemeToggle />
          </div>
        </div>

        {/* Verdict hero */}
        <div className="mb-6 border-b border-border pb-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <ScoreGauge score={report.score} verdict={report.verdict} label={scoreLabel} />
            <div className="flex-1 text-center sm:text-left">
              <VerdictDisplay verdict={report.verdict} />
              {(nerdMode === 'simple' || nerdMode === 'both') && report.simple_summary && (
                <div className="mt-4 leading-relaxed">
                  {nerdMode === 'both' && (
                    <span className="mr-2 font-mono text-xs text-muted-foreground">simple</span>
                  )}
                  <p className={nerdMode === 'both' ? 'inline text-foreground' : 'text-foreground'}>{report.simple_summary}</p>
                </div>
              )}
              {(nerdMode === 'nerd' || nerdMode === 'both') && (
                <div className={nerdMode === 'both' ? 'mt-2 leading-relaxed' : 'mt-4 leading-relaxed'}>
                  {nerdMode === 'both' && (
                    <span className="mr-2 font-mono text-xs text-muted-foreground">nerd</span>
                  )}
                  <p className={nerdMode === 'both' ? 'inline text-muted-foreground' : 'text-foreground'}>{report.summary}</p>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                  <Icon className="w-3 h-3" />
                  {t(typeLabelKey[report.input_type] || 'tab_text')}
                  {created && <span> · {created}</span>}
                </span>
              </div>
            </div>
          </div>

          {/* Action bar */}
          <div className="mt-6 flex flex-wrap gap-2 justify-center sm:justify-start">
            <Button variant="outline" size="sm" onClick={handleRerun} disabled={rerunning} className="border-border text-foreground hover:bg-secondary">
              <RotateCw className="w-3.5 h-3.5 mr-1.5" />
              {t('rerun_scan')}
            </Button>
            <Button variant="outline" size="sm" onClick={handleShare} className="border-border text-foreground hover:bg-secondary">
              <Share2 className="w-3.5 h-3.5 mr-1.5" />
              {t('share')}
            </Button>
            <Button variant="outline" size="sm" onClick={handleCopyVerdict} className="border-border text-foreground hover:bg-secondary">
              <Copy className="w-3.5 h-3.5 mr-1.5" />
              {t('copy_verdict')}
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf} className="border-border text-foreground hover:bg-secondary">
              <Download className="w-3.5 h-3.5 mr-1.5" />
              {t('export_pdf')}
            </Button>
          </div>
          <div className="mt-5">
            <ShareButtons report={report} />
          </div>
        </div>

        {/* Finding counts, set as one ruled strip */}
        <div className="mb-6 grid grid-cols-3 divide-x divide-border border-y border-border">
          {[
            { key: 'good', label: 'good', tone: 'text-emerald-600 dark:text-emerald-400' },
            { key: 'warning', label: 'warning', tone: 'text-amber-600 dark:text-amber-400' },
            { key: 'bad', label: 'bad', tone: 'text-red-600 dark:text-red-400' }
          ].map((c) => (
            <div key={c.key} className="py-3 text-center">
              <div className={`font-mono text-2xl font-semibold ${c.tone}`}>{counts[c.key]}</div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{c.label}</div>
            </div>
          ))}
        </div>

        {report.scan && (
          <ScanExtras scan={report.scan} score={report.score} verdict={report.verdict} mode={nerdMode} />
        )}

        {/* Safer alternatives for SUS websites */}
        {report.input_type === 'url' && report.url && !isBus && (
          <div className="mb-6">
            <AlternativesCard
              url={report.url}
              context={[report.preview_title, report.summary].filter(Boolean).join(' · ')}
            />
          </div>
        )}

        {/* Terms & privacy policy check */}
        {report.terms_privacy && (
          <div className="mb-6">
            <TermsPrivacyCard tp={report.terms_privacy} mode={nerdMode} />
          </div>
        )}

        {/* What was actually read from the page */}
        {report.input_type === 'url' && (report.scan?.scraped || report.source_code) && (
          <div className="mb-6">
            <ScrapedContent scraped={report.scan?.scraped} fallbackHtml={report.source_code} url={report.url} />
          </div>
        )}

        {/* Source code (HTML/code input) */}
        {(report.input_type === 'html' || report.input_type === 'code') && report.source_code && (
          <div className="mb-6">
            <SourceCodeViewer code={report.source_code} />
          </div>
        )}

        {/* Preview meta (URL) */}
        {report.input_type === 'url' && (report.preview_title || report.preview_description) && (
          <div className="mb-6 border-t border-border pt-5">
            <h2 className="mb-3 text-sm font-semibold text-foreground">{t('preview')}</h2>
            <h3 className="font-semibold text-foreground truncate">{report.preview_title || report.url}</h3>
            {report.preview_description && (
              <p className="mt-1 text-sm text-muted-foreground line-clamp-3">{report.preview_description}</p>
            )}
            {report.url && (
              <a
                href={report.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-xs text-indigo-500 dark:text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 font-mono break-all"
              >
                <ExternalLink className="w-3 h-3 shrink-0" />
                {report.url}
              </a>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="mb-5 flex gap-6 border-b border-border" role="tablist">
          {[
            { id: 'quick', label: t('score_tab') },
            { id: 'detailed', label: t('detailed_tab') }
          ].map((tb) => (
            <button
              key={tb.id}
              role="tab"
              aria-selected={tab === tb.id}
              tabIndex={tab === tb.id ? 0 : -1}
              onClick={() => setTab(tb.id)}
              className={`-mb-px border-b-2 pb-2.5 pt-1 text-sm transition-colors ${
                tab === tb.id
                  ? 'border-foreground font-semibold text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        {tab === 'quick' ? (
          <div className="space-y-3">
            <h2 className="mb-3 text-sm font-semibold text-foreground">{t('breakdown')}</h2>
            {points.map((p, i) => (
              <PointCard key={i} point={p} mode={nerdMode} />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-5 border-t border-border pt-5">
              <h2 className="text-sm font-semibold text-foreground">{t('full_report')}</h2>
              <DetailList icon={BadgeCheck} title={t('green_flags')} items={d.greenFlags} />
              <DetailList icon={ShieldAlert} title={t('red_flags')} items={d.redFlags} />
              <DetailList icon={Eye} title={t('data_collected')} items={d.dataCollected} />
              <DetailList icon={Eye} title={t('trackers')} items={d.trackers} />
              <DetailList icon={Server} title={t('technologies')} items={d.technologies} />
              {d.codeNotes && (
                <div>
                  <div className="flex items-center gap-2 mb-2 text-sm font-semibold text-foreground">
                    <Code2 className="w-4 h-4 text-muted-foreground" />
                    {t('code_notes')}
                  </div>
                  {(nerdMode === 'simple' || nerdMode === 'both') && d.simple_code_notes && (
                    <p className={cn('text-sm text-muted-foreground leading-relaxed', nerdMode === 'both' && 'mb-2')}>
                      {nerdMode === 'both' && <span className="mr-2 font-mono text-xs text-muted-foreground">simple</span>}
                      {d.simple_code_notes}
                    </p>
                  )}
                  {(nerdMode === 'nerd' || nerdMode === 'both') && (
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {nerdMode === 'both' && <span className="mr-2 font-mono text-xs text-muted-foreground">nerd</span>}
                      {d.codeNotes}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">{t('all_findings')}</h2>
              {points.map((p, i) => (
                <PointCard key={i} point={p} mode={nerdMode} />
              ))}
            </div>

            {report.input_content && (
              <div className="border-t border-border pt-5">
                <h2 className="mb-3 text-sm font-semibold text-foreground">{t('original_input')}</h2>
                <pre className="text-xs text-muted-foreground font-mono whitespace-pre-wrap break-all max-h-60 overflow-auto">
                  {report.input_content}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Site owner: fix-it prompt */}
        <div className="mt-6">
          <SiteOwnerFixPrompt report={report} />
        </div>
      </div>

      <div className="relative max-w-2xl mx-auto px-5 w-full pb-safe">
        <Footer />
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-lg border border-border bg-popover text-popover-foreground px-4 py-2 text-sm shadow-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-500" />
          {toast}
        </div>
      )}
    </div>
  );
}