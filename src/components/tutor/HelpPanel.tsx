'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { filterTopics, HELP_TOPICS } from './helpData';
import { HELP_FOCUS_EVENT } from './helpFocus';
import { tcButtonClasses } from '../ui/TcButton';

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
      <div aria-hidden className="absolute inset-0 bg-tc-on-straw/60" onClick={onClose} data-help-backdrop />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        className="relative flex h-full w-[calc(100%-2.5rem)] max-w-md flex-col border-l border-tc-line bg-tc-card text-tc-ink "
      >
        <div className="flex items-start justify-between gap-3 border-b border-tc-line p-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-tc-ink">Gia sư</p>
            <h2 id="help-title" className="text-xl font-extrabold text-tc-ink">Trợ giúp tài khoản & bảo mật</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng trợ giúp" className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-tc-line-strong text-tc-ink hover:border-tc-line-strong">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="border-b border-tc-line p-4">
          <label htmlFor="help-search" className="sr-only">Tìm tình huống</label>
          <div className="flex items-center gap-2 rounded-lg border border-tc-line-strong bg-tc-paper px-3 focus-within:border-tc-line-strong">
            <Search size={18} aria-hidden className="shrink-0 text-tc-ash" />
            <input
              ref={search}
              id="help-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 60))}
              placeholder="Tìm: quên PIN, khoá, in thẻ…"
              autoComplete="off"
              className="min-h-11 w-full min-w-0 bg-transparent text-tc-ink placeholder:text-tc-ash focus:outline-none"
            />
          </div>
          <p className="mt-2 text-xs text-tc-ash" aria-live="polite">{query ? `${shown.length} tình huống` : 'Bấm vào một tình huống để xem các bước.'}</p>
        </div>
        <ul className="flex-1 space-y-2 overflow-y-auto p-4" aria-label="Các tình huống">
          {shown.map((t) => (
            <li key={t.id}>
              <details className="group rounded-lg border border-tc-line bg-tc-paper open:border-tc-line-strong" data-topic={t.id}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-bold text-tc-ink">
                  <span>{t.title}</span>
                  <span aria-hidden className="text-tc-ash group-open:rotate-180">▾</span>
                </summary>
                <div className="space-y-3 px-3 pb-3">
                  <ol className="list-decimal space-y-2 pl-5 text-sm text-tc-ink">
                    {t.steps.map((s, i) => (
                      <li key={s} className="space-y-1.5">
                        <p>{s}</p>
                        {t.actions
                          .filter((a) => a.step === i)
                          .map((a) => (
                            <Link
                              key={a.href}
                              href={a.href}
                              onClick={() => {
                                onClose();
                                // Already on "Lớp của tôi": the page stays, so tell it which control to show.
                                if (a.target && window.location.pathname === '/tutor/classes') window.dispatchEvent(new CustomEvent(HELP_FOCUS_EVENT, { detail: a.target }));
                              }}
                              data-help-go={a.target ?? a.href}
                              className={tcButtonClasses({ variant: 'secondary' })}
                            >
                              {a.label}
                            </Link>
                          ))}
                      </li>
                    ))}
                  </ol>
                  {t.noButton && (
                    <p className="rounded-tc-card border border-dashed border-tc-line-strong bg-tc-card p-3 text-sm text-tc-ink" data-help-no-button>
                      {t.noButton}
                    </p>
                  )}
                </div>
              </details>
            </li>
          ))}
          {!shown.length && <li className="text-sm text-tc-ash">Chưa có tình huống khớp. Thử từ khác, ví dụ: PIN, khoá, mã lớp.</li>}
        </ul>
      </div>
    </div>
  );
}
