import React, { useEffect, useState } from 'react';
import { invoke } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

const DISMISS_KEY = 'sb_announcement_seen';

// The owner writes an announcement in the ExtensionConfig dataset and picks
// where it pops up (app, website, extension, or all). This is the site's half:
// it shows notes aimed at the app or the website, once per visitor per note.
export default function AnnouncementPopup() {
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    invoke('extensionConfig')
      .then((res) => {
        const data = res?.data ?? res;
        const text = String(data?.config?.site_announcement || '').trim();
        if (!alive || !text) return;
        let seen = '';
        try {
          seen = localStorage.getItem(DISMISS_KEY) || '';
        } catch {
          // private mode: the note simply shows again next visit
        }
        if (seen === text) return;
        setNote(text);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, note);
    } catch {
      // ignore
    }
    setNote('');
  };

  if (!note) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-4 pb-24 sm:items-center sm:pb-4"
      role="dialog"
      aria-modal="true"
      aria-label="Announcement"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">announcement</span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground">{note}</p>
        <Button type="button" className="mt-4 w-full" onClick={dismiss}>
          Got it
        </Button>
      </div>
    </div>
  );
}