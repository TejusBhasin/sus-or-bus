import React, { useEffect, useState } from 'react';
import { Download, Palette, Type, ShieldCheck, ImageOff } from 'lucide-react';
import Footer from '@/components/susbus/Footer';

// Brand page.
//
// The owner's master logo is dropped into public/brand/ and picked up here: the
// page checks for it on load and only offers the download group once the file is
// actually there. Until then it shows the existing SUS/BUS typographic mark and
// says plainly that it is temporary. No logo is invented and presented as final.

const LOGO_CANDIDATES = ['/brand/logo.svg', '/brand/logo.png'];
const DOWNLOADS = [
  { label: 'SVG (vector)', file: '/brand/logo.svg' },
  { label: 'PNG 1024', file: '/brand/logo-1024.png' },
  { label: 'PNG 512', file: '/brand/logo-512.png' },
  { label: 'Brand kit (ZIP)', file: '/brand/brand-kit.zip' }
];

const SWATCHES = [
  { name: 'Background', className: 'bg-background border border-border' },
  { name: 'Foreground', className: 'bg-foreground' },
  { name: 'Primary', className: 'bg-primary' },
  { name: 'Muted', className: 'bg-muted' },
  { name: 'Border', className: 'bg-border' },
  { name: 'Destructive', className: 'bg-destructive' }
];

function toHex(value) {
  const match = String(value || '').match(/\d+/g);
  if (!match || match.length < 3) return '';
  return `#${match
    .slice(0, 3)
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function PlaceholderMark({ size = 'lg' }) {
  return (
    <span
      className={`font-black tracking-tighter ${size === 'lg' ? 'text-5xl' : 'text-2xl'}`}
      aria-label="Sus or Bus logo (temporary placeholder)"
    >
      <span className="text-red-500">S</span>
      <span className="text-emerald-500">B</span>
    </span>
  );
}

export default function Brand() {
  const [logo, setLogo] = useState(null);
  const [checked, setChecked] = useState(false);
  const [hexes, setHexes] = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const candidate of LOGO_CANDIDATES) {
        try {
          const res = await fetch(candidate, { method: 'HEAD' });
          if (res.ok && !cancelled) {
            setLogo(candidate);
            break;
          }
        } catch {
          // keep looking
        }
      }
      if (!cancelled) setChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // The real colours, read from the live tokens rather than guessed.
  useEffect(() => {
    const read = {};
    for (const swatch of SWATCHES) {
      const probe = document.createElement('div');
      probe.className = swatch.className;
      probe.style.display = 'none';
      document.body.appendChild(probe);
      read[swatch.name] = toHex(window.getComputedStyle(probe).backgroundColor);
      document.body.removeChild(probe);
    }
    setHexes(read);
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Brand</p>
      <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-foreground">Sus or Bus brand kit</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Is it bussin or sus? Sus or Bus gives a plain-language safety verdict on a link, message or page.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-center rounded-xl border border-border bg-background p-10">
          {logo ? (
            <img src={logo} alt="Sus or Bus logo" className="h-16 w-auto" />
          ) : (
            <PlaceholderMark />
          )}
        </div>
        <div className="flex items-center justify-center rounded-xl border border-border bg-foreground p-10">
          {logo ? (
            <img src={logo} alt="Sus or Bus logo on a dark background" className="h-16 w-auto" />
          ) : (
            <PlaceholderMark />
          )}
        </div>
      </div>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Download className="h-4 w-4" /> Download the logo
        </h2>
        {logo ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {DOWNLOADS.map((item) => (
              <a
                key={item.file}
                href={item.file}
                download
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium transition-colors hover:bg-secondary/60"
              >
                <Download className="h-4 w-4" />
                {item.label}
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
            <ImageOff className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The final logo file has not been added yet. The mark shown above is a temporary placeholder, not the official logo.
              Once the master file is in place, the SVG, PNG and ZIP downloads appear here automatically.
            </span>
          </p>
        )}
        {!checked && <p className="mt-2 text-xs text-muted-foreground">Checking for the logo file…</p>}
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4" /> Using the mark
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>Keep clear space around the logo equal to at least the height of the S on every side.</li>
          <li>Minimum size: 24px tall on screen, 10mm in print.</li>
          <li>Do not recolour it, stretch it, rotate it, or add shadows, glows or outlines.</li>
          <li>Do not place it on a busy photo or a low-contrast background; use the light or dark version.</li>
          <li>Do not use the mark to imply that Sus or Bus endorses a product or site.</li>
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Palette className="h-4 w-4" /> Palette
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">Read from the live site tokens, so these are the real values.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SWATCHES.map((swatch) => (
            <div key={swatch.name} className="rounded-lg border border-border p-2">
              <div className={`h-10 w-full rounded ${swatch.className}`} />
              <p className="mt-2 text-xs font-medium text-foreground">{swatch.name}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{hexes[swatch.name] || '—'}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Type className="h-4 w-4" /> Typography
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          The site uses the system sans-serif stack for both headings and body text, so nothing has to be downloaded to render it
          correctly. Headings are set heavy and tight; body text stays regular with generous line height.
        </p>
      </section>

      <section className="mt-8 rounded-lg border border-border bg-muted/40 p-4">
        <p className="text-sm font-semibold text-foreground">One-line description</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Sus or Bus checks a link, message or page and tells you, in plain words, whether it is safe or suspicious.
        </p>
      </section>

      <div className="mt-10">
        <Footer />
      </div>
    </div>
  );
}