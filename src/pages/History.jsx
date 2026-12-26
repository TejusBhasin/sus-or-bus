import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Download, Loader2, RotateCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import TopNav from '@/components/susbus/TopNav';
import Footer from '@/components/susbus/Footer';
import RecentReports from '@/components/susbus/RecentReports';
import { getRememberedReports, rememberReport, forgetReport } from '@/lib/myReports';
import { analyzeContent } from '@/lib/analyzeContent';
import { invoke } from '@/lib/backend';

// Reports are readable through one function only: the entity itself is
// admin-only, because a report holds the exact text a visitor pasted in. The
// function answers with nothing but the reports whose ids this device asks for.
async function fetchReports(ids) {
  if (!ids || ids.length === 0) return [];
  const res = await invoke('getReport', { ids });
  return res?.data?.reports || [];
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export default function History() {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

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
      setItems(await fetchReports(ids));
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
      const rows = await fetchReports(ids);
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

  // A report is a snapshot: it keeps the rules it was scored with. This runs the
  // saved site checks again under the current rules and swaps each entry for the
  // fresh verdict. One failure leaves that entry exactly as it was.
  async function recheckAll() {
    if (rechecking) return;
    setRechecking(true);
    setProgress({ done: 0, total: 0 });
    try {
      const ids = getRememberedReports();
      const targets = (await fetchReports(ids))
        .filter((r) => r.input_type === 'url' && r.url)
        .slice(0, 30);
      setProgress({ done: 0, total: targets.length });
      for (let i = 0; i < targets.length; i += 1) {
        const report = targets[i];
        try {
          const res = await analyzeContent({ inputType: 'url', content: report.url });
          const newId = res?.data?.reportId;
          if (newId) {
            rememberReport(newId);
            forgetReport(report.id);
          }
        } catch {
          // keep the old verdict for this one
        }
        setProgress({ done: i + 1, total: targets.length });
      }
      await loadPage();
    } finally {
      setRechecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="max-w-2xl mx-auto px-5 py-8 pb-safe">
        <h1 className="text-3xl font-black tracking-tighter">Report history</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The verdicts saved on this device, newest first. On device and/or account checks only, and you can download yours as a CSV.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            View your threat landscape dashboard →
          </Link>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              variant="outline"
              onClick={recheckAll}
              disabled={rechecking || exporting || !items || items.length === 0}
              className="w-full shrink-0 sm:w-auto"
            >
              {rechecking ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RotateCw className="w-4 h-4 mr-2" />
              )}
              {rechecking
                ? `Re-checking ${progress.done} of ${progress.total}…`
                : 'Re-check with current rules'}
            </Button>
            <Button
              onClick={exportCsv}
              disabled={exporting || rechecking || !items || items.length === 0}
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