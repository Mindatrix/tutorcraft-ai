import { FIXTURE_LESSONS, FIXTURE_PROGRESS_BY_LESSON } from './fixtures';
import {
  applyAttemptToProgress,
  loadDemoHomeProgress,
  saveDemoHomeProgress,
  type HomeProgressStorageLike,
} from './quick-practice';
import type {
  LessonAttempt,
  LessonProgress,
  LessonSnapshot,
  LessonSnapshotSettings,
  LessonWordSnapshot,
} from './types';

export type HomePracticeSourceMode = 'demo' | 'api';

export type HomePracticeErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'archived'
  | 'rate_limited'
  | 'bad_request'
  | 'server_unavailable'
  | 'network_error'
  | 'invalid_response';

export interface HomePracticeDataError {
  code: HomePracticeErrorCode;
  status?: number;
  message: string;
  retryAfterSec?: number;
}

export type LoadLessonsResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      homePracticeEnabled: boolean;
      lessons: LessonSnapshot[];
      progressByLessonId: Record<string, LessonProgress>;
      fromStorage?: boolean;
    }
  | {
      ok: false;
      mode: HomePracticeSourceMode;
      error: HomePracticeDataError;
    };

export interface SubmitAttemptInput {
  correct: number;
  total: number;
  wrongWordIds: string[];
  completed: boolean;
}

export type SubmitAttemptResult =
  | {
      ok: true;
      mode: HomePracticeSourceMode;
      progress: LessonProgress;
    }
  | {
      ok: false;
      mode: HomePracticeSourceMode;
      error: HomePracticeDataError;
    };

export interface HomePracticeDataSource {
  readonly mode: HomePracticeSourceMode;
  loadLessons(): Promise<LoadLessonsResult>;
  submitAttempt(
    lessonId: string,
    attempt: SubmitAttemptInput,
  ): Promise<SubmitAttemptResult>;
}

/**
 * Chỉ bật chế độ gọi API thật khi URL có `?source=api`; mặc định luôn là `demo`.
 */
export function resolveHomePracticeSourceMode(
  sourceParam: string | null | undefined,
): HomePracticeSourceMode {
  return sourceParam?.trim().toLowerCase() === 'api' ? 'api' : 'demo';
}

// =========================================================================
// ÁNH XẠ DỮ LIỆU API -> HỢP ĐỒNG types.ts (KHÔNG ĐỔI HỢP ĐỒNG)
// =========================================================================

function mapApiWord(raw: unknown, idx: number): LessonWordSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const en = typeof o.en === 'string' ? o.en.trim() : '';
  const vi = typeof o.vi === 'string' ? o.vi.trim() : '';
  if (!en || !vi) return null;
  const id =
    typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `word-${idx + 1}`;
  return {
    id,
    en,
    vi,
    ...(typeof o.ipa === 'string' && o.ipa.trim() ? { ipa: o.ipa.trim() } : {}),
    ...(typeof o.exampleEn === 'string' && o.exampleEn.trim()
      ? { exampleEn: o.exampleEn.trim() }
      : {}),
  };
}

function mapApiSettings(raw: unknown): LessonSnapshotSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  const settings: LessonSnapshotSettings = {};
  if (typeof o.roundSize === 'number' && Number.isFinite(o.roundSize)) {
    settings.roundSize = o.roundSize;
  }
  if (
    o.direction === 'en-vi' ||
    o.direction === 'vi-en' ||
    o.direction === 'mixed'
  ) {
    settings.direction = o.direction;
  }
  if (o.extra && typeof o.extra === 'object' && !Array.isArray(o.extra)) {
    const cleanExtra: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(o.extra as Record<string, unknown>)) {
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean'
      ) {
        cleanExtra[k] = v;
      }
    }
    if (Object.keys(cleanExtra).length > 0) {
      settings.extra = cleanExtra;
    }
  }
  return settings;
}

export function mapApiLessonToSnapshot(raw: unknown): LessonSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (!id || !title) return null;

  const words = Array.isArray(o.words)
    ? o.words
        .map((w, idx) => mapApiWord(w, idx))
        .filter((w): w is LessonWordSnapshot => w !== null)
    : [];

  const gameId =
    typeof o.gameId === 'string' && o.gameId.trim()
      ? o.gameId.trim()
      : typeof o.game === 'string' && o.game.trim()
        ? o.game.trim()
        : 'practice';

  return {
    id,
    classId: typeof o.classId === 'string' ? o.classId : '',
    title,
    topicId:
      typeof o.topicId === 'string' && o.topicId.trim()
        ? o.topicId.trim()
        : 'chua-phan-loai',
    topicName:
      typeof o.topicName === 'string' && o.topicName.trim()
        ? o.topicName.trim()
        : 'Chưa phân loại',
    words,
    gameId,
    taughtAt:
      typeof o.taughtAt === 'string' && o.taughtAt.trim()
        ? o.taughtAt
        : new Date(0).toISOString(),
    settings: mapApiSettings(o.settings),
  };
}

export function mapApiProgressToLessonProgress(
  raw: unknown,
): LessonProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const lessonId = typeof o.lessonId === 'string' ? o.lessonId.trim() : '';
  if (!lessonId) return null;

  const attempts: LessonAttempt[] = [];
  if (Array.isArray(o.attempts)) {
    for (const item of o.attempts) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const a = item as Record<string, unknown>;
      if (
        typeof a.at === 'string' &&
        typeof a.correct === 'number' &&
        Number.isFinite(a.correct) &&
        typeof a.total === 'number' &&
        Number.isFinite(a.total) &&
        a.total >= 0
      ) {
        const total = Math.max(0, Math.floor(a.total));
        const correct = Math.max(0, Math.min(total, Math.floor(a.correct)));
        attempts.push({ at: a.at, correct, total });
      }
    }
  }

  const wrongWordIds = Array.isArray(o.wrongWordIds)
    ? o.wrongWordIds.filter(
        (w): w is string => typeof w === 'string' && w.trim().length > 0,
      )
    : [];

  const lastPracticedAt =
    typeof o.lastPracticedAt === 'string' && o.lastPracticedAt.trim()
      ? o.lastPracticedAt
      : null;

  return {
    lessonId,
    attempts,
    wrongWordIds,
    lastPracticedAt,
    completed: Boolean(o.completed),
  };
}

// =========================================================================
// BẢN DEMO (DỮ LIỆU MẪU + LOCALSTORAGE)
// =========================================================================

export function createDemoHomePracticeDataSource(options?: {
  storage?: HomeProgressStorageLike | null;
  now?: () => Date;
}): HomePracticeDataSource {
  const getNow = options?.now ?? (() => new Date());

  return {
    mode: 'demo',

    async loadLessons(): Promise<LoadLessonsResult> {
      const loaded = loadDemoHomeProgress(
        FIXTURE_PROGRESS_BY_LESSON,
        options?.storage,
      );
      return {
        ok: true,
        mode: 'demo',
        homePracticeEnabled: true,
        lessons: FIXTURE_LESSONS.map((l) => ({
          ...l,
          words: l.words.map((w) => ({ ...w })),
          settings: { ...l.settings },
        })),
        progressByLessonId: loaded.byLessonId,
        fromStorage: loaded.fromStorage,
      };
    },

    async submitAttempt(
      lessonId: string,
      attempt: SubmitAttemptInput,
    ): Promise<SubmitAttemptResult> {
      const loaded = loadDemoHomeProgress(
        FIXTURE_PROGRESS_BY_LESSON,
        options?.storage,
      );
      const nextProgress = applyAttemptToProgress(
        loaded.byLessonId[lessonId],
        lessonId,
        {
          correct: attempt.correct,
          total: attempt.total,
          wrongWordIds: attempt.wrongWordIds,
        },
        attempt.completed,
        getNow(),
      );
      saveDemoHomeProgress(
        {
          ...loaded.byLessonId,
          [lessonId]: nextProgress,
        },
        options?.storage,
      );
      return {
        ok: true,
        mode: 'demo',
        progress: nextProgress,
      };
    },
  };
}

// =========================================================================
// BẢN API THẬT (GET /api/student/lessons & POST /api/student/lessons/[lid]/attempts)
// =========================================================================

async function readJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const data = await res.json();
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function mapHttpError(
  status: number,
  body: Record<string, unknown> | null,
): HomePracticeDataError {
  const serverMsg =
    typeof body?.error === 'string' && body.error.trim()
      ? body.error.trim()
      : null;
  const retryAfterSec =
    typeof body?.retryAfterSec === 'number' && Number.isFinite(body.retryAfterSec)
      ? body.retryAfterSec
      : undefined;

  if (status === 401) {
    return {
      code: 'unauthorized',
      status,
      message:
        serverMsg ?? 'Em hãy đăng nhập bằng mã lớp trước để xem và luyện bài nhé.',
    };
  }
  if (status === 403) {
    return {
      code: 'forbidden',
      status,
      message:
        serverMsg ?? 'Thầy/cô đang tắt Luyện ở nhà cho lớp này.',
    };
  }
  if (status === 404) {
    return {
      code: 'not_found',
      status,
      message:
        serverMsg ?? 'Không tìm thấy bài học này trong lớp của em.',
    };
  }
  if (status === 409) {
    return {
      code: 'archived',
      status,
      message:
        serverMsg ?? 'Bài học này đã được lưu trữ nên không nộp lượt luyện mới được.',
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limited',
      status,
      retryAfterSec,
      message:
        serverMsg ??
        'Em đã luyện bài này nhiều lần trong một giờ. Nghỉ một chút rồi thử lại nhé!',
    };
  }
  if (status === 400) {
    return {
      code: 'bad_request',
      status,
      message: serverMsg ?? 'Dữ liệu gửi lên chưa hợp lệ. Hãy thử lại.',
    };
  }
  return {
    code: 'server_unavailable',
    status,
    message: serverMsg ?? 'Máy chủ đang bận, em thử lại sau nhé.',
  };
}

export function createApiHomePracticeDataSource(options?: {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): HomePracticeDataSource {
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const base = (options?.baseUrl ?? '').replace(/\/+$/, '');

  return {
    mode: 'api',

    async loadLessons(): Promise<LoadLessonsResult> {
      try {
        const res = await fetchFn(`${base}/api/student/lessons`, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapHttpError(res.status, body),
          };
        }
        if (!body) {
          return {
            ok: false,
            mode: 'api',
            error: {
              code: 'invalid_response',
              status: res.status,
              message: 'Phản hồi từ máy chủ không hợp lệ.',
            },
          };
        }

        const homePracticeEnabled = body.homePracticeEnabled !== false;
        const lessons = Array.isArray(body.lessons)
          ? body.lessons
              .map(mapApiLessonToSnapshot)
              .filter((l): l is LessonSnapshot => l !== null)
          : [];

        const progressByLessonId: Record<string, LessonProgress> = {};
        if (Array.isArray(body.progress)) {
          for (const rawProg of body.progress) {
            const mapped = mapApiProgressToLessonProgress(rawProg);
            if (mapped) {
              progressByLessonId[mapped.lessonId] = mapped;
            }
          }
        }

        return {
          ok: true,
          mode: 'api',
          homePracticeEnabled,
          lessons,
          progressByLessonId,
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ. Em kiểm tra mạng rồi thử lại nhé!',
          },
        };
      }
    },

    async submitAttempt(
      lessonId: string,
      attempt: SubmitAttemptInput,
    ): Promise<SubmitAttemptResult> {
      try {
        const res = await fetchFn(
          `${base}/api/student/lessons/${encodeURIComponent(lessonId)}/attempts`,
          {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              correct: attempt.correct,
              total: attempt.total,
              wrongWordIds: attempt.wrongWordIds,
              completed: attempt.completed,
            }),
          },
        );
        const body = await readJsonSafe(res);
        if (!res.ok) {
          return {
            ok: false,
            mode: 'api',
            error: mapHttpError(res.status, body),
          };
        }
        const mapped = mapApiProgressToLessonProgress(body?.progress);
        if (!mapped) {
          return {
            ok: false,
            mode: 'api',
            error: {
              code: 'invalid_response',
              status: res.status,
              message: 'Đã gửi kết quả nhưng phản hồi máy chủ không đúng định dạng.',
            },
          };
        }
        return {
          ok: true,
          mode: 'api',
          progress: mapped,
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          error: {
            code: 'network_error',
            message: 'Không kết nối được máy chủ để lưu kết quả. Em hãy thử lại!',
          },
        };
      }
    },
  };
}

export function createHomePracticeDataSource(
  mode: HomePracticeSourceMode,
  options?: {
    fetchImpl?: typeof fetch;
    baseUrl?: string;
    storage?: HomeProgressStorageLike | null;
    now?: () => Date;
  },
): HomePracticeDataSource {
  if (mode === 'api') {
    return createApiHomePracticeDataSource({
      fetchImpl: options?.fetchImpl,
      baseUrl: options?.baseUrl,
    });
  }
  return createDemoHomePracticeDataSource({
    storage: options?.storage,
    now: options?.now,
  });
}
