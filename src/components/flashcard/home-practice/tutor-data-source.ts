import {
  ALL_TOPIC_GROUPS,
  createCustomTopic as createLocalCustomTopic,
  loadCustomTopics,
  type Topic,
  type TopicGroupId,
  type TopicStorageLike,
} from '../topics';
import {
  mapApiLessonToSnapshot,
  type HomePracticeDataError,
  type HomePracticeSourceMode,
} from './data-source';
import {
  FIXTURE_CLASSES,
  FIXTURE_CLASS_SETTINGS,
  FIXTURE_CLASS_STUDENTS,
  FIXTURE_LESSONS,
  FIXTURE_PROGRESS_BY_STUDENT,
} from './fixtures';
import { buildLessonSnapshot, type LessonDraft } from './lesson-draft';
import type {
  HomePracticeStudentRef,
  LessonAttempt,
  LessonProgress,
  LessonSnapshot,
} from './types';
// Chơi một mình từ Bài (PR S3): sources and soloGames from the results API, added only.
import { mapApiSoloGames, mapApiSourceCounts } from './attempt-sources';
import { authFetch } from '../../../client/supabaseBrowser';

/**
 * PR N1: the tutor's API routes (/api/classes, /api/lessons…) read the tutor from the Bearer token
 * of the Studio's sign-in (auth.ts requireTutor), never from a cookie. The plain fetch sent none, so
 * Giao bài always got 401 ("cần đăng nhập") even right after signing in at /tutor/create.
 */
const tutorFetch: typeof fetch = (input, init) => authFetch(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, init);

export interface TutorClassItem {
  id: string;
  name: string;
  code?: string;
  studentCount?: number;
  archivedAt: string | null;
}

export interface TutorLessonItem extends LessonSnapshot {
  archivedAt: string | null;
}

export type LoadTutorClassesResult =
  | { ok: true; mode: HomePracticeSourceMode; classes: TutorClassItem[] }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export type LoadTutorTopicsResult =
  | { ok: true; mode: HomePracticeSourceMode; customTopics: Topic[] }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export type CreateTutorTopicResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      topic: Topic;
      customTopics?: Topic[];
    }
  | {
      ok: false;
      mode: HomePracticeSourceMode;
      error: HomePracticeDataError;
      existing?: Topic;
    };

export type LoadTutorLessonsResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      homePracticeEnabled: boolean;
      lessons: TutorLessonItem[];
    }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export type CreateTutorLessonResult =
  | { ok: true; mode: HomePracticeSourceMode; lesson: TutorLessonItem }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export type ArchiveTutorLessonResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      lessonId: string;
      archivedAt: string;
    }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export type LoadTutorResultsResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      homePracticeEnabled: boolean;
      students: HomePracticeStudentRef[];
      lessons: LessonSnapshot[];
      progressByStudent: Record<string, Record<string, LessonProgress>>;
    }
  | { ok: false; mode: HomePracticeSourceMode; error: HomePracticeDataError };

export interface TutorHomePracticeDataSource {
  readonly mode: HomePracticeSourceMode;
  loadClasses(): Promise<LoadTutorClassesResult>;
  loadTopics(): Promise<LoadTutorTopicsResult>;
  createTopic(input: {
    name: string;
    groupId: TopicGroupId;
  }): Promise<CreateTutorTopicResult>;
  loadLessons(classId: string): Promise<LoadTutorLessonsResult>;
  createLesson(
    classId: string,
    draft: LessonDraft,
    customTopics?: readonly Topic[],
  ): Promise<CreateTutorLessonResult>;
  archiveLesson(
    classId: string,
    lessonId: string,
  ): Promise<ArchiveTutorLessonResult>;
  loadResults(classId: string): Promise<LoadTutorResultsResult>;
}

// =========================================================================
// ÁNH XẠ DỮ LIỆU API PHÍA GIA SƯ
// =========================================================================

const VALID_GROUPS = new Set<TopicGroupId>(
  ALL_TOPIC_GROUPS.map((g) => g.id),
);

async function readJsonSafe(
  res: Response,
): Promise<Record<string, unknown> | null> {
  try {
    const data = await res.json();
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function mapTutorHttpError(
  status: number,
  body: Record<string, unknown> | null,
): HomePracticeDataError {
  const serverMsg =
    typeof body?.error === 'string' && body.error.trim()
      ? body.error.trim()
      : null;

  if (status === 401) {
    return {
      code: 'unauthorized',
      status,
      message:
        serverMsg ??
        'Gia sư chưa đăng nhập. Hãy đăng nhập tài khoản gia sư trước.',
    };
  }
  if (status === 403) {
    return {
      code: 'forbidden',
      status,
      message: serverMsg ?? 'Bạn không có quyền thao tác trên lớp học này.',
    };
  }
  if (status === 404) {
    return {
      code: 'not_found',
      status,
      message: serverMsg ?? 'Không tìm thấy lớp học hoặc bài học tương ứng.',
    };
  }
  if (status === 409) {
    return {
      code: 'archived',
      status,
      message:
        serverMsg ??
        'Lớp hoặc bài học đã lưu trữ nên không thể thêm hoặc sửa.',
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limited',
      status,
      message: serverMsg ?? 'Quá nhiều yêu cầu. Đợi một chút rồi thử lại nhé.',
    };
  }
  if (status === 400) {
    return {
      code: 'bad_request',
      status,
      message: serverMsg ?? 'Dữ liệu gửi lên chưa hợp lệ. Hãy kiểm tra lại.',
    };
  }
  return {
    code: 'server_unavailable',
    status,
    message: serverMsg ?? 'Máy chủ chưa sẵn sàng hoặc đang bận, thử lại sau.',
  };
}

function mapApiClassItem(raw: unknown): TutorClassItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  if (!id || !name) return null;
  return {
    id,
    name,
    ...(typeof o.code === 'string' && o.code.trim() ? { code: o.code.trim() } : {}),
    ...(typeof o.studentCount === 'number' && Number.isFinite(o.studentCount)
      ? { studentCount: o.studentCount }
      : {}),
    archivedAt:
      typeof o.archivedAt === 'string' && o.archivedAt.trim()
        ? o.archivedAt
        : null,
  };
}

function mapApiTutorLesson(raw: unknown): TutorLessonItem | null {
  const base = mapApiLessonToSnapshot(raw);
  if (!base) return null;
  const o = raw as Record<string, unknown>;
  return {
    ...base,
    archivedAt:
      typeof o.archivedAt === 'string' && o.archivedAt.trim()
        ? o.archivedAt
        : null,
  };
}

function mapApiAnyTopic(raw: unknown): Topic | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  const groupId = o.groupId as TopicGroupId;
  if (!id || !name || !VALID_GROUPS.has(groupId)) return null;
  return {
    id,
    name,
    groupId,
    ...(o.isCustom === true ? { isCustom: true } : {}),
  };
}

function mapApiCustomTopic(raw: unknown): Topic | null {
  const base = mapApiAnyTopic(raw);
  if (!base || base.isCustom !== true) return null;
  return base;
}

const ISO_DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Ánh xạ `lessonResults` từ GET /api/classes/[id]/results sang cặp
 * `(students, progressByStudent)` để tái sử dụng trực tiếp `buildHomePracticeReport`.
 * Đọc `streakDays` và `practiceDates` thật từ server nếu có; thiếu (bản cũ) thì để undefined
 * để `buildHomePracticeReport` tự quay về cách tính cũ không lỗi.
 */
export function mapApiClassLessonResults(
  rawLessonResults: unknown,
): {
  students: HomePracticeStudentRef[];
  progressByStudent: Record<string, Record<string, LessonProgress>>;
} {
  const students: HomePracticeStudentRef[] = [];
  const progressByStudent: Record<string, Record<string, LessonProgress>> = {};
  if (!Array.isArray(rawLessonResults)) {
    return { students, progressByStudent };
  }

  rawLessonResults.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
    const o = entry as Record<string, unknown>;
    const studentId =
      typeof o.studentId === 'string' && o.studentId.trim()
        ? o.studentId.trim()
        : typeof o.id === 'string' && o.id.trim()
          ? o.id.trim()
          : `stu-${idx + 1}`;
    const label =
      typeof o.nickname === 'string' && o.nickname.trim()
        ? o.nickname.trim()
        : typeof o.name === 'string' && o.name.trim()
          ? o.name.trim()
          : `Học sinh #${idx + 1}`;

    const streakDays =
      typeof o.streakDays === 'number' &&
      Number.isFinite(o.streakDays) &&
      o.streakDays >= 0
        ? Math.floor(o.streakDays)
        : undefined;

    let practiceDates: string[] | undefined;
    if (Array.isArray(o.practiceDates)) {
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const d of o.practiceDates) {
        if (typeof d !== 'string') continue;
        const trimmed = d.trim();
        if (!ISO_DATE_KEY_RE.test(trimmed) || seen.has(trimmed)) continue;
        seen.add(trimmed);
        cleaned.push(trimmed);
      }
      practiceDates = cleaned;
    }

    // Chơi một mình (S3): absent from an older server, then left out.
    const sources = mapApiSourceCounts(o.sources);
    const soloGames = mapApiSoloGames(o.soloGames);
    const studentRef: HomePracticeStudentRef = {
      id: studentId,
      label,
      ...(streakDays !== undefined ? { streakDays } : {}),
      ...(practiceDates !== undefined ? { practiceDates } : {}),
      ...(sources ? { sources } : {}),
      ...(soloGames && soloGames.length ? { soloGames } : {}),
    };
    students.push(studentRef);
    const byLesson: Record<string, LessonProgress> = {};

    if (Array.isArray(o.lessons)) {
      for (const item of o.lessons) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const lr = item as Record<string, unknown>;
        const lessonId =
          typeof lr.lessonId === 'string' ? lr.lessonId.trim() : '';
        if (!lessonId) continue;

        const attemptCount =
          typeof lr.attempts === 'number' && Number.isFinite(lr.attempts)
            ? Math.max(0, Math.floor(lr.attempts))
            : 0;
        const lastObj =
          lr.last && typeof lr.last === 'object' && !Array.isArray(lr.last)
            ? (lr.last as Record<string, unknown>)
            : null;
        const wrongWordIds = Array.isArray(lr.wrongWordIds)
          ? lr.wrongWordIds.filter(
              (w): w is string => typeof w === 'string' && w.trim().length > 0,
            )
          : [];

        const attempts: LessonAttempt[] = [];
        let lastPracticedAt: string | null = null;
        if (lastObj) {
          const at =
            typeof lastObj.at === 'string' && lastObj.at.trim()
              ? lastObj.at
              : typeof lastObj.createdAt === 'string' && lastObj.createdAt.trim()
                ? lastObj.createdAt
                : '';
          const total =
            typeof lastObj.total === 'number' && Number.isFinite(lastObj.total)
              ? Math.max(0, Math.floor(lastObj.total))
              : 0;
          const correct =
            typeof lastObj.correct === 'number' &&
            Number.isFinite(lastObj.correct)
              ? Math.max(0, Math.min(total, Math.floor(lastObj.correct)))
              : 0;
          if (at) lastPracticedAt = at;
          // Điền đủ số lượt để totalAttempts khớp với số lượt server đếm
          for (let k = 0; k < Math.max(0, attemptCount - 1); k += 1) {
            attempts.push({ at: '', correct: 0, total: 0 });
          }
          attempts.push({ at, correct, total });
        } else if (attemptCount > 0) {
          for (let k = 0; k < attemptCount; k += 1) {
            attempts.push({ at: '', correct: 0, total: 0 });
          }
        }

        if (attemptCount > 0 || wrongWordIds.length > 0 || lastPracticedAt) {
          byLesson[lessonId] = {
            lessonId,
            attempts,
            wrongWordIds,
            lastPracticedAt,
            completed: Boolean(lr.completed),
          };
        }
      }
    }

    progressByStudent[studentId] = byLesson;
  });

  return { students, progressByStudent };
}

// =========================================================================
// BẢN DEMO (DỮ LIỆU MẪU)
// =========================================================================

export function createDemoTutorDataSource(options?: {
  now?: () => Date;
  storage?: TopicStorageLike | null;
}): TutorHomePracticeDataSource {
  const getNow = options?.now ?? (() => new Date());
  let seq = 1;

  return {
    mode: 'demo',

    async loadClasses(): Promise<LoadTutorClassesResult> {
      return {
        ok: true,
        mode: 'demo',
        classes: FIXTURE_CLASSES.map((c) => ({
          id: c.id,
          name: c.name,
          code: c.id,
          studentCount: c.studentCount,
          archivedAt: null,
        })),
      };
    },

    async loadTopics(): Promise<LoadTutorTopicsResult> {
      return {
        ok: true,
        mode: 'demo',
        customTopics: loadCustomTopics(options?.storage),
      };
    },

    async createTopic(input: {
      name: string;
      groupId: TopicGroupId;
    }): Promise<CreateTutorTopicResult> {
      const res = createLocalCustomTopic(input, options?.storage);
      if (!res.ok) {
        return {
          ok: false,
          mode: 'demo',
          error: {
            code: res.duplicate ? 'archived' : 'bad_request',
            message: res.error,
          },
          existing: res.duplicate,
        };
      }
      return {
        ok: true,
        mode: 'demo',
        topic: res.topic,
        customTopics: res.customTopics,
      };
    },

    async loadLessons(classId: string): Promise<LoadTutorLessonsResult> {
      return {
        ok: true,
        mode: 'demo',
        homePracticeEnabled: FIXTURE_CLASS_SETTINGS.homePracticeEnabled,
        lessons: FIXTURE_LESSONS.filter((l) => l.classId === classId).map(
          (l) => ({
            ...l,
            words: l.words.map((w) => ({ ...w })),
            settings: { ...l.settings },
            archivedAt: null,
          }),
        ),
      };
    },

    async createLesson(
      classId: string,
      draft: LessonDraft,
      customTopics: readonly Topic[] = [],
    ): Promise<CreateTutorLessonResult> {
      try {
        const currentSeq = seq;
        seq += 1;
        const snap = buildLessonSnapshot(
          { ...draft, classId },
          getNow(),
          () => `lesson-giao-${currentSeq}`,
          customTopics,
        );
        return {
          ok: true,
          mode: 'demo',
          lesson: { ...snap, archivedAt: null },
        };
      } catch (err) {
        return {
          ok: false,
          mode: 'demo',
          error: {
            code: 'bad_request',
            message:
              err instanceof Error ? err.message : 'Bản nháp bài không hợp lệ.',
          },
        };
      }
    },

    async archiveLesson(
      _classId: string,
      lessonId: string,
    ): Promise<ArchiveTutorLessonResult> {
      return {
        ok: true,
        mode: 'demo',
        lessonId,
        archivedAt: getNow().toISOString(),
      };
    },

    async loadResults(): Promise<LoadTutorResultsResult> {
      const copiedProgress: Record<string, Record<string, LessonProgress>> = {};
      for (const [sid, map] of Object.entries(FIXTURE_PROGRESS_BY_STUDENT)) {
        copiedProgress[sid] = {};
        for (const [lid, prog] of Object.entries(map)) {
          copiedProgress[sid][lid] = {
            ...prog,
            attempts: prog.attempts.map((a) => ({ ...a })),
            wrongWordIds: [...prog.wrongWordIds],
          };
        }
      }
      return {
        ok: true,
        mode: 'demo',
        homePracticeEnabled: FIXTURE_CLASS_SETTINGS.homePracticeEnabled,
        students: FIXTURE_CLASS_STUDENTS.map((s) => ({ ...s })),
        lessons: FIXTURE_LESSONS.map((l) => ({
          ...l,
          words: l.words.map((w) => ({ ...w })),
          settings: { ...l.settings },
        })),
        progressByStudent: copiedProgress,
      };
    },
  };
}

// =========================================================================
// BẢN API THẬT (GIA SƯ)
// =========================================================================

export function createApiTutorDataSource(options?: {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): TutorHomePracticeDataSource {
  const fetchFn = options?.fetchImpl ?? tutorFetch;
  const base = (options?.baseUrl ?? '').replace(/\/+$/, '');

  return {
    mode: 'api',

    async loadClasses(): Promise<LoadTutorClassesResult> {
      try {
        const res = await fetchFn(`${base}/api/classes`, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
          };
        }
        const classes = Array.isArray(body?.classes)
          ? body.classes
              .map(mapApiClassItem)
              .filter((c): c is TutorClassItem => c !== null)
          : [];
        return { ok: true, mode: 'api', classes };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.',
          },
        };
      }
    },

    async loadTopics(): Promise<LoadTutorTopicsResult> {
      try {
        const res = await fetchFn(`${base}/api/topics`, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
          };
        }
        const customTopics = Array.isArray(body?.topics)
          ? body.topics
              .map(mapApiCustomTopic)
              .filter((t): t is Topic => t !== null)
          : [];
        return { ok: true, mode: 'api', customTopics };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không tải được danh sách chủ đề từ máy chủ.',
          },
        };
      }
    },

    async createTopic(input: {
      name: string;
      groupId: TopicGroupId;
    }): Promise<CreateTutorTopicResult> {
      try {
        const res = await fetchFn(`${base}/api/topics`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: input.name.trim(),
            groupId: input.groupId,
          }),
        });
        const body = await readJsonSafe(res);
        if (!res.ok) {
          const existing = mapApiAnyTopic(body?.existing) ?? undefined;
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
            ...(existing ? { existing } : {}),
          };
        }
        const created = mapApiCustomTopic(body?.topic);
        if (!created) {
          return {
            ok: false,
            mode: 'api',
            error: {
              code: 'invalid_response',
              status: res.status,
              message: 'Phản hồi tạo chủ đề từ máy chủ không đúng định dạng.',
            },
          };
        }

        // Lấy lại danh sách chủ đề mới nhất từ GET /api/topics
        const refreshed = await this.loadTopics();
        return {
          ok: true,
          mode: 'api',
          topic: created,
          ...(refreshed.ok ? { customTopics: refreshed.customTopics } : {}),
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message:
              'Không kết nối được máy chủ để tạo chủ đề. Hãy kiểm tra mạng rồi thử lại.',
          },
        };
      }
    },

    async loadLessons(classId: string): Promise<LoadTutorLessonsResult> {
      try {
        const res = await fetchFn(
          `${base}/api/classes/${encodeURIComponent(classId)}/lessons?archived=include`,
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
          },
        );
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
          };
        }
        const lessons = Array.isArray(body?.lessons)
          ? body.lessons
              .map(mapApiTutorLesson)
              .filter((l): l is TutorLessonItem => l !== null)
          : [];
        return {
          ok: true,
          mode: 'api',
          homePracticeEnabled: body?.homePracticeEnabled !== false,
          lessons,
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ để tải danh sách bài đã giao.',
          },
        };
      }
    },

    async createLesson(
      classId: string,
      draft: LessonDraft,
    ): Promise<CreateTutorLessonResult> {
      try {
        const res = await fetchFn(
          `${base}/api/classes/${encodeURIComponent(classId)}/lessons`,
          {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: draft.title.trim(),
              topicId: draft.topicId,
              game: draft.gameId,
              words: draft.words.map((w) => ({
                id: w.id,
                en: w.en.trim(),
                vi: w.vi.trim(),
                ...(w.ipa ? { ipa: w.ipa } : {}),
                ...(w.exampleEn ? { exampleEn: w.exampleEn } : {}),
              })),
              settings: draft.settings ?? {},
            }),
          },
        );
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
          };
        }
        const mapped = mapApiTutorLesson(body?.lesson);
        if (!mapped) {
          return {
            ok: false,
            mode: 'api',
            error: {
              code: 'invalid_response',
              status: res.status,
              message: 'Phản hồi tạo bài từ máy chủ không đúng định dạng.',
            },
          };
        }
        return { ok: true, mode: 'api', lesson: mapped };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ để giao bài. Hãy thử lại.',
          },
        };
      }
    },

    async archiveLesson(
      classId: string,
      lessonId: string,
    ): Promise<ArchiveTutorLessonResult> {
      try {
        const res = await fetchFn(
          `${base}/api/classes/${encodeURIComponent(classId)}/lessons/${encodeURIComponent(lessonId)}`,
          {
            method: 'DELETE',
            credentials: 'same-origin',
          },
        );
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(res.status, body),
          };
        }
        const lessonObj =
          body?.lesson && typeof body.lesson === 'object'
            ? (body.lesson as Record<string, unknown>)
            : null;
        const archivedAt =
          typeof lessonObj?.archivedAt === 'string' && lessonObj.archivedAt
            ? lessonObj.archivedAt
            : new Date().toISOString();
        return { ok: true, mode: 'api', lessonId, archivedAt };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ để lưu trữ bài.',
          },
        };
      }
    },

    async loadResults(classId: string): Promise<LoadTutorResultsResult> {
      try {
        const [resultsRes, lessonsRes] = await Promise.all([
          fetchFn(
            `${base}/api/classes/${encodeURIComponent(classId)}/results`,
            {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
            },
          ),
          fetchFn(
            `${base}/api/classes/${encodeURIComponent(classId)}/lessons?archived=include`,
            {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
            },
          ).catch(() => null),
        ]);

        const resultsBody = await readJsonSafe(resultsRes);
        if (!resultsRes.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapTutorHttpError(resultsRes.status, resultsBody),
          };
        }

        let lessons: LessonSnapshot[] = [];
        let homePracticeEnabled = true;
        if (lessonsRes && lessonsRes.ok) {
          const lessonsBody = await readJsonSafe(lessonsRes);
          if (lessonsBody) {
            homePracticeEnabled = lessonsBody.homePracticeEnabled !== false;
            if (Array.isArray(lessonsBody.lessons)) {
              lessons = lessonsBody.lessons
                .map(mapApiLessonToSnapshot)
                .filter((l): l is LessonSnapshot => l !== null);
            }
          }
        }
        if (lessons.length === 0 && Array.isArray(resultsBody?.lessons)) {
          lessons = resultsBody.lessons
            .map(mapApiLessonToSnapshot)
            .filter((l): l is LessonSnapshot => l !== null);
        }

        const { students, progressByStudent } = mapApiClassLessonResults(
          resultsBody?.lessonResults,
        );

        return {
          ok: true,
          mode: 'api',
          homePracticeEnabled,
          students,
          lessons,
          progressByStudent,
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ để tải báo cáo lớp.',
          },
        };
      }
    },
  };
}

export function createTutorHomePracticeDataSource(
  mode: HomePracticeSourceMode,
  options?: {
    fetchImpl?: typeof fetch;
    baseUrl?: string;
    now?: () => Date;
    storage?: TopicStorageLike | null;
  },
): TutorHomePracticeDataSource {
  if (mode === 'api') {
    return createApiTutorDataSource({
      fetchImpl: options?.fetchImpl,
      baseUrl: options?.baseUrl,
    });
  }
  return createDemoTutorDataSource({
    now: options?.now,
    storage: options?.storage,
  });
}

/** Đường dẫn quay về Bàn làm việc của gia sư. */
export const TUTOR_WORKSPACE_HREF = '/tutor';

/** Tạo đường dẫn tới màn Giao bài cho lớp (mặc định ?source=api, kèm mã bài/lớp nếu có). */
export function buildAssignLessonHref(options?: {
  deckId?: string | null;
  classId?: string | null;
}): string {
  const params = new URLSearchParams({ source: 'api' });
  const deckId = options?.deckId?.trim();
  const classId = options?.classId?.trim();
  if (deckId) params.set('deckId', deckId);
  if (classId) params.set('classId', classId);
  return `/flashcard-demo/giao-bai?${params.toString()}`;
}

/** Tạo đường dẫn tới màn Xem kết quả / Báo cáo ở nhà (luôn có ?source=api, kèm mã lớp nếu có). */
export function buildHomeReportHref(classId?: string | null): string {
  const params = new URLSearchParams({ source: 'api' });
  const trimmed = classId?.trim();
  if (trimmed) params.set('classId', trimmed);
  return `/flashcard-demo/bao-cao-o-nha?${params.toString()}`;
}
