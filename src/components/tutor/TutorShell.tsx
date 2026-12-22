'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { BookOpen, ChartColumn, CircleUserRound, Ellipsis, Gamepad2, House, LogOut, ShieldQuestion, Users, Wrench, X } from 'lucide-react';
import HelpPanel from './HelpPanel';
import SiteFooter from '../site/SiteFooter';
import { TUTOR_NAV, TUTOR_NAV_MORE, TUTOR_NAV_PHONE, tutorNavCurrent, type TutorNavId, type TutorPage } from './tutorNav';
import { SHELL, type TutorShellTone } from './tutorShellTone';
import { TcLogo } from '../ui/TcLogo';
import { TcThemeToggle } from '../ui/TcThemeToggle';

// The frame of the tutor pages (7 pages: /tutor, /tutor/create, /tutor/classes, /tutor/battles,
// /tutor/match, /flashcard-demo/giao-bai, /flashcard-demo/bao-cao-o-nha). Hướng 1 (DESIGN.md, 22/12/2026):
// data-tc-h1 + data-tc-zone="tutor" put every page in it on Hướng 1 with the tutor accent (teal).
//  - Computer (md and up): a 220px side bar with the logo and the six items (tutorNav.ts), one level.
//  - Phone: a bar at the bottom (Bàn làm việc, Bài, Lớp, Thêm) inside the safe area; "Thêm" opens a
//    drawer with Kết quả, Chơi trên lớp, Công cụ and the account (help, sign-out). Esc or the close
//    button shuts it and the focus goes back to "Thêm". The bar hides while a field has the focus, so
//    a phone keyboard never pushes it over the field.
//  - The head of the content: the page's name, the account line and, on the right, one main action
//    (`action`, optional), the light/dark switch and the shield of "Trợ giúp tài khoản & bảo mật".
// email/signOut are left out on pages that do not sign in through TutorGate. `tone` is accepted for
// older callers and changes nothing.

const ICONS: Record<TutorNavId, typeof House> = { home: House, lessons: BookOpen, classes: Users, results: ChartColumn, play: Gamepad2, tools: Wrench };
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
const ROW = `flex min-h-12 w-full items-center gap-3 rounded-tc-button px-3 text-base font-semibold text-tc-ink hover:bg-tc-air ${RING}`;

/** A field the phone keyboard opens for: the bottom bar steps aside while it has the focus. */
const isField = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches('input, textarea, select') || t.isContentEditable);

export default function TutorShell({
  title,
  kicker,
  email,
  signOut,
  current,
  children,
  wide = false,
  action,
}: {
  title: string;
  kicker: string;
  email?: string;
  signOut?: () => void;
  current: TutorPage;
  children: ReactNode;
  wide?: boolean;
  tone?: TutorShellTone;
  /** The page's one main button, at the right of its title (Hướng 1: one title, one main action). */
  action?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  const [more, setMore] = useState(false);
  const [typing, setTyping] = useState(false);
  const shield = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const closeHelp = useCallback(() => {
    setHelp(false);
    shield.current?.focus();
  }, []);
  const closeMore = useCallback(() => {
    setMore(false);
    moreButton.current?.focus();
  }, []);
  const on = tutorNavCurrent(current);
  const item = (id: TutorNavId) => TUTOR_NAV.find((i) => i.id === id)!;

  // The drawer: the focus goes to its first item; Esc closes it (back to "Thêm").
  useEffect(() => {
    if (!more) return;
    sheet.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMore();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [more, closeMore]);

  useEffect(() => {
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = (e: FocusEvent) => setTyping(isField(e.relatedTarget));
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);

  /** Tab stays inside the open drawer. */
  const trap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !sheet.current) return;
    const all = [...sheet.current.querySelectorAll<HTMLElement>('a, button')];
    const first = all[0];
    const last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  const nav = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex min-h-11 items-center rounded-tc-button px-3 text-base font-semibold ${RING} ${on ? 'bg-tc-accent text-tc-on-accent' : 'text-tc-ink hover:bg-tc-air'}`}>
      {label}
    </Link>
  );

  const moreOn = !!on && TUTOR_NAV_MORE.includes(on);

  return (
    <div className={SHELL.page} data-tutor-shell data-tc-h1 data-tc-zone="tutor">
      <div className="md:flex">
        {/* Computer: the side bar, 220px, one level of six items. */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-svh md:w-[220px] md:shrink-0 md:flex-col md:gap-6 md:overflow-y-auto md:border-r md:border-tc-line md:bg-tc-card md:p-4" data-tutor-side-bar>
          <TcLogo />
          <nav aria-label="Trang gia sư" className="flex flex-col gap-1">
            {TUTOR_NAV.map((item) => nav(item.href, item.label, item.id === on))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-8">
          <div className={`${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto space-y-6`}>
            <header className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="md:invisible">
                  <TcLogo />
                </span>
                <div className="flex items-center gap-2">
                  <TcThemeToggle />
                  <button
                    ref={shield}
                    type="button"
                    onClick={() => setHelp(true)}
                    aria-label="Trợ giúp tài khoản & bảo mật"
                    aria-haspopup="dialog"
                    aria-expanded={help}
                    title="Trợ giúp tài khoản & bảo mật"
                    className={SHELL.shield}
                  >
                    <ShieldQuestion size={22} aria-hidden />
                  </button>
                </div>
              </div>
              <div className={SHELL.header}>
                <div className="min-w-0">
                  <span className={SHELL.kicker}>{kicker}</span>
                  <h1 className={SHELL.title}>{title}</h1>
                  {signOut && (
                    <p className={SHELL.account}>
                      Đăng nhập: {email} · <button type="button" onClick={signOut} className={SHELL.signOut}>Đăng xuất</button>
                    </p>
                  )}
                </div>
                {action && <div className="shrink-0">{action}</div>}
              </div>
            </header>
            {children}
            <SiteFooter tone="light" />
          </div>
        </div>
      </div>

      {/* Phone: the bottom bar, inside the safe area; hidden while a field has the focus. */}
      <nav
        aria-label="Trang gia sư trên điện thoại"
        className={`fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-tc-line bg-tc-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden ${typing ? 'hidden' : ''}`}
        data-tutor-bottom-bar
      >
        {TUTOR_NAV_PHONE.map((id) => {
          const { href, label } = item(id);
          const Icon = ICONS[id];
          const here = id === on;
          return (
            <Link key={id} href={href} aria-current={here ? 'page' : undefined} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-tc-button text-[13px] font-semibold tracking-tight whitespace-nowrap text-tc-ink ${RING}`} data-tutor-bar={id}>
              <span className={`grid h-7 w-12 place-items-center rounded-full ${here ? 'bg-tc-accent text-tc-on-accent' : ''}`}>
                <Icon size={20} aria-hidden />
              </span>
              {label}
            </Link>
          );
        })}
        <button
          ref={moreButton}
          type="button"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          aria-controls="tutor-more"
          aria-haspopup="dialog"
          className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-tc-button text-[13px] font-semibold tracking-tight whitespace-nowrap text-tc-ink ${RING}`}
          data-tutor-bar="more"
        >
          <span className={`grid h-7 w-12 place-items-center rounded-full ${moreOn ? 'bg-tc-accent text-tc-on-accent' : ''}`}>
            <Ellipsis size={20} aria-hidden />
          </span>
          Thêm
        </button>
      </nav>

      {more && (
        <div className="md:hidden">
          <button type="button" aria-label="Đóng" tabIndex={-1} onClick={closeMore} className="fixed inset-0 z-40 bg-tc-paper/70" />
          <div
            ref={sheet}
            id="tutor-more"
            role="dialog"
            aria-modal="true"
            aria-label="Thêm"
            onKeyDown={trap}
            className="fixed inset-x-0 bottom-0 z-50 space-y-1 rounded-t-[20px] border-t border-tc-line-strong bg-tc-card px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] motion-safe:animate-[tc-sheet-in_240ms_cubic-bezier(0.22,1,0.36,1)]"
            data-tutor-more
          >
            <div className="flex items-center justify-between pl-3">
              <p className="text-base font-semibold text-tc-ash">Thêm</p>
              <button type="button" onClick={closeMore} aria-label="Đóng" className={`grid min-h-11 min-w-11 place-items-center rounded-tc-button text-tc-ink hover:bg-tc-air ${RING}`}>
                <X size={22} aria-hidden />
              </button>
            </div>
            {TUTOR_NAV_MORE.map((id) => {
              const { href, label } = item(id);
              const Icon = ICONS[id];
              const here = id === on;
              return (
                <Link key={id} href={href} onClick={() => setMore(false)} aria-current={here ? 'page' : undefined} className={`${ROW} ${here ? 'bg-tc-accent text-tc-on-accent hover:bg-tc-accent' : ''}`} data-tutor-more-item={id}>
                  <Icon size={20} aria-hidden />
                  {label}
                </Link>
              );
            })}
            <div className="border-t border-tc-line pt-1" data-tutor-more-item="account">
              {email && <p className="px-3 pt-2 text-base text-tc-ash break-all">Đăng nhập: {email}</p>}
              <button
                type="button"
                onClick={() => {
                  setMore(false);
                  setHelp(true);
                }}
                className={ROW}
              >
                <CircleUserRound size={20} aria-hidden />
                Tài khoản &amp; bảo mật
              </button>
              {signOut && (
                <button
                  type="button"
                  onClick={() => {
                    setMore(false);
                    signOut();
                  }}
                  className={ROW}
                  data-tutor-more-item="signout"
                >
                  <LogOut size={20} aria-hidden />
                  Đăng xuất
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {help && <HelpPanel onClose={closeHelp} />}
    </div>
  );
}
