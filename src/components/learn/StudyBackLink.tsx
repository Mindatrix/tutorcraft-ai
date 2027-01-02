'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { STUDY_BACK, STUDY_FROMS, type StudyFrom } from '../../config/studyTools';

// The back button of the Flashcard, Từ điển and IPA pages (owner, 05/12/2026): back to where the
// student came from — Trang chủ or Góc học sinh. The links from those pages carry ?from=…; it is
// kept for this tab (sessionStorage), so going IPA → Từ điển → back still returns to the right one.
// Nút quay về (02/01/2027): also /tools (from=tools, "Trang công cụ"); a student signed in on this
// device never gets the way to /tools (a tutor's page): Góc học sinh instead.

const KEY = 'tc:study-from';
const noSubscribe = () => () => undefined;

const asFrom = (v: string | null): StudyFrom | null => (STUDY_FROMS.find((f) => f === v) ?? null);

function fromQuery(): StudyFrom | null {
  return asFrom(new URLSearchParams(window.location.search).get('from'));
}

function readFrom(): StudyFrom {
  try {
    return fromQuery() ?? asFrom(window.sessionStorage.getItem(KEY)) ?? 'home';
  } catch {
    return 'home';
  }
}

/** The back button's start: /tools is never offered to a signed-in student. */
export function studyBackFrom(from: StudyFrom, studentSignedIn: boolean): StudyFrom {
  return from === 'tools' && studentSignedIn ? 'student' : from;
}

export default function StudyBackLink() {
  // The server has no idea where the student came from: Trang chủ until the browser says otherwise.
  const origin = useSyncExternalStore(noSubscribe, readFrom, () => 'home' as const);
  // Asked only when the way back would be /tools (as StudentLogin asks: GET /api/student/me).
  // null: not known yet (the link waits, so a student never sees /tools even for a moment).
  const [student, setStudent] = useState<boolean | null>(null);
  useEffect(() => {
    if (origin !== 'tools') return;
    let off = false;
    fetch('/api/student/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((b) => !off && setStudent(!!b?.me))
      .catch(() => !off && setStudent(false));
    return () => {
      off = true;
    };
  }, [origin]);
  const from = studyBackFrom(origin, student !== false);
  const waiting = origin === 'tools' && student === null;
  useEffect(() => {
    try {
      const q = fromQuery();
      if (q) window.sessionStorage.setItem(KEY, q);
    } catch {
      /* private mode: the query alone still works */
    }
  }, []);
  const back = STUDY_BACK[from];
  if (waiting) return <span aria-hidden className="inline-flex min-h-12 min-w-12 shrink-0" data-study-back-wait />;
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
