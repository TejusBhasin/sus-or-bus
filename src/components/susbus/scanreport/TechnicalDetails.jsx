import React from 'react';
import { Link } from 'react-router-dom';

function day(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function Row({ label, children }) {
  return (
    <div className="text-xs">
      <span className="font-mono font-bold text-foreground">{label}:</span>{' '}
      <span className="font-mono text-muted-foreground break-all">{children}</span>
    </div>
  );
}

function TrustBlock({ trust }) {
  const cert = trust.certificate || {};
  const reg = trust.registration || {};
  const reviews = trust.reviews || {};
  const certRead = String(cert.status || '').startsWith('read');
  const certText = certRead
    ? [
        cert.issuer ? `issued by ${cert.issuer}` : 'issuer not listed',
        cert.latestExpiry ? `newest expires ${day(cert.latestExpiry)}` : '',
        cert.records ? `${cert.records} certificate record${cert.records === 1 ? '' : 's'}` : ''
      ]
        .filter(Boolean)
        .join(' • ')
    : cert.status;
  const regRead = String(reg.status || '').startsWith('read');
  const corr = trust.corroboration || {};
  const feed = corr.phishingFeed || {};
  const archive = corr.webArchive || {};
  const mail = corr.mailRecords || {};
  return (
    <div className="mt-3 rounded-lg border border-border bg-card p-4">
      <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
        Certificate, registry and reviews
      </h3>
      <div className="mt-2 space-y-1.5">
        <Row label="Encrypted connection">{trust.encrypted ? 'yes, certificate validated for this hostname' : 'no'}</Row>
        <Row label="Certificate">{certText}</Row>
        {certRead && cert.firstIssued && <Row label="First certificate logged">{day(cert.firstIssued)}</Row>}
        <Row label="Registration">
          {regRead
            ? `${reg.domain} registered ${day(reg.registered)}${reg.ageDays !== null && reg.ageDays !== undefined ? ` (${reg.ageDays} days ago)` : ''}${reg.registrar ? ` via ${reg.registrar}` : ''}`
            : reg.status}
        </Row>
        {corr.domain && (
          <>
            <Row label="Phishing feed">
              {feed.hit
                ? `listed right now: ${feed.hit}`
                : String(feed.status || '').startsWith('checked')
                  ? `not listed (${Number(feed.entries || 0).toLocaleString('en-US')} addresses checked ${day(feed.checkedAt)})`
                  : feed.status}
            </Row>
            <Row label="Web archive">
              {archive.status === 'captured' ? `first capture ${day(archive.firstCapture)}` : archive.status}
            </Row>
            <Row label="Mail records">
              {String(mail.status || '').startsWith('read')
                ? `${mail.mailServers} mail server record${mail.mailServers === 1 ? '' : 's'} • SPF ${mail.spf ? 'published' : 'not published'} • DMARC ${mail.dmarcPolicy || 'not published'}`
                : mail.status}
            </Row>
          </>
        )}
        {reviews.sources && reviews.sources.length > 0 ? (
          <>
            {reviews.sources.map((s) => (
              <div key={s.url} className="text-xs">
                <span className="font-mono font-bold text-foreground">{s.name}:</span>{' '}
                <span className="font-mono text-muted-foreground">
                  {Number(s.rating).toFixed(1)}/5 from {Number(s.reviews).toLocaleString('en-US')} reviews —{' '}
                </span>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
                >
                  read them
                </a>
                {' · '}
                <Link
                  to={`/?type=url&content=${encodeURIComponent(s.url)}`}
                  className="font-mono text-foreground underline decoration-dotted underline-offset-2"
                >
                  check it first
                </Link>
              </div>
            ))}
            <p className="pt-1 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400">
              {reviews.sources[0].name} is a third-party review site we do not control, and it may or may not be safe
              itself. Check it before you visit it: "check it first" opens a scan of that exact address already filled
              in, so all you have to do is press Run check.
            </p>
          </>
        ) : (
          <Row label="Reviews">{reviews.status || 'no independent review profile found'}</Row>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Certificate records come from the public certificate transparency logs, registration from the domain's own
        registry record (RDAP), and reviews from the review site's public page. The phishing feed is OpenPhish's public
        list, mail records are read over public DNS, and the archive dates come from the Internet Archive. No reputation
        vendor or API key is used.
      </p>
    </div>
  );
}

export default function TechnicalDetails({ headers, chain, trust }) {
  const headerEntries = Object.entries(headers || {});
  const hops = (Array.isArray(chain) ? chain : [])
    .map((c) => (typeof c === 'string' ? c : c?.url || c?.href || ''))
    .filter(Boolean);
  if (headerEntries.length === 0 && hops.length <= 1 && !trust) return null;
  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground border-b border-border pb-2 mb-3">
        Technical appendix
      </h2>
      {headerEntries.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Security response headers</h3>
          <div className="mt-2 space-y-1.5">
            {headerEntries.map(([h, v]) => (
              <div key={h} className="text-xs">
                <span className="font-mono font-bold text-foreground">{h}:</span>{' '}
                <span className="font-mono text-muted-foreground break-all">{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {trust && <TrustBlock trust={trust} />}
      {hops.length > 1 && (
        <div className="mt-3 rounded-lg border border-border bg-card p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Redirect chain</h3>
          <ol className="mt-2 space-y-1 text-xs font-mono text-muted-foreground break-all">
            {hops.map((u, i) => <li key={i}>{i + 1}. {u}</li>)}
          </ol>
        </div>
      )}
    </section>
  );
}