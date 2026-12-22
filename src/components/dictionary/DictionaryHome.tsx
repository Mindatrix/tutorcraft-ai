'use client';

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import { TcListState } from '../ui/TcListState';
import { TcSiteBar } from '../ui/TcSiteBar';
import DictionaryView from './DictionaryView';
import { navSearch, parseNav, type GrammarNav } from '../grammar/grammarNav';
import NavLink from '../grammar/NavLink';

// Trang Từ điển có hai tab: Từ điển | Ngữ pháp. Tab, bộ lọc và chủ điểm đọc từ URL (grammarNav.ts).
// Kho ngữ pháp chỉ tải khi mở tab; Từ điển vẫn giữ nguyên (chỉ ẩn) nên từ đang tra không mất.

const GrammarView = dynamic(() => import('../grammar/GrammarView'), {
  ssr: false,
  loading: () => (
    <div className="mx-auto max-w-[1280px] px-4 py-8 md:px-8">
      <TcListState kind="loading" message="Đang mở Ngữ pháp…" />
    </div>
  ),
});

const CHANGED = 'tc:dictionary-nav';
function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/** `replace`: đổi bộ lọc, không thêm bước vào nút Back. */
function go(nav: GrammarNav, replace = false) {
  const url = navSearch(nav, window.location.search) || window.location.pathname;
  if (replace) window.history.replaceState(null, '', url);
  else window.history.pushState(null, '', url);
  window.dispatchEvent(new Event(CHANGED));
  if (!replace) window.scrollTo(0, 0);
}

const TABS = [
  { id: 'tu-dien', label: 'Từ điển' },
  { id: 'ngu-phap', label: 'Ngữ pháp' },
] as const;

export default function DictionaryHome() {
  // Server không biết query: dựng tab Từ điển, trình duyệt đổi ngay sau khi hydrate (không lệch HTML).
  const nav = parseNav(useSyncExternalStore(subscribe, () => window.location.search, () => ''));
  const tabBar = (
    <nav aria-label="Từ điển và Ngữ pháp" className="border-b border-tc-line bg-tc-card">
      <div className="mx-auto flex max-w-[1280px] gap-2 px-4 py-2 md:px-8">
        {TABS.map((t) => {
          const on = nav.tab === t.id;
          return (
            <NavLink
              key={t.id}
              to={{ tab: t.id, track: 'cert', exam: null, topic: null }}
              go={go}
              aria-current={on ? 'page' : undefined}
              data-dictionary-tab={t.id}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-tc-button px-4 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:flex-none sm:px-5 ${on ? 'border border-tc-accent bg-tc-accent text-tc-on-accent' : 'border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-air'}`}
            >
              {t.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink">
      <TcSiteBar />
      <div hidden={nav.tab !== 'tu-dien'}>
        <DictionaryView tabBar={tabBar} />
      </div>
      {nav.tab === 'ngu-phap' && <GrammarView nav={nav} go={go} tabBar={tabBar} />}
    </div>
  );
}
