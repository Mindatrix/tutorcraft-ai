import { collectStudentWeakWords } from './suggestions';
import type {
  BuildHomePracticeReportOptions,
  HomeClassWeakWordRow,
  HomePracticeClassReport,
  HomePracticeStudentRef,
  HomePracticeStudentSummary,
  LessonProgress,
  LessonSnapshot,
} from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_STUDENT_WEAK_WORDS = 5;
const DEFAULT_MAX_CLASS_WEAK_WORDS = 20;

function safeParseMs(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Đổi mốc thời gian (ms) sang khóa ngày lịch YYYY-MM-DD theo độ lệch múi giờ (phút).
 * Mặc định timezoneOffsetMinutes = 0 (ngày lịch UTC/ISO, không phụ thuộc múi giờ máy chủ).
 */
export function toCalendarDayKey(
  ms: number,
  timezoneOffsetMinutes: number = 0,
): string {
  const shifted = new Date(ms + timezoneOffsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Tính chuỗi ngày luyện liên tiếp theo NGÀY LICH:
 * - Nhiều lượt luyện trong cùng một ngày chỉ tính 1 ngày.
 * - Chuỗi còn giữ nếu học sinh có luyện hôm nay (đếm ngược từ hôm nay)
 *   hoặc có luyện hôm qua (đếm ngược từ hôm qua).
 * - Nếu cả hôm nay và hôm qua đều không luyện (đứt chuỗi >= 2 ngày): trả về 0.
 */
export function computeCalendarStreak(
  timestampsIso: readonly string[],
  now: Date,
  timezoneOffsetMinutes: number = 0,
): number {
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) return 0;

  const todayKey = toCalendarDayKey(nowMs, timezoneOffsetMinutes);
  const dayKeys = new Set<string>();

  for (const iso of timestampsIso) {
    const ms = safeParseMs(iso);
    if (ms === null) continue;
    const key = toCalendarDayKey(ms, timezoneOffsetMinutes);
    if (key <= todayKey) {
      dayKeys.add(key);
    }
  }

  if (dayKeys.size === 0) return 0;

  const yesterdayMs = nowMs - MS_PER_DAY;
  const yesterdayKey = toCalendarDayKey(yesterdayMs, timezoneOffsetMinutes);

  let cursorMs: number;
  if (dayKeys.has(todayKey)) {
    cursorMs = nowMs;
  } else if (dayKeys.has(yesterdayKey)) {
    cursorMs = yesterdayMs;
  } else {
    return 0;
  }

  let streak = 0;
  while (true) {
    const key = toCalendarDayKey(cursorMs, timezoneOffsetMinutes);
    if (!dayKeys.has(key)) break;
    streak += 1;
    cursorMs -= MS_PER_DAY;
  }

  return streak;
}

/**
 * Tính chuỗi ngày luyện liên tiếp từ danh sách khóa ngày `YYYY-MM-DD` (mới nhất trước hoặc bất kỳ thứ tự nào).
 * Quy tắc giống server: nếu hôm nay có luyện thì đếm ngược từ hôm nay; hôm nay chưa luyện thì đếm từ hôm qua.
 */
export function computeCalendarStreakFromDates(
  dateKeys: readonly string[],
  now: Date,
  timezoneOffsetMinutes: number = 0,
): number {
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs) || dateKeys.length === 0) return 0;

  const todayKey = toCalendarDayKey(nowMs, timezoneOffsetMinutes);
  const validDays = new Set<string>();
  for (const raw of dateKeys) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(key) && key <= todayKey) {
      validDays.add(key);
    }
  }
  if (validDays.size === 0) return 0;

  const yesterdayMs = nowMs - MS_PER_DAY;
  const yesterdayKey = toCalendarDayKey(yesterdayMs, timezoneOffsetMinutes);

  let cursorMs: number;
  if (validDays.has(todayKey)) {
    cursorMs = nowMs;
  } else if (validDays.has(yesterdayKey)) {
    cursorMs = yesterdayMs;
  } else {
    return 0;
  }

  let streak = 0;
  while (true) {
    const key = toCalendarDayKey(cursorMs, timezoneOffsetMinutes);
    if (!validDays.has(key)) break;
    streak += 1;
    cursorMs -= MS_PER_DAY;
  }
  return streak;
}

/**
 * Hàm thuần tổng hợp báo cáo luyện ở nhà cho gia sư.
 * - Không dùng Date.now() hay Math.random() (hoàn toàn bất biến với cùng đầu vào).
 * - Học sinh không có dữ liệu không gây lỗi, không NaN.
 */
export function buildHomePracticeReport(
  students: readonly HomePracticeStudentRef[],
  lessons: readonly LessonSnapshot[],
  progressByStudent: Readonly<
    Record<string, Readonly<Record<string, LessonProgress | undefined>> | undefined>
  >,
  now: Date,
  options?: BuildHomePracticeReportOptions,
): HomePracticeClassReport {
  const tzOffset = options?.timezoneOffsetMinutes ?? 0;
  const maxStudentWeak =
    options?.maxStudentWeakWords ?? DEFAULT_MAX_STUDENT_WEAK_WORDS;
  const maxClassWeak =
    options?.maxClassWeakWords ?? DEFAULT_MAX_CLASS_WEAK_WORDS;

  const wordMeta = new Map<string, { en: string; vi: string }>();
  for (const lesson of lessons) {
    for (const w of lesson.words) {
      if (!wordMeta.has(w.id)) {
        wordMeta.set(w.id, { en: w.en, vi: w.vi });
      }
    }
  }

  const classWeakAgg = new Map<
    string,
    { totalWrong: number; studentLabels: Set<string> }
  >();

  const studentSummaries: HomePracticeStudentSummary[] = students.map(
    (student) => {
      const studentMap = progressByStudent[student.id] ?? {};
      const practicedLessons = new Set<string>();
      let totalAttempts = 0;
      let totalCorrect = 0;
      let totalQuestions = 0;
      let latestMs = -Infinity;
      let latestIso: string | null = null;
      const activityTimestamps: string[] = [];

      for (const [lessonId, prog] of Object.entries(studentMap)) {
        if (!prog) continue;
        const hasLessonActivity =
          prog.attempts.length > 0 || prog.lastPracticedAt !== null;
        if (hasLessonActivity) {
          practicedLessons.add(lessonId);
        }

        totalAttempts += prog.attempts.length;
        for (const att of prog.attempts) {
          if (att.total > 0) {
            const clamped = Math.max(0, Math.min(att.total, att.correct));
            totalCorrect += clamped;
            totalQuestions += att.total;
          }
          const ms = safeParseMs(att.at);
          if (ms !== null) {
            activityTimestamps.push(att.at);
            if (ms > latestMs) {
              latestMs = ms;
              latestIso = att.at;
            }
          }
        }

        if (prog.lastPracticedAt) {
          const ms = safeParseMs(prog.lastPracticedAt);
          if (ms !== null) {
            if (prog.attempts.length === 0) {
              activityTimestamps.push(prog.lastPracticedAt);
            }
            if (ms > latestMs) {
              latestMs = ms;
              latestIso = prog.lastPracticedAt;
            }
          }
        }

        for (const wordId of prog.wrongWordIds) {
          if (!wordId) continue;
          const entry = classWeakAgg.get(wordId) ?? {
            totalWrong: 0,
            studentLabels: new Set<string>(),
          };
          entry.totalWrong += 1;
          entry.studentLabels.add(student.label);
          classWeakAgg.set(wordId, entry);
        }
      }

      const accuracyPercent =
        totalQuestions > 0
          ? Math.round((totalCorrect / totalQuestions) * 1000) / 10
          : null;

      const practiceDates: string[] = Array.isArray(student.practiceDates)
        ? [...student.practiceDates]
        : Array.from(
            new Set(
              activityTimestamps
                .map((iso) => safeParseMs(iso))
                .filter((ms): ms is number => ms !== null)
                .map((ms) => toCalendarDayKey(ms, tzOffset)),
            ),
          ).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

      const streakDays =
        typeof student.streakDays === 'number' &&
        Number.isFinite(student.streakDays) &&
        student.streakDays >= 0
          ? Math.floor(student.streakDays)
          : Array.isArray(student.practiceDates)
            ? computeCalendarStreakFromDates(
                student.practiceDates,
                now,
                tzOffset,
              )
            : computeCalendarStreak(activityTimestamps, now, tzOffset);

      const weakWords = collectStudentWeakWords(
        lessons,
        studentMap,
        maxStudentWeak,
      );

      const hasPracticed =
        practicedLessons.size > 0 ||
        totalAttempts > 0 ||
        latestIso !== null ||
        streakDays > 0 ||
        practiceDates.length > 0;

      return {
        studentId: student.id,
        label: student.label,
        practicedLessonCount: practicedLessons.size,
        totalAttempts,
        accuracyPercent,
        streakDays,
        practiceDates,
        lastPracticedAt: latestIso,
        weakWords,
        hasPracticed,
        // Chơi một mình (S3): passed on as the server counted them, when it did.
        ...(student.sources ? { sources: { ...student.sources } } : {}),
        ...(student.soloGames?.length ? { soloGames: student.soloGames.map((g) => ({ ...g })) } : {}),
      };
    },
  );

  const practicedStudents = studentSummaries.filter((s) => s.hasPracticed);
  const unpracticedStudents = studentSummaries.filter((s) => !s.hasPracticed);

  const accuracyValues = studentSummaries
    .map((s) => s.accuracyPercent)
    .filter((v): v is number => v !== null);
  const averageAccuracyPercent =
    accuracyValues.length > 0
      ? Math.round(
          (accuracyValues.reduce((sum, v) => sum + v, 0) /
            accuracyValues.length) *
            10,
        ) / 10
      : null;

  const mostActiveStudent =
    practicedStudents.length > 0
      ? [...practicedStudents].sort((a, b) => {
          if (b.totalAttempts !== a.totalAttempts) {
            return b.totalAttempts - a.totalAttempts;
          }
          if (b.practicedLessonCount !== a.practicedLessonCount) {
            return b.practicedLessonCount - a.practicedLessonCount;
          }
          if (b.streakDays !== a.streakDays) {
            return b.streakDays - a.streakDays;
          }
          return a.label.localeCompare(b.label, 'vi');
        })[0]
      : null;

  const totalStudents = studentSummaries.length;
  const classWeakWords: HomeClassWeakWordRow[] = Array.from(
    classWeakAgg.entries(),
  )
    .map(([wordId, info]) => {
      const meta = wordMeta.get(wordId);
      const studentCount = info.studentLabels.size;
      const studentPercent =
        totalStudents > 0
          ? Math.round((studentCount / totalStudents) * 1000) / 10
          : 0;
      return {
        wordId,
        en: meta?.en ?? wordId,
        vi: meta?.vi ?? '',
        studentCount,
        studentPercent,
        totalWrong: info.totalWrong,
        studentLabels: Array.from(info.studentLabels).sort((a, b) =>
          a.localeCompare(b, 'vi'),
        ),
      };
    })
    .sort((a, b) => {
      if (b.studentCount !== a.studentCount) {
        return b.studentCount - a.studentCount;
      }
      if (b.totalWrong !== a.totalWrong) {
        return b.totalWrong - a.totalWrong;
      }
      return a.wordId.localeCompare(b.wordId);
    })
    .slice(0, Math.max(0, maxClassWeak));

  return {
    totalStudents,
    practicedStudentCount: practicedStudents.length,
    averageAccuracyPercent,
    students: studentSummaries,
    unpracticedStudents,
    mostActiveStudent,
    classWeakWords,
  };
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Định dạng báo cáo luyện ở nhà ra CSV (có UTF-8 BOM cho Excel và chặn formula injection).
 */
export function formatHomePracticeReportCsv(
  report: HomePracticeClassReport,
): string {
  const rows: string[] = [];
  const pushRow = (cells: Array<string | number>) => {
    rows.push(cells.map(escapeCsvCell).join(','));
  };

  pushRow([
    'Mục',
    'Học sinh / Từ vựng',
    'Trạng thái / Nghĩa',
    'Số bài / Số em sai',
    'Số lượt / Tỷ lệ lớp (%)',
    'Tỷ lệ đúng (%) / Tổng lần sai',
    'Chuỗi ngày',
    'Lần luyện gần nhất',
  ]);

  for (const s of report.students) {
    pushRow([
      'Học sinh',
      s.label,
      s.hasPracticed ? 'Đã luyện' : 'Chưa luyện',
      s.practicedLessonCount,
      s.totalAttempts,
      s.accuracyPercent !== null ? `${s.accuracyPercent}%` : 'Chưa có',
      s.streakDays,
      s.lastPracticedAt ? s.lastPracticedAt.slice(0, 10) : 'Chưa luyện',
    ]);
  }

  for (const w of report.classWeakWords) {
    pushRow([
      'Từ yếu lớp',
      w.en,
      w.vi,
      w.studentCount,
      `${w.studentPercent}%`,
      w.totalWrong,
      '',
      '',
    ]);
  }

  for (const s of report.unpracticedStudents) {
    pushRow([
      'Chưa luyện ở nhà',
      s.label,
      'Chưa luyện',
      0,
      0,
      'Chưa có',
      0,
      'Chưa luyện',
    ]);
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
