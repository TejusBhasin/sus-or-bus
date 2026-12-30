import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { analyzeContent } from '@/lib/analyzeContent';
import { base44 } from '@/api/base44Client';
import { setPendingReport, getAnalyzeError, clearAnalyzeError } from '@/lib/pendingReport';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Globe, Code2, FileText, FileUp, Mail, ShieldAlert, Sparkles, Settings, UserPlus, Scale, Image as ImageIcon, Lock } from 'lucide-react';
import { getSession } from '@/lib/auth/session';
import LanguageSwitcher from '@/components/susbus/LanguageSwitcher';
import ThemeToggle from '@/components/susbus/ThemeToggle';
import PullToRefresh from '@/components/susbus/PullToRefresh';
import DocumentUpload from '@/components/susbus/DocumentUpload';
import AccountOnlyPanel from '@/components/susbus/AccountOnlyPanel';
import Footer from '@/components/susbus/Footer';
import HomeSections from '@/components/susbus/HomeSections';
import OurStory from '@/components/susbus/OurStory';
import ScrollDownButton from '@/components/susbus/ScrollDownButton';
import { useLanguage } from '@/lib/i18n';
import { detectInputType } from '@/lib/detectInputType';

const inputTypes = [
  { id: 'url', labelKey: 'tab_url', icon: Globe, placeholderKey: 'ph_url' },
  { id: 'html', labelKey: 'tab_html', icon: Code2, placeholderKey: 'ph_html', needsAccount: true },
  { id: 'code', labelKey: 'tab_code', icon: Code2, placeholderKey: 'ph_code', needsAccount: true },
  { id: 'email', labelKey: 'tab_email', icon: Mail, placeholderKey: 'ph_email' },
  { id: 'text', labelKey: 'tab_text', icon: FileText, placeholderKey: 'ph_text' },
  { id: 'terms', labelKey: 'tab_terms', icon: Scale, placeholderKey: 'ph_terms', needsAccount: true },
  { id: 'document', labelKey: 'tab_doc', icon: FileUp, placeholderKey: 'ph_doc', needsAccount: true },
  { id: 'image', labelKey: 'tab_image', icon: ImageIcon, placeholderKey: 'ph_image', needsAccount: true }
];

const DOC_ACCEPT = '.pdf,.txt,.md,.doc,.docx,.rtf,.html,.csv,.json';

// The server keeps these five behind a signed-in account, so the page says so
// before anything is typed, uploaded or sent.
const needsAccount = (typeId) => !!inputTypes.find((type) => type.id === typeId)?.needsAccount;

// What was typed, kept for the moment a check is refused: coming back to the
// home page must not mean retyping a long paste.
const LAST_INPUT_KEY = 'sb_last_check_input';

export default function Home() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  // A link can arrive with the check pre-filled: /?type=url&content=...
  const [content, setContent] = useState(() => new URLSearchParams(window.location.search).get('content') || '');
  const [inputType, setInputType] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('type');
    return inputTypes.some((type) => type.id === requested) ? requested : 'url';
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [docFile, setDocFile] = useState(null);
  // The account the extension and this site share: without one, the five
  // account-only kinds show a sign-in step instead of an input.
  const [signedIn] = useState(() => !!getSession());

  useEffect(() => {
    // The URL and Text boxes are an explicit choice: a word like "free" must
    // never flip the box while someone is typing a link. Detection only helps
    // the specialist tabs, where a paste usually reveals what it really is.
    if (inputType === 'url' || inputType === 'text') return;
    if (inputType !== 'document' && inputType !== 'image' && content.trim().length > 6) {
      const detected = detectInputType(content);
      // Never move a signed-out visitor into a kind that would only ask them to
      // sign in: the paste stays where they put it.
      if (detected === inputType || (needsAccount(detected) && !signedIn)) return;
      setInputType(detected);
    }
  }, [content]); // eslint-disable-line

  useEffect(() => {
    const err = getAnalyzeError();
    if (!err) return;
    setError(err);
    clearAnalyzeError();
    // The check was refused: put back what was typed, so a long paste is not
    // lost on the way back from the report route.
    try {
      const saved = JSON.parse(sessionStorage.getItem(LAST_INPUT_KEY) || 'null');
      if (saved && typeof saved.content === 'string' && saved.content) {
        setContent(saved.content);
        if (inputTypes.some((type) => type.id === saved.inputType)) setInputType(saved.inputType);
      }
    } catch {
      /* nothing saved: nothing to restore */
    }
  }, []);

  const handleAnalyze = async () => {
    if (loading) return;
    // Nothing is uploaded or sent for an account-only kind while signed out:
    // the visitor is asked to sign in first, here rather than after a refusal.
    if (needsAccount(inputType) && !signedIn) return;
    setError('');
    // Kept before the request leaves, so a refused check comes back with the
    // paste still in the box.
    try {
      sessionStorage.setItem(LAST_INPUT_KEY, JSON.stringify({ inputType, content }));
    } catch {
      /* private mode: the paste just is not remembered */
    }
    if (inputType === 'document' || inputType === 'image') {
      if (!docFile) return;
      setLoading(true);
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file: docFile });
        const promise = analyzeContent({
          inputType,
          content: docFile.name,
          fileName: docFile.name,
          fileUrl: file_url
        }).then((res) => {
          if (res.data?.error) throw new Error(res.data.error);
          return res;
        });
        promise.catch(() => {}); // rejection is surfaced on the report route
        setPendingReport(promise);
        navigate('/report/pending');
      } catch {
        setError('Could not upload the file — please try again.');
        setLoading(false);
      }
      return;
    }
    if (!content.trim()) return;
    setLoading(true);
    const promise = analyzeContent({ inputType, content }).then((res) => {
      if (res.data?.error) throw new Error(res.data.error);
      return res;
    });
    promise.catch(() => {}); // rejection is surfaced on the report route
    setPendingReport(promise);
    navigate('/report/pending');
  };

  const activeType = inputTypes.find((type) => type.id === inputType);
  // Signed out on one of the account-only kinds: the sign-in step replaces the
  // input, so a file is never uploaded before the refusal.
  const gated = !!activeType?.needsAccount && !signedIn;

  return (
    <div className="min-h-screen bg-background text-foreground relative flex flex-col pt-safe">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full bg-indigo-600/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-40 w-[500px] h-[500px] rounded-full bg-emerald-500/5 blur-[120px]" />
      </div>

      <ScrollDownButton />

      <PullToRefresh onRefresh={() => { setContent(''); setError(''); setInputType('url'); setDocFile(null); }}>
      <div className="relative max-w-2xl mx-auto px-5 py-8 flex-1 w-full">
        <div className="flex items-center justify-between gap-3 mb-10">
          <LanguageSwitcher />
          <div className="flex items-center gap-2">
            <Link
              to="/account"
              aria-label="Account"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-2.5 sm:px-3 rounded-lg border border-border bg-card/60 backdrop-blur text-xs text-foreground hover:bg-secondary/70 transition-colors"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden font-mono sm:inline">
                {localStorage.getItem('sb_account') ? 'Account' : 'Create an account'}
              </span>
            </Link>
            <Link
              to="/settings"
              aria-label="Settings"
              className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg border border-border bg-card/60 backdrop-blur text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-5">
            <ShieldAlert className="w-4 h-4" />
            {t('badge')}
          </div>
          <h1 className="text-5xl sm:text-6xl font-black tracking-tighter leading-[0.95]">
            <span className="text-red-500 dark:text-red-400">Sus</span>
            <span className="text-muted-foreground/60 mx-2">or</span>
            <span className="text-emerald-500 dark:text-emerald-400">Bus</span>
          </h1>
          <p className="mt-5 text-muted-foreground text-base sm:text-lg max-w-md mx-auto leading-relaxed">
            {t('tagline')}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 backdrop-blur p-5 shadow-2xl">
          <div className="flex flex-wrap gap-1.5 mb-4">
            {inputTypes.map((type) => {
              const Icon = type.icon;
              const active = type.id === inputType;
              return (
                <button
                  key={type.id}
                  onClick={() => setInputType(type.id)}
                  title={type.needsAccount && !signedIn ? 'Needs a Sus or Bus account' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg min-h-11 px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary/60 text-muted-foreground hover:text-foreground hover:bg-secondary'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t(type.labelKey)}
                  {type.needsAccount && !signedIn && (
                    <Lock className={`w-3 h-3 ${active ? 'opacity-70' : 'opacity-50'}`} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {gated ? (
            <AccountOnlyPanel label={t(activeType.labelKey)} />
          ) : inputType === 'document' || inputType === 'image' ? (
            <DocumentUpload
              file={docFile}
              onSelect={setDocFile}
              onClear={() => setDocFile(null)}
              accept={inputType === 'image' ? 'image/*' : DOC_ACCEPT}
              uploadKey={inputType === 'image' ? 'upload_image' : 'upload_doc'}
              typesKey={inputType === 'image' ? 'image_types' : 'doc_types'}
            />
          ) : inputType === 'url' ? (
            // A real URL field: the browser offers its address suggestions
            // here, which a multi-line box never gets.
            <input
              type="url"
              name="url"
              autoComplete="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t(activeType?.placeholderKey)}
              className="w-full h-12 rounded-lg border border-border bg-background/60 px-3 text-foreground placeholder:text-muted-foreground font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAnalyze();
                }
              }}
            />
          ) : (
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t(activeType?.placeholderKey)}
              className="min-h-[140px] resize-y bg-background/60 border-border text-foreground placeholder:text-muted-foreground font-mono text-sm focus-visible:ring-ring"
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleAnalyze();
              }}
            />
          )}

          {error && <p className="mt-3 text-sm text-red-500 dark:text-red-400">{error}</p>}

          {!gated && (
            <>
              <Button
                onClick={handleAnalyze}
                disabled={loading || (inputType === 'document' || inputType === 'image' ? !docFile : !content.trim())}
                className="mt-4 w-full h-12 text-base font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    {t('analyzing')}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    {t('run_check')}
                  </>
                )}
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground font-mono">{t('shortcut')}</p>
            </>
          )}
        </div>

        <OurStory />
      </div>

      </PullToRefresh>

      <div className="relative max-w-2xl mx-auto px-5 w-full pb-safe">
        <HomeSections />
        <Footer />
      </div>
    </div>
  );
}