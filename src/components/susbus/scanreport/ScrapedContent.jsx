import React, { useState } from 'react';
import { FileText, Code2, Copy, Check, ExternalLink } from 'lucide-react';

export default function ScrapedContent({ scraped, fallbackHtml = '', url = '' }) {
  const [tab, setTab] = useState('text');
  const [copied, setCopied] = useState(false);

  const text = scraped?.text || '';
  const html = scraped?.html || fallbackHtml || '';
  if (!text && !html) return null;

  const value = tab === 'text' ? text : html;

  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-2xl border border-border bg-card/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
          <FileText className="w-3.5 h-3.5" />
          Scraped from the page
        </div>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1 min-h-11 text-xs text-muted-foreground hover:text-foreground font-mono transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="px-4 pt-3 text-sm text-foreground">
        {scraped?.title && <p className="font-semibold leading-snug">{scraped.title}</p>}
        {scraped?.description && <p className="mt-1 text-muted-foreground leading-relaxed">{scraped.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-muted-foreground">
          <span>{scraped?.wordCount || 0} words read</span>
          {scraped?.html && <span>{scraped.html.length.toLocaleString()} characters of HTML</span>}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-indigo-500 dark:text-indigo-400 hover:underline break-all"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              open the site
            </a>
          )}
        </div>
      </div>

      {scraped?.headings?.length > 0 && (
        <div className="mt-3 px-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Headings found</p>
          <ul className="mt-1 space-y-0.5 text-sm text-foreground/90">
            {scraped.headings.slice(0, 6).map((h, i) => <li key={i}>• {h}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-3 flex gap-1 border-t border-border px-4 pt-3" role="tablist">
        {[
          { id: 'text', label: 'Readable text', icon: FileText },
          { id: 'html', label: 'HTML source', icon: Code2 }
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 min-h-11 rounded-md px-3 text-xs font-medium transition-colors ${
                active ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-border p-4 text-xs font-mono text-muted-foreground">
        {value || 'Nothing was recovered from this page.'}
      </pre>
    </div>
  );
}