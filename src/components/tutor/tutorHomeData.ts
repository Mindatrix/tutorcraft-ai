// Bàn làm việc (/tutor, N2): what the tutor's home page shows, the pure part. The data comes from
// tutor-data-source (its API calls carry the Studio sign-in token since N1). TutorHome.tsx renders it.

import type { TutorClassItem, TutorHomePracticeDataSource, TutorLessonItem } from '../flashcard/home-practice/tutor-data-source';

/** How many classes are asked for their lessons, and how many recent lessons are shown. */
export const HOME_CLASS_LIMIT = 4;
export const HOME_LESSON_LIMIT = 5;

export const HOME_ERROR = 'Chưa tải được bàn làm việc. Kiểm tra mạng rồi bấm Thử lại.';
export const HOME_SIGNED_OUT = 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.';

export type HomeLesson = TutorLessonItem & { className: string };

export type HomeState =
  | { kind: 'loading' }
  /** Signed out on the server (401): back to the sign-in page. */
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }
  /** No class and no lesson yet: "Soạn bài đầu tiên". */
  | { kind: 'empty' }
  | { kind: 'ready'; classes: TutorClassItem[]; lessons: HomeLesson[] };

/** A message for the tutor: the source's own Vietnamese text, else a plain one (never a code). */
function messageOf(m: unknown): string {
  return typeof m === 'string' && m.trim() && /[à-ỹđ]/i.test(m) ? m.trim() : HOME_ERROR;
}

/** The newest lessons first (taughtAt), archived ones left out. */
export function recentLessons(lessons: readonly HomeLesson[], limit = HOME_LESSON_LIMIT): HomeLesson[] {
  return lessons
    .filter((l) => !l.archivedAt)
    .slice()
    .sort((a, b) => (Date.parse(b.taughtAt) || 0) - (Date.parse(a.taughtAt) || 0))
    .slice(0, limit);
}

/** Load the home page: the tutor's classes, then the lessons of the first few, newest first. */
export async function loadTutorHome(ds: Pick<TutorHomePracticeDataSource, 'loadClasses' | 'loadLessons'>): Promise<HomeState> {
  let cls: Awaited<ReturnType<typeof ds.loadClasses>>;
  try {
    cls = await ds.loadClasses();
  } catch {
    return { kind: 'error', message: HOME_ERROR };
  }
  if (!cls.ok) return cls.error.code === 'unauthorized' ? { kind: 'signed-out' } : { kind: 'error', message: messageOf(cls.error.message) };
  const classes = cls.classes.filter((c) => !c.archivedAt);
  const lessons: HomeLesson[] = [];
  const asked = classes.slice(0, HOME_CLASS_LIMIT);
  const results = await Promise.all(asked.map((c) => ds.loadLessons(c.id).catch(() => null)));
  for (let i = 0; i < asked.length; i += 1) {
    const r = results[i];
    if (!r) return { kind: 'error', message: HOME_ERROR };
    if (!r.ok) return r.error.code === 'unauthorized' ? { kind: 'signed-out' } : { kind: 'error', message: messageOf(r.error.message) };
    for (const l of r.lessons) lessons.push({ ...l, className: asked[i].name });
  }
  if (classes.length === 0 && lessons.length === 0) return { kind: 'empty' };
  return { kind: 'ready', classes, lessons: recentLessons(lessons) };
}

/** The greeting name: the name given at sign-up, else the part of the email before "@". */
export function tutorGreetingName(user: { email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined): string {
  const full = user?.user_metadata?.full_name;
  if (typeof full === 'string' && full.trim()) return full.trim().slice(0, 60);
  const mail = (user?.email ?? '').split('@')[0];
  return mail || 'gia sư';
}
