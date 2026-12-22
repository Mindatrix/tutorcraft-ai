'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronDown, Menu, X } from 'lucide-react';
import JoinForm from '../JoinForm';
import { TcLogo } from '../ui/TcLogo';
import { TcThemeToggle } from '../ui/TcThemeToggle';
import { browserSupabase } from '../../client/supabaseBrowser';
import { homeBarGlass, homeNavItems, type HomeNavItem } from './homeData';

// The home page's top bar (trang bìa v2, 23/12/2026; the shared TcSiteBar is not changed). Clear
// over the hero, with white words (data-theme="dark" on the bar: the dark tokens, as on the hero);
// past 80 px of scroll it turns to frosted glass (the card colour at 90 % with a blur) in the page's
// own theme. "Bàn làm việc" always, with an outline pill next to it: "Đăng nhập / Đăng ký" for a
// visitor, "Đăng xuất" once signed in (no straw button here: the hero's is the one of the first
// screen). Below 1024 px: a menu button opens a drawer. Every menu closes with Esc (focus back on the
// button that opened it) or a tap outside.

type Panel = null | 'tools' | 'join' | 'menu';

function subscribeScroll(onChange: () => void): () => void {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

/** Signed in as a tutor, read once from the Supabase client (no call when it is not set up). */
function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const sb = browserSupabase();
    if (!sb) return;
    let off = false;
    void sb.auth
      .getSession()
      .then(({ data }) => !off && setSignedIn(Boolean(data.session)))
      .catch(() => undefined);
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSignedIn(Boolean(s)));
    return () => {
      off = true;
      data.subscription.unsubscribe();
    };
  }, []);
  return signedIn;
}

const ITEM = 'inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
const PANEL = 'absolute top-full mt-2 rounded-tc-card border border-tc-line bg-tc-card p-2 text-tc-ink';
const ROW = 'flex min-h-12 w-full items-center rounded-tc-button px-3 text-left text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
/** The outline pill next to "Bàn làm việc": ink line and words (white over the hero). */
const OUTLINE = 'inline-flex min-h-11 items-center justify-center rounded-full border border-tc-ink px-4 text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';

const signOut = () => void browserSupabase()?.auth.signOut();

export default function HomeTopBar() {
  const glass = useSyncExternalStore(subscribeScroll, () => homeBarGlass(window.scrollY), () => false);
  const items = homeNavItems(useSignedIn());
  const [panel, setPanel] = useState<Panel>(null);
  const [drawerJoin, setDrawerJoin] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const opener = useRef<Record<Exclude<Panel, null>, HTMLButtonElement | null>>({ tools: null, join: null, menu: null });
  const ids = useId();
  /** At the top of the page, over the hero: clear, white words. Scrolled (or the drawer open): glass. */
  const onHero = !glass && panel !== 'menu';

  // Esc closes and gives the focus back to the button that opened; a tap outside closes.
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      opener.current[panel]?.focus();
      setPanel(null);
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setPanel(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [panel]);

  const toggle = (p: Exclude<Panel, null>) => {
    setPanel((cur) => (cur === p ? null : p));
    if (p === 'menu') setDrawerJoin(false);
  };
  const close = () => setPanel(null);

  const desktopItem = (item: HomeNavItem) => {
    switch (item.kind) {
      case 'anchor':
      case 'link':
        return (
          <Link key={item.id} href={item.href} className={ITEM} data-home-nav={item.id} onClick={close}>
            {item.label}
          </Link>
        );
      case 'outline':
        return (
          <Link key={item.id} href={item.href} className={OUTLINE} data-home-nav={item.id}>
            {item.label}
          </Link>
        );
      case 'signout':
        return (
          <button key={item.id} type="button" className={OUTLINE} onClick={signOut} data-home-nav={item.id}>
            {item.label}
          </button>
        );
      case 'menu':
        return (
          <div key={item.id} className="relative">
            <button
              type="button"
              ref={(el) => {
                opener.current.tools = el;
              }}
              className={ITEM}
              aria-expanded={panel === 'tools'}
              aria-controls={`${ids}-tools`}
              onClick={() => toggle('tools')}
              data-home-nav={item.id}
            >
              {item.label}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            {panel === 'tools' && (
              <ul id={`${ids}-tools`} className={`${PANEL} left-0 w-64`}>
                {item.items.map((t) => (
                  <li key={t.id}>
                    <Link href={t.href} className={ROW} onClick={close} data-home-tool-link={t.id}>
                      {t.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      case 'join':
        return (
          <div key={item.id} className="relative">
            <button
              type="button"
              ref={(el) => {
                opener.current.join = el;
              }}
              className={ITEM}
              aria-expanded={panel === 'join'}
              aria-controls={`${ids}-join`}
              onClick={() => toggle('join')}
              data-home-nav={item.id}
            >
              {item.label}
            </button>
            {panel === 'join' && (
              <div id={`${ids}-join`} role="group" aria-label="Nhập mã trận" className={`${PANEL} right-0 w-80 space-y-2 p-4`}>
                <p className="text-base text-tc-ash">Mã gồm 6 ký tự, gia sư gửi cho em.</p>
                <JoinForm themed attached secondary />
              </div>
            )}
          </div>
        );
    }
  };

  const drawerItem = (item: HomeNavItem) => {
    switch (item.kind) {
      case 'anchor':
      case 'link':
        return (
          <li key={item.id}>
            <Link href={item.href} className={ROW} onClick={close} data-home-drawer={item.id}>
              {item.label}
            </Link>
          </li>
        );
      case 'outline':
        return (
          <li key={item.id} className="pt-2">
            <Link href={item.href} className={`${OUTLINE} min-h-12 w-full`} onClick={close} data-home-drawer={item.id}>
              {item.label}
            </Link>
          </li>
        );
      case 'signout':
        return (
          <li key={item.id} className="pt-2">
            <button
              type="button"
              className={`${OUTLINE} min-h-12 w-full`}
              onClick={() => {
                signOut();
                opener.current.menu?.focus();
                close();
              }}
              data-home-drawer={item.id}
            >
              {item.label}
            </button>
          </li>
        );
      case 'menu':
        return (
          <li key={item.id}>
            <p className="px-3 pt-2 text-base font-semibold text-tc-ash">{item.label}</p>
            <ul>
              {item.items.map((t) => (
                <li key={t.id}>
                  <Link href={t.href} className={`${ROW} pl-6`} onClick={close}>
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      case 'join':
        return (
          <li key={item.id}>
            <button type="button" className={ROW} aria-expanded={drawerJoin} aria-controls={`${ids}-drawer-join`} onClick={() => setDrawerJoin((v) => !v)} data-home-drawer={item.id}>
              {item.label}
            </button>
            {drawerJoin && (
              <div id={`${ids}-drawer-join`} className="space-y-2 px-3 pb-2">
                <p className="text-base text-tc-ash">Mã gồm 6 ký tự, gia sư gửi cho em.</p>
                <JoinForm themed attached secondary />
              </div>
            )}
          </li>
        );
    }
  };

  return (
    <header
      ref={rootRef}
      data-home-bar
      data-glass={glass ? 'true' : 'false'}
      data-theme={onHero ? 'dark' : undefined}
      className={`fixed inset-x-0 top-0 z-50 border-b motion-safe:transition-[background-color,border-color] motion-safe:duration-300 ${
        onHero ? 'border-transparent bg-transparent' : 'border-tc-line bg-tc-card/90 backdrop-blur-xl backdrop-saturate-150'
      }`}
    >
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <TcLogo href="/" />
        <nav aria-label="Trang bìa" className="hidden items-center gap-1 lg:flex">
          {items.map(desktopItem)}
          <TcThemeToggle />
        </nav>
        <div className="flex items-center gap-1 lg:hidden">
          <TcThemeToggle />
          <button
            type="button"
            ref={(el) => {
              opener.current.menu = el;
            }}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
            aria-expanded={panel === 'menu'}
            aria-controls={`${ids}-menu`}
            aria-label={panel === 'menu' ? 'Đóng menu' : 'Mở menu'}
            onClick={() => toggle('menu')}
            data-home-menu-button
          >
            {panel === 'menu' ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
          </button>
        </div>
        {panel === 'menu' && (
          <nav id={`${ids}-menu`} aria-label="Menu trang bìa" className="absolute inset-x-0 top-full max-h-[calc(100svh-4rem)] overflow-y-auto border-b border-tc-line bg-tc-card px-4 pb-4 pt-2 lg:hidden" data-home-drawer-panel>
            <ul className="mx-auto max-w-6xl space-y-1">{items.map(drawerItem)}</ul>
          </nav>
        )}
      </div>
    </header>
  );
}
