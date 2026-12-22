// Bàn làm việc (/tutor, N2): what the tutor's home page shows, the pure part. The data comes from
// tutor-data-source (its API calls carry the Studio sign-in token since N1). TutorHome.tsx renders it.

import type { TutorClassItem, TutorHomePracticeDataSource, TutorLessonItem } from '../flashcard/home-practice/tutor-data-source';
import { buildHomePracticeReport } from '../flashcard/home-practice/home-report';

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

// ---- Số liệu, Kết quả mới (Đạt, 22/12/2026) ---------------------------------------------------
// Read from the class results the report page already loads (GET /api/classes/[id]/results,
// through loadResults): no new API. A number with no data behind it is null and its card is hidden.

/** How many rows "Kết quả mới" shows. */
export const HOME_RECENT_LIMIT = 3;
export const HOME_RESULTS_ERROR = 'Chưa tải được kết quả của lớp. Kiểm tra mạng rồi bấm Thử lại.';

export interface HomeRecentResult {
  studentId: string;
  label: string;
  className: string;
  at: string;
}

export interface HomeWeakWord {
  en: string;
  vi: string;
  studentCount: number;
}

export interface HomeStats {
  /** Students in the classes asked (0: the class lists are empty). */
  students: number;
  /** Students with no practice since Monday 00:00 (null when there is no student). */
  notThisWeek: number | null;
  /** The word most students got wrong (null when nobody has a wrong word). */
  weakWord: HomeWeakWord | null;
  /** Newest practice first, at most HOME_RECENT_LIMIT. */
  recent: HomeRecentResult[];
}

export type HomeResultsState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; stats: HomeStats };

/** Monday 00:00 of the week of `now`, local time. */
export function weekStart(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

type ClassResults = { className: string; result: Extract<Awaited<ReturnType<TutorHomePracticeDataSource['loadResults']>>, { ok: true }> };

/** The desk's numbers from each class's results (pure). */
export function homeStats(perClass: readonly ClassResults[], now: Date): HomeStats {
  const since = weekStart(now).getTime();
  let students = 0;
  let notThisWeek = 0;
  const recent: HomeRecentResult[] = [];
  const weak = new Map<string, HomeWeakWord & { totalWrong: number }>();
  for (const { className, result } of perClass) {
    const report = buildHomePracticeReport(result.students, result.lessons, result.progressByStudent, now);
    for (const s of report.students) {
      students += 1;
      const t = s.lastPracticedAt ? Date.parse(s.lastPracticedAt) : NaN;
      if (!(Number.isFinite(t) && t >= since)) notThisWeek += 1;
      if (s.lastPracticedAt && Number.isFinite(t)) recent.push({ studentId: s.studentId, label: s.label, className, at: s.lastPracticedAt });
    }
    for (const w of report.classWeakWords) {
      const key = `${w.en}\u0000${w.vi}`;
      const had = weak.get(key);
      if (had) {
        had.studentCount += w.studentCount;
        had.totalWrong += w.totalWrong;
      } else weak.set(key, { en: w.en, vi: w.vi, studentCount: w.studentCount, totalWrong: w.totalWrong });
    }
  }
  const top = [...weak.values()].filter((w) => w.studentCount > 0).sort((a, b) => b.studentCount - a.studentCount || b.totalWrong - a.totalWrong)[0];
  return {
    students,
    notThisWeek: students > 0 ? notThisWeek : null,
    weakWord: top ? { en: top.en, vi: top.vi, studentCount: top.studentCount } : null,
    recent: recent.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, HOME_RECENT_LIMIT),
  };
}

/** Load the results of the classes the desk shows (the first HOME_CLASS_LIMIT), then the numbers. */
export async function loadTutorHomeResults(
  ds: Pick<TutorHomePracticeDataSource, 'loadResults'>,
  classes: readonly Pick<TutorClassItem, 'id' | 'name'>[],
  now: Date = new Date(),
): Promise<HomeResultsState> {
  const asked = classes.slice(0, HOME_CLASS_LIMIT);
  const results = await Promise.all(asked.map((c) => ds.loadResults(c.id).catch(() => null)));
  const perClass: ClassResults[] = [];
  for (let i = 0; i < asked.length; i += 1) {
    const r = results[i];
    if (!r) return { kind: 'error', message: HOME_RESULTS_ERROR };
    if (!r.ok) return r.error.code === 'unauthorized' ? { kind: 'signed-out' } : { kind: 'error', message: HOME_RESULTS_ERROR };
    perClass.push({ className: asked[i].name, result: r });
  }
  return { kind: 'ready', stats: homeStats(perClass, now) };
}
