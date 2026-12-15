import React from 'react';

const card = 'rounded-lg border border-border bg-card p-4';
const heading = 'text-xs font-bold uppercase tracking-widest text-muted-foreground';

function Flag({ on, children, tone }) {
  const cls = on
    ? tone === 'bad'
      ? 'border-red-500/40 text-red-600 dark:text-red-400'
      : 'border-amber-500/40 text-amber-600 dark:text-amber-400'
    : 'border-border text-muted-foreground';
  return <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider ${cls}`}>{children}</span>;
}

function Services({ services }) {
  if (!services.length) return null;
  return (
    <div className={card}>
      <h3 className={heading}>Third-party services on the page</h3>
      <div className="mt-2 space-y-2">
        {services.map((s) => (
          <div key={s.domain} className="text-xs">
            <p className="font-mono text-foreground break-all">
              {s.provider || s.domain} <span className="text-muted-foreground">({s.domain})</span>
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span className="rounded border border-border px-1.5 py-0.5">{s.category}</span>
              {s.isTracker && <Flag on tone="bad">tracker</Flag>}
              {s.confidence && <span>confidence: {s.confidence}</span>}
            </p>
            {s.description && <p className="mt-1 leading-relaxed text-muted-foreground">{s.description}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Scripts({ scripts }) {
  if (!scripts || !scripts.total) return null;
  const origins = scripts.distinctOrigins || [];
  return (
    <div className={`${card} mt-3`}>
      <h3 className={heading}>Scripts loaded</h3>
      <p className="mt-2 font-mono text-xs text-muted-foreground">
        {scripts.total} total · {scripts.external} external · {scripts.inline} inline
      </p>
      {origins.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {origins.map((o) => (
            <span key={o} className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground break-all">{o}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function Forms({ forms }) {
  if (!forms.length) return null;
  return (
    <div className={`${card} mt-3`}>
      <h3 className={heading}>Forms and where they send data</h3>
      <div className="mt-2 space-y-2">
        {forms.map((f, i) => (
          <div key={i} className="text-xs">
            <p className="font-mono text-foreground break-all">
              {f.method} → {f.destinationUrl || f.action || 'this page'}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {(f.inputs || []).map((input, j) => (
                <span key={j} className="rounded border border-border px-1.5 py-0.5">{input}</span>
              ))}
              {f.hasPassword && <Flag on tone="bad">password field</Flag>}
              {f.isCrossOrigin && <Flag on tone="bad">cross-origin</Flag>}
              {f.isInsecure && <Flag on tone="bad">plain HTTP</Flag>}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Frames({ iframes }) {
  if (!iframes.length) return null;
  return (
    <div className={`${card} mt-3`}>
      <h3 className={heading}>Embedded frames</h3>
      <div className="mt-2 space-y-1.5">
        {iframes.map((f, i) => (
          <p key={i} className="font-mono text-xs text-muted-foreground break-all">
            {f.frameHost || f.src || 'inline frame'}
            {f.isThirdParty ? ' · third party' : ' · same site'}
            {f.sandbox ? ' · sandboxed' : ''}
          </p>
        ))}
      </div>
    </div>
  );
}

// The technical evidence behind the verdict: every third party, script, form
// and frame the scan actually saw, not just the ones that moved the score.
export default function NerdEvidence({ scan }) {
  const services = scan?.services || [];
  const forms = scan?.forms || [];
  const iframes = scan?.iframes || [];
  const scripts = scan?.scripts;
  if (!services.length && !forms.length && !iframes.length && !scripts?.total) return null;
  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground border-b border-border pb-2 mb-3">
        Raw evidence
      </h2>
      <Services services={services} />
      <Scripts scripts={scripts} />
      <Forms forms={forms} />
      <Frames iframes={iframes} />
    </section>
  );
}