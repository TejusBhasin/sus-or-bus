import React, { useEffect, useState } from 'react';
import { Download, Palette, Type, ShieldCheck } from 'lucide-react';
import Footer from '@/components/susbus/Footer';

// The owner's master logo lives in public storage, so the page shows the real
// file and offers that same file for download. No placeholder, no invented mark.

const LOGO_URL =
  'https://base44.app/api/apps/6a9a1e7f1cdbe5cf35b257a9/files/mp/public/6a9a1e7f1cdbe5cf35b257a9/7df9a0e180b503f66ae03f578d3e2697_sus-or-bus-mark.png';

// The three brand colours first, then the theme tokens.
const SWATCHES = [
  { name: 'Sus red', className: 'bg-red-500' },
  { name: 'Bus green', className: 'bg-emerald-500' },
  { name: 'Purple', className: 'bg-indigo-500' },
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

export default function Brand() {
  const [hexes, setHexes] = useState({});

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
          <img src={LOGO_URL} alt="Sus or Bus logo" className="h-24 w-auto" />
        </div>
        <div className="flex items-center justify-center rounded-xl border border-border bg-foreground p-10">
          <img
            src={LOGO_URL}
            alt="Sus or Bus logo on a dark background"
            className="h-16 w-auto rounded-lg bg-white p-2"
          />
        </div>
      </div>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Download className="h-4 w-4" /> Download the logo
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={LOGO_URL}
            download="sus-or-bus-logo.png"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium transition-colors hover:bg-secondary/60"
          >
            <Download className="h-4 w-4" />
            PNG 1024
          </a>
        </div>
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
        <p className="mt-1 text-xs text-muted-foreground">
          Read from the live site, so these are the real values: the three brand colours and the theme tokens.
        </p>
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