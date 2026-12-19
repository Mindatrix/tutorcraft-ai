'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { filterTopics, HELP_TOPICS } from './helpData';

// The tutor's "Trợ giúp tài khoản & bảo mật" drawer (owner, 08/12/2026), opened from the shield in
// the tutor header. It slides over the page without leaving it; closes with the X, Esc or a click
// outside; keyboard focus stays inside while it is open and goes back to the shield after.

export default function HelpPanel({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => filterTopics(HELP_TOPICS, query), [query]);

  useEffect(() => {
    search.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      // Keep Tab inside the drawer.
      const items = [...panel.current.querySelectorAll<HTMLElement>('a[href], button, input, summary')].filter((el) => !el.hasAttribute('disabled'));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div aria-hidden className="absolute inset-0 bg-black/60" onClick={onClose} data-help-backdrop />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        className="relative flex h-full w-[calc(100%-2.5rem)] max-w-md flex-col border-l-4 border-amber-300 bg-slate-900 text-slate-100 shadow-[-8px_0_0_rgb(0_0_0/.35)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Gia sư</p>
            <h2 id="help-title" className="text-xl font-extrabold text-white">Trợ giúp tài khoản & bảo mật</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng trợ giúp" className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-slate-500 text-slate-100 hover:border-amber-300">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="border-b border-white/10 p-4">
          <label htmlFor="help-search" className="sr-only">Tìm tình huống</label>
          <div className="flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-950 px-3 focus-within:border-amber-300">
            <Search size={18} aria-hidden className="shrink-0 text-slate-400" />
            <input
              ref={search}
              id="help-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 60))}
              placeholder="Tìm: quên PIN, khoá, in thẻ…"
              autoComplete="off"
              className="min-h-11 w-full min-w-0 bg-transparent text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          <p className="mt-2 text-xs text-slate-400" aria-live="polite">{query ? `${shown.length} tình huống` : 'Bấm vào một tình huống để xem các bước.'}</p>
        </div>
        <ul className="flex-1 space-y-2 overflow-y-auto p-4" aria-label="Các tình huống">
          {shown.map((t) => (
            <li key={t.id}>
              <details className="group rounded-lg border border-white/10 bg-white/[0.03] open:border-amber-300/60" data-topic={t.id}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-bold text-white">
                  <span>{t.title}</span>
                  <span aria-hidden className="text-slate-400 group-open:rotate-180">▾</span>
                </summary>
                <div className="space-y-3 px-3 pb-3">
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-200">
                    {t.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  <Link href={t.link.href} onClick={onClose} className="tc-sticker !py-2 !px-4 text-sm">
                    {t.link.label}
                  </Link>
                </div>
              </details>
            </li>
          ))}
          {!shown.length && <li className="text-sm text-slate-400">Chưa có tình huống khớp. Thử từ khác, ví dụ: PIN, khoá, mã lớp.</li>}
        </ul>
      </div>
    </div>
  );
}
