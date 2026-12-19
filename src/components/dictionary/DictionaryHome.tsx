'use client';

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import DictionaryView from './DictionaryView';
import { navSearch, parseNav, type GrammarNav } from '../grammar/grammarNav';
import NavLink from '../grammar/NavLink';

// Trang Từ điển có hai tab: Từ điển | Ngữ pháp. Tab, bộ lọc và chủ điểm đọc từ URL (grammarNav.ts).
// Kho ngữ pháp chỉ tải khi mở tab; Từ điển vẫn giữ nguyên (chỉ ẩn) nên từ đang tra không mất.

const GrammarView = dynamic(() => import('../grammar/GrammarView'), {
  ssr: false,
  loading: () => <p role="status" className="min-h-screen bg-white px-4 py-10 text-center text-base text-[#46585A]">Đang mở Ngữ pháp…</p>,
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
    <nav aria-label="Từ điển và Ngữ pháp" className="border-b border-[#C9D8D7] bg-white">
      <div className="mx-auto flex max-w-[1280px] px-4 md:px-8">
        {TABS.map((t) => {
          const on = nav.tab === t.id;
          return (
            <NavLink
              key={t.id}
              to={{ tab: t.id, track: 'cert', exam: null, topic: null }}
              go={go}
              aria-current={on ? 'page' : undefined}
              data-dictionary-tab={t.id}
              className={`inline-flex min-h-[48px] flex-1 items-center justify-center border-b-[3px] px-4 text-base font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0B5A5E] sm:flex-none sm:px-6 ${on ? 'border-[#0B5A5E] text-[#0B5A5E]' : 'border-transparent text-[#46585A] hover:text-[#0B5A5E]'}`}
            >
              {t.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
  return (
    <>
      <div hidden={nav.tab !== 'tu-dien'}>
        <DictionaryView tabBar={tabBar} />
      </div>
      {nav.tab === 'ngu-phap' && <GrammarView nav={nav} go={go} tabBar={tabBar} />}
    </>
  );
}
