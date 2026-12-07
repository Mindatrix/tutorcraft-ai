'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { NewPin } from '../../server/studentAccounts';

// "Thẻ đăng nhập" (owner, 08/12/2026): one card per student (class code, nickname, PIN) to print and
// hand out one by one. The PINs exist only in this screen: once it is closed they cannot be shown
// again (a new PIN is the only way). The print rules live here, not in the shared CSS: when printing,
// only this screen is printed.

const PRINT_CSS = `
@media print {
  body > *:not(#tc-print-cards) { display: none !important; }
  #tc-print-cards { position: static !important; overflow: visible !important; background: #fff !important; padding: 0 !important; }
  #tc-print-cards [data-noprint] { display: none !important; }
  #tc-print-cards [data-card] { break-inside: avoid; page-break-inside: avoid; }
  @page { margin: 12mm; }
}`;

const noop = () => () => {};

export default function PrintCards({ className, classCode, pins, title, onClose }: { className: string; classCode: string; pins: NewPin[]; title: string; onClose: () => void }) {
  // The portal needs document.body: client only.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const loginUrl = typeof window === 'undefined' ? '/student/login' : `${window.location.origin}/student/login`;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const copyAll = async () => {
    const text = [`Lớp ${className} · mã lớp ${classCode} · ${loginUrl}`, ...pins.map((p) => `${p.nickname}: ${p.pin}`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Đã chép. Đừng dán vào nhóm chung nhé.');
    } catch {
      setCopied('Chưa chép được. Hãy in hoặc ghi tay.');
    }
  };

  if (!mounted) return null;
  return createPortal(
    <div id="tc-print-cards" role="dialog" aria-modal="true" aria-labelledby="tc-print-title" className="fixed inset-0 z-50 overflow-y-auto bg-slate-950 px-4 py-5 text-slate-100">
      <style>{PRINT_CSS}</style>
      <div className="mx-auto max-w-4xl space-y-4">
        <div data-noprint className="space-y-3">
          <h2 id="tc-print-title" className="text-2xl font-extrabold text-white">{title}</h2>
          <p role="alert" className="border-l-4 border-rose-400 bg-rose-500/10 p-3 font-bold text-rose-100">
            PIN chỉ hiện ở màn hình này. Đóng lại là không xem lại được nữa (chỉ cấp PIN mới được). Hãy in hoặc ghi lại trước khi đóng.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="tc-sticker !py-2 !px-5 text-sm">In thẻ</button>
            <button type="button" onClick={copyAll} className="min-h-11 rounded-lg border border-slate-500 px-4 text-sm font-bold text-slate-100 hover:border-amber-300">Sao chép tất cả</button>
            <button
              type="button"
              onClick={() => (sure ? onClose() : setSure(true))}
              className={`min-h-11 rounded-lg px-4 text-sm font-bold ${sure ? 'bg-rose-400 text-slate-950' : 'border border-slate-500 text-slate-100 hover:border-rose-300'}`}
            >
              {sure ? 'Bấm lần nữa để đóng (PIN sẽ ẩn)' : 'Đóng'}
            </button>
          </div>
          {copied && <p role="status" className="text-sm text-amber-200">{copied}</p>}
        </div>
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Thẻ đăng nhập">
          {pins.map((p) => (
            <li key={p.id} data-card className="rounded-lg border-2 border-dashed border-[#1b1448] bg-white p-4 text-[#1b1448]">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">TutorCraft · Thẻ đăng nhập</p>
              <p className="mt-1 text-sm">Lớp <b className="break-words">{className}</b></p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-sm text-slate-600">Mã lớp</dt>
                <dd className="font-mono text-lg font-black tracking-[0.2em]">{classCode}</dd>
                <dt className="text-sm text-slate-600">Tên gọi</dt>
                <dd className="text-lg font-bold break-words">{p.nickname}</dd>
                <dt className="text-sm text-slate-600">PIN</dt>
                <dd className="font-mono text-2xl font-black tracking-[0.25em]">{p.pin}</dd>
              </dl>
              <p className="mt-2 text-xs text-slate-600 break-all">Vào: {loginUrl}</p>
              <p className="text-xs text-slate-600">Giữ thẻ riêng, không đưa PIN cho bạn khác.</p>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
