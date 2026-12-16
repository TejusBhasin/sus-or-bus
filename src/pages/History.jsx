import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';
import RecentReports from '@/components/susbus/RecentReports';
import { getRememberedReports } from '@/lib/myReports';

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export default function History() {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    loadPage();
  }, []); // eslint-disable-line

  // Only the verdicts this device created. Reports are written by the scanner,
  // not by a signed-in person, so the id list kept on the device is what makes
  // this list the visitor's own instead of everyone's.
  async function loadPage() {
    const ids = getRememberedReports();
    if (ids.length === 0) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const page = await base44.entities.Report.filter(
        { id: { $in: ids } },
        { sort: '-created_date', limit: 200 }
      );
      setItems(page.items);
    } finally {
      setLoading(false);
    }
  }

  // Export: pull every saved report (in pages) and build one CSV file
  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const ids = getRememberedReports();
      if (ids.length === 0) return;
      const page = await base44.entities.Report.filter(
        { id: { $in: ids } },
        {
          sort: '-created_date',
          limit: 200,
          fields: ['input_type', 'url', 'input_content', 'verdict', 'score', 'simple_summary', 'summary', 'created_date']
        }
      );
      const rows = page.items;
      const lines = [['Date', 'Type', 'Target', 'Verdict', 'Score', 'Summary'].join(',')];
      for (const r of rows) {
        lines.push(
          [
            r.created_date,
            r.input_type,
            r.url || (r.input_content || '').slice(0, 150),
            r.verdict,
            Math.round(r.score || 0),
            r.simple_summary || r.summary || ''
          ]
            .map(csvCell)
            .join(',')
        );
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'susorbus-verdicts.csv';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="max-w-2xl mx-auto px-5 py-8 pb-safe">
        <h1 className="text-3xl font-black tracking-tighter">Report history</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The verdicts saved on this device, newest first. Nobody else's checks appear here, and you can download yours as a CSV.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            View your threat landscape dashboard →
          </Link>

          <Button
            onClick={exportCsv}
            disabled={exporting || !items || items.length === 0}
            className="w-full shrink-0 sm:w-auto"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Download className="w-4 h-4 mr-2" />
            )}
            {exporting ? 'Preparing CSV…' : 'Download all as CSV'}
          </Button>
        </div>

        {items && items.length === 0 && !loading && (
          <p className="mt-8 text-sm text-muted-foreground">
            No reports yet — run a check from the home page first.
          </p>
        )}

        {items && items.length > 0 && (
          <div className="mt-6">
            <RecentReports reports={items} />
          </div>
        )}

        {loading && (
          <div className="mt-6 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        )}

        <Footer />
      </div>
    </div>
  );
}