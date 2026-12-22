'use client';

import { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { STUDY_BACK, type StudyFrom } from '../../config/studyTools';

// The back button of the Flashcard, Từ điển and IPA pages (owner, 05/12/2026): back to where the
// student came from — Trang chủ or Góc học sinh. The links from those pages carry ?from=…; it is
// kept for this tab (sessionStorage), so going IPA → Từ điển → back still returns to the right one.

const KEY = 'tc:study-from';
const noSubscribe = () => () => undefined;

function fromQuery(): StudyFrom | null {
  const q = new URLSearchParams(window.location.search).get('from');
  return q === 'home' || q === 'student' ? q : null;
}

function readFrom(): StudyFrom {
  try {
    return fromQuery() ?? (window.sessionStorage.getItem(KEY) === 'student' ? 'student' : 'home');
  } catch {
    return 'home';
  }
}

export default function StudyBackLink() {
  // The server has no idea where the student came from: Trang chủ until the browser says otherwise.
  const from = useSyncExternalStore(noSubscribe, readFrom, () => 'home' as const);
  useEffect(() => {
    try {
      const q = fromQuery();
      if (q) window.sessionStorage.setItem(KEY, q);
    } catch {
      /* private mode: the query alone still works */
    }
  }, []);
  const back = STUDY_BACK[from];
  // Theme tokens (23/12/2026). data-tc-light-only: on a page not yet on the theme (Luyện viết) it
  // stays light; inside a data-tc-page it follows the light/dark choice.
  return (
    <Link
      href={back.href}
      data-study-back={from}
      aria-label={`Quay về ${back.label}`}
      data-tc-light-only
      className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1 rounded-tc-button px-2 text-base font-semibold text-tc-ink underline-offset-2 transition-colors hover:bg-tc-paper hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:justify-start sm:pr-3"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      <span className="hidden sm:inline">{back.label}</span>
    </Link>
  );
}
