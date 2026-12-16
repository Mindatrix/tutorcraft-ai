import type { HomePracticeSourceMode } from './data-source';
import {
  FIXTURE_CLASS_CODE,
  FIXTURE_LESSONS,
  FIXTURE_STUDENT_NAME,
} from './fixtures';
import {
  BOT_NICKNAME,
  CLASS_MATCH_OPEN_MESSAGE,
  DUEL_MAX_DURATION_SEC,
  DUEL_MAX_QUESTIONS,
  normalizeDuelGameId,
  QUEUE_WAIT_BOT_SEC,
  READY_COUNTDOWN_SEC,
  type ClassRoomSummary,
  type DuelGameId,
  type QueueState,
  type RoomApiError,
  type RoomCancelReason,
  type RoomDataResult,
  type RoomOutcome,
  type RoomPlayer,
  type RoomResult,
  type RoomState,
  type RoomStatus,
} from './room-types';
import type { LessonSnapshot, LessonWordSnapshot } from './types';

/** Nhịp hỏi lại hàng chờ (2 giây/lần, tối đa 20 giây theo mục 4) */
export const QUEUE_POLL_INTERVAL_MS = 2000;
/** Nhịp hỏi lại tiến độ đối thủ trong trận (1,5–2 giây theo mục 4) */
export const ROOM_PROGRESS_POLL_INTERVAL_MS = 1800;

export interface RoomDataSource {
  joinQueue(input: {
    lessonId: string;
    game: DuelGameId;
  }): Promise<RoomDataResult<QueueState>>;
  cancelQueue(): Promise<RoomDataResult<{ ok: true; roomId?: string }>>;
  getQueue(): Promise<RoomDataResult<QueueState>>;
  getRoom(roomId: string): Promise<RoomDataResult<RoomState>>;
  ready(roomId: string): Promise<RoomDataResult<RoomState>>;
  sendProgress(
    roomId: string,
    progress: { answered: number; correct: number },
  ): Promise<
    RoomDataResult<{
      opponent: { answered: number; correct: number; finished: boolean };
    }>
  >;
  sendResult(
    roomId: string,
    payload: {
      correct: number;
      total: number;
      wrongWordIds: string[];
      completed: boolean;
    },
  ): Promise<RoomDataResult<RoomResult>>;
  leave(roomId: string): Promise<RoomDataResult<{ ok: true }>>;
  listClassRooms(classId: string): Promise<RoomDataResult<ClassRoomSummary[]>>;
}

// =========================================================================
// HÀM THUẦN CHO LOGIC PHÒNG 1-1 (DỄ KIỂM THỬ, KHÔNG PHỤ THUỘC ĐỒNG HỒ HỆ THỐNG)
// =========================================================================

/** Số câu của một trận 1-1: cố định 10 câu, ít hơn nếu bài có dưới 10 từ */
export function computeDuelQuestionCount(wordCount: number): number {
  if (!Number.isFinite(wordCount) || wordCount <= 0) return 0;
  return Math.min(DUEL_MAX_QUESTIONS, Math.floor(wordCount));
}

/** Tính thắng / thua / hòa theo số câu trả lời đúng của hai bên */
export function computeDuelOutcome(
  myCorrect: number,
  opponentCorrect: number,
): RoomOutcome {
  if (myCorrect > opponentCorrect) return 'win';
  if (myCorrect < opponentCorrect) return 'lose';
  return 'draw';
}

/** Số giây chờ còn lại trên đồng hồ 20 giây của hàng chờ */
export function computeQueueRemainingSec(waitedSec: number): number {
  if (!Number.isFinite(waitedSec) || waitedSec <= 0) return QUEUE_WAIT_BOT_SEC;
  return Math.max(0, QUEUE_WAIT_BOT_SEC - Math.floor(waitedSec));
}

/**
 * Phòng chỉ đủ dữ liệu để bắt đầu câu hỏi khi server đã trả cả `words` lẫn `seed`
 * (cả hai người chơi đã bấm Sẵn sàng).
 */
export function isRoomReadyToPlay(room: RoomState | null | undefined): boolean {
  if (!room) return false;
  return (
    room.words.length > 0 &&
    typeof room.seed === 'string' &&
    room.seed.trim().length > 0
  );
}

/**
 * Nhịp hỏi lại GET /api/student/rooms/[rid] khi chờ đối thủ bấm Sẵn sàng
 * hoặc chờ server phát `words` + `seed`.
 */
export function computeNextReadyPollDelayMs(
  status: RoomStatus,
  readyToPlay: boolean,
): number | null {
  if (readyToPlay) return null;
  if (status === 'waiting' || status === 'ready' || status === 'playing') {
    return ROOM_PROGRESS_POLL_INTERVAL_MS;
  }
  return null;
}

/**
 * Nhịp hỏi lại GET /api/student/rooms/[rid] sau khi mình nộp bài nhưng
 * server trả `pending: true, outcome: null` (đối thủ hoặc Bạn Máy chưa xong).
 */
export function computeNextResultPollDelayMs(
  pending: boolean,
  status: RoomStatus,
): number | null {
  if (!pending) return null;
  if (status === 'finished' || status === 'cancelled' || status === 'expired') {
    return null;
  }
  return ROOM_PROGRESS_POLL_INTERVAL_MS;
}

/**
 * Hàm thuần tính thời gian chờ lần hỏi hàng chờ tiếp theo (ms),
 * trả về null nếu không cần hỏi tiếp (đã ghép, đã hủy hoặc quá ngưỡng an toàn).
 */
export function computeNextQueuePollDelayMs(
  state: QueueState['state'],
  waitedSec: number,
  maxWaitSec: number = QUEUE_WAIT_BOT_SEC + 4,
): number | null {
  if (state !== 'waiting') return null;
  if (!Number.isFinite(waitedSec) || waitedSec < 0) {
    return QUEUE_POLL_INTERVAL_MS;
  }
  if (waitedSec > maxWaitSec) return null;
  return QUEUE_POLL_INTERVAL_MS;
}

/**
 * Hàm thuần tính thời gian chờ lần hỏi tiến độ đối thủ tiếp theo (ms).
 * Chỉ hỏi khi phòng đang `playing`.
 */
export function computeNextProgressPollDelayMs(
  status: RoomStatus,
): number | null {
  return status === 'playing' ? ROOM_PROGRESS_POLL_INTERVAL_MS : null;
}

function hashSeed(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Mô phỏng nhịp trả lời tất định của Bạn Máy theo thời gian trôi qua (giây):
 * - Mỗi câu mất từ 2.4 đến 4.4 giây (tự nhiên, không trả lời tức thì).
 * - Tỷ lệ đúng tối đa 90% (khoảng 70–85% tùy seed).
 */
export function computeBotProgressAtElapsed(
  elapsedSec: number,
  questionCount: number,
  seed: string,
): { answered: number; correct: number; finished: boolean } {
  const total = Math.max(0, Math.floor(questionCount));
  if (total === 0 || !Number.isFinite(elapsedSec) || elapsedSec <= 0) {
    return { answered: 0, correct: 0, finished: false };
  }

  const rng = hashSeed(`bot:${seed}`);
  let accTime = 0;
  let answered = 0;
  let correct = 0;
  const maxCorrectAllowed = Math.max(1, Math.floor(total * 0.9));

  for (let i = 0; i < total; i += 1) {
    const stepSec = 2.4 + rng() * 2.0; // 2.4s .. 4.4s mỗi câu
    const isRight = rng() < 0.78 && correct < maxCorrectAllowed;
    accTime += stepSec;
    if (elapsedSec >= accTime) {
      answered += 1;
      if (isRight) correct += 1;
    } else {
      break;
    }
  }

  return {
    answered,
    correct,
    finished: answered >= total,
  };
}

// =========================================================================
// DỮ LIỆU GIẢ PHÒNG CỦA LỚP CHO GIA SƯ (/flashcard-demo/phong-cua-lop)
// Chỉ dùng tên giả ("Em A", "Em B", "Em C") và "Bạn Máy" cho bot
// =========================================================================

export const FIXTURE_CLASS_ROOMS: readonly ClassRoomSummary[] = [
  {
    id: 'room-demo-open-1',
    classId: FIXTURE_CLASS_CODE,
    lessonId: 'lesson-dong-vat-01',
    lessonTitle: 'Động vật quanh em',
    topicName: 'Động vật',
    game: 'tug_of_war',
    status: 'playing',
    hasBot: true,
    questionCount: 5,
    createdAt: '2026-12-16T09:15:00.000Z',
    finishedAt: null,
    players: [
      { seat: 1, nickname: 'Em A', isBot: false, correct: 3, answered: 4 },
      { seat: 2, nickname: BOT_NICKNAME, isBot: true, correct: 2, answered: 3 },
    ],
  },
  {
    id: 'room-demo-open-2',
    classId: FIXTURE_CLASS_CODE,
    lessonId: 'lesson-thuc-an-02',
    lessonTitle: 'Bữa sáng & Món ăn',
    topicName: 'Thức ăn',
    game: 'kayak_rush',
    status: 'waiting',
    hasBot: false,
    questionCount: 5,
    createdAt: '2026-12-16T09:18:00.000Z',
    finishedAt: null,
    players: [
      { seat: 1, nickname: 'Em B', isBot: false, correct: 0, answered: 0 },
      { seat: 2, nickname: 'Em C', isBot: false, correct: 0, answered: 0 },
    ],
  },
  {
    id: 'room-demo-done-1',
    classId: FIXTURE_CLASS_CODE,
    lessonId: 'lesson-truong-hoc-03',
    lessonTitle: 'Đồ dùng lớp học',
    topicName: 'Lớp học và đồ dùng học tập',
    game: 'kayak_rush',
    status: 'finished',
    hasBot: true,
    questionCount: 5,
    createdAt: '2026-12-16T08:40:00.000Z',
    finishedAt: '2026-12-16T08:42:10.000Z',
    players: [
      { seat: 1, nickname: 'Em C', isBot: false, correct: 5, answered: 5 },
      { seat: 2, nickname: BOT_NICKNAME, isBot: true, correct: 4, answered: 5 },
    ],
  },
  {
    id: 'room-demo-done-2',
    classId: FIXTURE_CLASS_CODE,
    lessonId: 'lesson-du-lich-04',
    lessonTitle: 'Chuyến đi biển',
    topicName: 'Du lịch',
    game: 'tug_of_war',
    status: 'finished',
    hasBot: false,
    questionCount: 4,
    createdAt: '2026-12-16T08:20:00.000Z',
    finishedAt: '2026-12-16T08:21:50.000Z',
    players: [
      { seat: 1, nickname: 'Em A', isBot: false, correct: 3, answered: 4 },
      { seat: 2, nickname: 'Em B', isBot: false, correct: 3, answered: 4 },
    ],
  },
];

// =========================================================================
// BẢN DEMO ROOM DATA SOURCE (MÔ PHỎNG HÀNG CHỜ, PHÒNG, BOT & LỖI 409)
// =========================================================================

export interface DemoRoomDataSourceOptions {
  now?: () => number;
  /** Số giây chờ trước khi ghép trận (vd: 3 giây cho demo nhanh, hoặc 20 giây cho ghép bot chuẩn) */
  matchDelaySec?: number;
  /** Đối thủ giả lập: 'bot' ("Bạn Máy") hoặc 'human' ("Em B") */
  opponentKind?: 'bot' | 'human';
  /** Bật để giả lập lỗi 409 class-match-open khi lớp đang có trận cả lớp */
  simulateClassMatchOpen?: boolean;
  studentNickname?: string;
  lessons?: readonly LessonSnapshot[];
  /** Callback khi nộp kết quả phòng để tính vào tiến độ "Bài đã học" */
  onResultSaved?: (
    lessonId: string,
    payload: {
      correct: number;
      total: number;
      wrongWordIds: string[];
      completed: boolean;
    },
  ) => void;
}

interface InternalDemoRoom {
  state: RoomState;
  startedAtMs: number | null;
}

export function createDemoRoomDataSource(
  options: DemoRoomDataSourceOptions = {},
): RoomDataSource {
  const getNowMs = options.now ?? (() => Date.now());
  const matchDelaySec = Math.max(
    0,
    Math.min(QUEUE_WAIT_BOT_SEC, options.matchDelaySec ?? 3),
  );
  const opponentKind = options.opponentKind ?? 'bot';
  const studentNickname = options.studentNickname ?? FIXTURE_STUDENT_NAME;
  const lessons = options.lessons ?? FIXTURE_LESSONS;

  let seq = 1;
  let activeQueue: {
    lessonId: string;
    game: DuelGameId;
    enqueuedAtMs: number;
    matchedRoomId: string | null;
  } | null = null;

  const rooms = new Map<string, InternalDemoRoom>();

  const classMatchOpenError = (): RoomDataResult<never> => ({
    ok: false,
    error: {
      code: 'class-match-open',
      status: 409,
      message: CLASS_MATCH_OPEN_MESSAGE,
    },
  });

  const createMatchedRoom = (
    lesson: LessonSnapshot,
    game: DuelGameId,
    nowMs: number,
  ): InternalDemoRoom => {
    const id = `room-demo-${seq}`;
    seq += 1;
    const isBot = opponentKind === 'bot';
    const questionCount = computeDuelQuestionCount(lesson.words.length);

    const p1: RoomPlayer = {
      seat: 1,
      studentId: 'stu-a',
      nickname: studentNickname,
      isBot: false,
      isMe: true,
      ready: false,
      answered: 0,
      correct: 0,
      finished: false,
    };
    const p2: RoomPlayer = {
      seat: 2,
      studentId: isBot ? null : 'stu-b',
      nickname: isBot ? BOT_NICKNAME : 'Em B',
      isBot,
      isMe: false,
      ready: true, // Bot (hoặc bạn mẫu) luôn sẵn sàng nhanh
      answered: 0,
      correct: 0,
      finished: false,
    };

    const internal: InternalDemoRoom = {
      state: {
        id,
        classId: lesson.classId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        topicName: lesson.topicName,
        game,
        status: 'waiting',
        hasBot: isBot,
        questionCount,
        seed: `${id}-${lesson.id}`,
        words: [],
        players: [p1, p2],
        startsAt: null,
        endsAt: null,
        serverNow: new Date(nowMs).toISOString(),
      },
      startedAtMs: null,
    };
    rooms.set(id, internal);
    return internal;
  };

  const syncOpponent = (room: InternalDemoRoom, nowMs: number) => {
    room.state.serverNow = new Date(nowMs).toISOString();
    if (
      room.state.status === 'ready' &&
      room.startedAtMs !== null &&
      nowMs >= room.startedAtMs
    ) {
      room.state.status = 'playing';
    }
    if (room.state.status === 'playing' && room.startedAtMs !== null) {
      const elapsedSec = Math.max(0, (nowMs - room.startedAtMs) / 1000);
      const botProg = computeBotProgressAtElapsed(
        elapsedSec,
        room.state.questionCount,
        room.state.seed ?? room.state.id,
      );
      room.state.players[1].answered = botProg.answered;
      room.state.players[1].correct = botProg.correct;
      room.state.players[1].finished = botProg.finished;
    }
  };

  const cloneRoomState = (s: RoomState): RoomState => ({
    ...s,
    words: s.words.map((w) => ({ ...w })),
    players: [{ ...s.players[0] }, { ...s.players[1] }],
  });

  return {
    async joinQueue(input) {
      if (options.simulateClassMatchOpen) {
        return classMatchOpenError();
      }
      const lesson = lessons.find((l) => l.id === input.lessonId);
      if (!lesson) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            status: 404,
            message: 'Không tìm thấy bài học này để ghép trận.',
          },
        };
      }
      if (lesson.words.length < 2) {
        return {
          ok: false,
          error: {
            code: 'bad_request',
            status: 400,
            message: 'Bài cần ít nhất 2 từ vựng để tạo trận Đấu với bạn.',
          },
        };
      }
      const nowMs = getNowMs();
      activeQueue = {
        lessonId: input.lessonId,
        game: input.game,
        enqueuedAtMs: nowMs,
        matchedRoomId: null,
      };
      return {
        ok: true,
        data: {
          state: 'waiting',
          since: new Date(nowMs).toISOString(),
          waitedSec: 0,
          lessonId: input.lessonId,
          game: input.game,
        },
      };
    },

    async cancelQueue() {
      const matchedId = activeQueue?.matchedRoomId ?? undefined;
      activeQueue = null;
      return {
        ok: true,
        data: matchedId ? { ok: true, roomId: matchedId } : { ok: true },
      };
    },

    async getQueue() {
      if (!activeQueue) {
        return { ok: true, data: { state: 'none' } };
      }
      const nowMs = getNowMs();
      const waitedSec = Math.max(
        0,
        Math.floor((nowMs - activeQueue.enqueuedAtMs) / 1000),
      );
      if (activeQueue.matchedRoomId) {
        return {
          ok: true,
          data: {
            state: 'matched',
            roomId: activeQueue.matchedRoomId,
            waitedSec,
          },
        };
      }
      if (waitedSec >= matchDelaySec) {
        const lesson = lessons.find((l) => l.id === activeQueue?.lessonId);
        if (!lesson) {
          activeQueue = null;
          return { ok: true, data: { state: 'none' } };
        }
        const room = createMatchedRoom(lesson, activeQueue.game, nowMs);
        activeQueue.matchedRoomId = room.state.id;
        return {
          ok: true,
          data: {
            state: 'matched',
            roomId: room.state.id,
            waitedSec,
          },
        };
      }
      return {
        ok: true,
        data: {
          state: 'waiting',
          since: new Date(activeQueue.enqueuedAtMs).toISOString(),
          waitedSec,
          lessonId: activeQueue.lessonId,
          game: activeQueue.game,
        },
      };
    },

    async getRoom(roomId) {
      const room = rooms.get(roomId);
      if (!room) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            status: 404,
            message: 'Không tìm thấy phòng chơi này.',
          },
        };
      }
      syncOpponent(room, getNowMs());
      return { ok: true, data: cloneRoomState(room.state) };
    },

    async ready(roomId) {
      const room = rooms.get(roomId);
      if (!room) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            status: 404,
            message: 'Không tìm thấy phòng chơi này.',
          },
        };
      }
      if (options.simulateClassMatchOpen) {
        room.state.status = 'cancelled';
        return classMatchOpenError();
      }
      if (room.state.status !== 'waiting' && room.state.status !== 'ready') {
        return {
          ok: false,
          error: {
            code: 'wrong-status',
            status: 409,
            message: 'Phòng không ở trạng thái chờ sẵn sàng.',
          },
        };
      }
      const nowMs = getNowMs();
      const lesson = lessons.find((l) => l.id === room.state.lessonId);
      room.state.players[0].ready = true;
      room.state.status = 'ready';
      room.state.words = lesson ? lesson.words.map((w) => ({ ...w })) : [];
      const startsMs = nowMs + READY_COUNTDOWN_SEC * 1000;
      const endsMs = startsMs + DUEL_MAX_DURATION_SEC * 1000;
      room.startedAtMs = startsMs;
      room.state.startsAt = new Date(startsMs).toISOString();
      room.state.endsAt = new Date(endsMs).toISOString();
      room.state.serverNow = new Date(nowMs).toISOString();
      return { ok: true, data: cloneRoomState(room.state) };
    },

    async sendProgress(roomId, progress) {
      const room = rooms.get(roomId);
      if (!room) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            status: 404,
            message: 'Không tìm thấy phòng chơi này.',
          },
        };
      }
      const nowMs = getNowMs();
      if (room.state.status === 'ready') {
        room.state.status = 'playing';
        if (room.startedAtMs === null || room.startedAtMs > nowMs) {
          room.startedAtMs = nowMs;
        }
      }
      if (room.state.status !== 'playing') {
        return {
          ok: false,
          error: {
            code: 'wrong-status',
            status: 409,
            message: 'Trận đấu đã kết thúc.',
          },
        };
      }
      const answered = Math.max(
        room.state.players[0].answered,
        Math.min(room.state.questionCount, Math.floor(progress.answered)),
      );
      const correct = Math.max(
        room.state.players[0].correct,
        Math.min(answered, Math.floor(progress.correct)),
      );
      room.state.players[0].answered = answered;
      room.state.players[0].correct = correct;
      syncOpponent(room, nowMs);

      return {
        ok: true,
        data: {
          opponent: {
            answered: room.state.players[1].answered,
            correct: room.state.players[1].correct,
            finished: room.state.players[1].finished,
          },
        },
      };
    },

    async sendResult(roomId, payload) {
      const room = rooms.get(roomId);
      if (!room) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            status: 404,
            message: 'Không tìm thấy phòng chơi này.',
          },
        };
      }
      const nowMs = getNowMs();
      // Khi mình xong trước, chốt luôn điểm cuối cùng của bot theo kế hoạch đầy đủ
      const finalBot = computeBotProgressAtElapsed(
        DUEL_MAX_DURATION_SEC,
        room.state.questionCount,
        room.state.seed ?? room.state.id,
      );
      room.state.players[1].answered = finalBot.answered;
      room.state.players[1].correct = finalBot.correct;
      room.state.players[1].finished = true;

      const total = Math.max(
        1,
        Math.min(room.state.questionCount, Math.floor(payload.total)),
      );
      const correct = Math.max(0, Math.min(total, Math.floor(payload.correct)));
      const wrongWordIds = Array.from(new Set(payload.wrongWordIds)).slice(
        0,
        Math.max(0, total - correct),
      );

      room.state.players[0].answered = total;
      room.state.players[0].correct = correct;
      room.state.players[0].finished = true;
      room.state.status = 'finished';
      activeQueue = null;

      options.onResultSaved?.(room.state.lessonId, {
        correct,
        total,
        wrongWordIds,
        completed: payload.completed,
      });

      const outcome = computeDuelOutcome(
        correct,
        room.state.players[1].correct,
      );

      return {
        ok: true,
        data: {
          roomId: room.state.id,
          outcome,
          me: {
            nickname: room.state.players[0].nickname,
            correct,
            total,
            wrongWordIds,
          },
          opponent: {
            nickname: room.state.players[1].nickname,
            isBot: room.state.players[1].isBot,
            correct: room.state.players[1].correct,
            total: room.state.questionCount,
          },
          finishedAt: new Date(nowMs).toISOString(),
        },
      };
    },

    async leave(roomId) {
      const room = rooms.get(roomId);
      if (room && room.state.status !== 'finished') {
        room.state.status = 'cancelled';
      }
      activeQueue = null;
      return { ok: true, data: { ok: true } };
    },

    async listClassRooms(classId) {
      const matching = FIXTURE_CLASS_ROOMS.filter(
        (r) => !classId || r.classId === classId,
      ).map((r) => ({
        ...r,
        players: r.players.map((p) => ({ ...p })),
      }));
      return { ok: true, data: matching };
    },
  };
}

// =========================================================================
// BẢN API ROOM DATA SOURCE (THEO MỤC 4 docs/s2-phong-choi-thiet-ke.md)
// =========================================================================

const VALID_ROOM_STATUSES = new Set<RoomStatus>([
  'waiting',
  'ready',
  'playing',
  'finished',
  'cancelled',
  'expired',
]);

async function readRoomJsonSafe(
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

export function mapRoomHttpError(
  status: number,
  body: Record<string, unknown> | null,
): RoomApiError {
  const serverMsg =
    typeof body?.error === 'string' && body.error.trim()
      ? body.error.trim()
      : null;
  const serverCode =
    typeof body?.code === 'string' ? body.code.trim().toLowerCase() : '';

  if (status === 401) {
    return {
      code: 'unauthorized',
      status,
      message:
        serverMsg ?? 'Em hãy đăng nhập bằng mã lớp trước để Đấu với bạn nhé!',
    };
  }
  if (status === 403) {
    return {
      code: 'forbidden',
      status,
      message: serverMsg ?? 'Thầy/cô đang tắt Luyện ở nhà cho lớp này.',
    };
  }
  if (status === 404) {
    return {
      code: 'not_found',
      status,
      message: serverMsg ?? 'Không tìm thấy phòng chơi hoặc bài học này.',
    };
  }
  if (status === 409) {
    if (serverCode === 'class-match-open') {
      return {
        code: 'class-match-open',
        status,
        message: serverMsg ?? CLASS_MATCH_OPEN_MESSAGE,
      };
    }
    if (serverCode === 'in-room') {
      return {
        code: 'in-room',
        status,
        message: serverMsg ?? 'Em đang ở một phòng khác.',
      };
    }
    return {
      code: 'wrong-status',
      status,
      message: serverMsg ?? 'Phòng không còn ở trạng thái hợp lệ.',
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limited',
      status,
      message: serverMsg ?? 'Em thao tác hơi nhanh. Đợi một chút rồi thử lại nhé!',
    };
  }
  if (status === 400) {
    return {
      code: 'bad_request',
      status,
      message: serverMsg ?? 'Dữ liệu gửi lên chưa hợp lệ.',
    };
  }
  return {
    code: 'server_unavailable',
    status,
    message: serverMsg ?? 'Máy chủ chưa sẵn sàng hoặc đang bận, thử lại sau nhé!',
  };
}

function mapApiRoomWords(raw: unknown): LessonWordSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: LessonWordSnapshot[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const o = item as Record<string, unknown>;
    const en = typeof o.en === 'string' ? o.en.trim() : '';
    const vi = typeof o.vi === 'string' ? o.vi.trim() : '';
    if (!en || !vi) return;
    out.push({
      id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `w-${idx + 1}`,
      en,
      vi,
      ...(typeof o.ipa === 'string' && o.ipa.trim() ? { ipa: o.ipa.trim() } : {}),
      ...(typeof o.exampleEn === 'string' && o.exampleEn.trim()
        ? { exampleEn: o.exampleEn.trim() }
        : {}),
    });
  });
  return out;
}

function mapApiRoomPlayer(raw: unknown, fallbackSeat: 1 | 2): RoomPlayer {
  const o =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const isBot = Boolean(o.isBot);
  const seat: 1 | 2 = o.seat === 2 ? 2 : o.seat === 1 ? 1 : fallbackSeat;
  return {
    seat,
    studentId:
      isBot
        ? null
        : typeof o.studentId === 'string' && o.studentId.trim()
          ? o.studentId.trim()
          : null,
    nickname:
      typeof o.nickname === 'string' && o.nickname.trim()
        ? o.nickname.trim()
        : isBot
          ? BOT_NICKNAME
          : `Người chơi ${seat}`,
    isBot,
    isMe: Boolean(o.isMe),
    ready: Boolean(o.ready ?? o.readyAt),
    answered:
      typeof o.answered === 'number' && Number.isFinite(o.answered)
        ? Math.max(0, Math.floor(o.answered))
        : 0,
    correct:
      typeof o.correct === 'number' && Number.isFinite(o.correct)
        ? Math.max(0, Math.floor(o.correct))
        : 0,
    finished: Boolean(o.finished ?? o.finishedAt),
    away: Boolean(o.away),
  };
}

function parseRoomOutcome(raw: unknown): RoomOutcome | null {
  if (raw === 'win' || raw === 'lose' || raw === 'draw') return raw;
  return null;
}

function parseWinnerSeat(raw: unknown): 1 | 2 | null {
  if (raw === 1 || raw === 2) return raw;
  return null;
}

function parseCancelReason(raw: unknown): RoomCancelReason | null {
  if (
    raw === 'not-ready' ||
    raw === 'left' ||
    raw === 'class-match-open'
  ) {
    return raw;
  }
  return null;
}

function mapApiRoomState(raw: unknown): RoomState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const root = raw as Record<string, unknown>;
  const o =
    root.room && typeof root.room === 'object' && !Array.isArray(root.room)
      ? (root.room as Record<string, unknown>)
      : root;

  const id = typeof o.id === 'string' ? o.id.trim() : '';
  if (!id) return null;

  const game = normalizeDuelGameId(o.game) ?? 'tug_of_war';
  const rawStatus = typeof o.status === 'string' ? o.status : 'waiting';
  const status: RoomStatus = VALID_ROOM_STATUSES.has(rawStatus as RoomStatus)
    ? (rawStatus as RoomStatus)
    : 'waiting';
  const words = mapApiRoomWords(o.words);
  const rawPlayers = Array.isArray(o.players)
    ? o.players
    : Array.isArray(o.seats)
      ? o.seats
      : [];
  const p1 = mapApiRoomPlayer(rawPlayers[0], 1);
  const p2 = mapApiRoomPlayer(rawPlayers[1], 2);
  // Đảm bảo ghế của chính mình (isMe) nằm ở vị trí 0 cho UI
  const orderedPlayers: [RoomPlayer, RoomPlayer] =
    p2.isMe && !p1.isMe ? [p2, p1] : [p1, p2];

  const questionCount =
    typeof o.questionCount === 'number' && Number.isFinite(o.questionCount)
      ? Math.max(0, Math.floor(o.questionCount))
      : words.length > 0
        ? computeDuelQuestionCount(words.length)
        : DUEL_MAX_QUESTIONS;

  return {
    id,
    classId: typeof o.classId === 'string' ? o.classId : '',
    lessonId: typeof o.lessonId === 'string' ? o.lessonId : '',
    lessonTitle:
      typeof o.lessonTitle === 'string' && o.lessonTitle.trim()
        ? o.lessonTitle.trim()
        : 'Bài học 1-1',
    topicName:
      typeof o.topicName === 'string' && o.topicName.trim()
        ? o.topicName.trim()
        : 'Chưa phân loại',
    game,
    status,
    hasBot: Boolean(o.hasBot ?? orderedPlayers.some((p) => p.isBot)),
    questionCount,
    seed: typeof o.seed === 'string' && o.seed.trim() ? o.seed.trim() : null,
    words,
    players: orderedPlayers,
    startsAt: typeof o.startsAt === 'string' ? o.startsAt : null,
    endsAt: typeof o.endsAt === 'string' ? o.endsAt : null,
    serverNow:
      typeof o.serverNow === 'string' ? o.serverNow : new Date(0).toISOString(),
    outcome: parseRoomOutcome(o.outcome),
    winnerSeat: parseWinnerSeat(o.winnerSeat),
    endReason: typeof o.endReason === 'string' ? o.endReason : null,
    cancelReason: parseCancelReason(o.cancelReason),
  };
}

function mapApiClassRoomSummary(raw: unknown): ClassRoomSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  if (!id) return null;
  const game = normalizeDuelGameId(o.game) ?? 'tug_of_war';
  const rawStatus = typeof o.status === 'string' ? o.status : 'waiting';
  const status: RoomStatus = VALID_ROOM_STATUSES.has(rawStatus as RoomStatus)
    ? (rawStatus as RoomStatus)
    : 'waiting';
  const rawPlayers = Array.isArray(o.players)
    ? o.players
    : Array.isArray(o.seats)
      ? o.seats
      : [];
  const players = rawPlayers.map((p, idx) => {
    const mp = mapApiRoomPlayer(p, idx === 0 ? 1 : 2);
    return {
      seat: mp.seat,
      nickname: mp.nickname,
      isBot: mp.isBot,
      correct: mp.correct,
      answered: mp.answered,
    };
  });

  return {
    id,
    classId: typeof o.classId === 'string' ? o.classId : '',
    lessonId: typeof o.lessonId === 'string' ? o.lessonId : '',
    lessonTitle:
      typeof o.lessonTitle === 'string' && o.lessonTitle.trim()
        ? o.lessonTitle.trim()
        : 'Bài học 1-1',
    topicName:
      typeof o.topicName === 'string' && o.topicName.trim()
        ? o.topicName.trim()
        : 'Chưa phân loại',
    game,
    status,
    hasBot: Boolean(o.hasBot ?? players.some((p) => p.isBot)),
    questionCount:
      typeof o.questionCount === 'number' && Number.isFinite(o.questionCount)
        ? Math.max(0, Math.floor(o.questionCount))
        : DUEL_MAX_QUESTIONS,
    winnerSeat: parseWinnerSeat(o.winnerSeat),
    cancelReason: parseCancelReason(o.cancelReason),
    createdAt:
      typeof o.createdAt === 'string' ? o.createdAt : new Date(0).toISOString(),
    finishedAt: typeof o.finishedAt === 'string' ? o.finishedAt : null,
    players,
  };
}

export function createApiRoomDataSource(options?: {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): RoomDataSource {
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const base = (options?.baseUrl ?? '').replace(/\/+$/, '');

  const networkError = (msg: string): RoomDataResult<never> => ({
    ok: false,
    error: { code: 'network_error', message: msg },
  });

  return {
    async joinQueue(input) {
      const normalizedGame = normalizeDuelGameId(input.game);
      if (!normalizedGame) {
        return {
          ok: false,
          error: {
            code: 'bad_request',
            status: 400,
            message: 'Trò chơi 1-1 chưa được hỗ trợ.',
          },
        };
      }
      try {
        const res = await fetchFn(`${base}/api/student/queue`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lessonId: input.lessonId,
            game: normalizedGame,
          }),
        });
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        if (body?.state === 'matched' && typeof body.roomId === 'string') {
          return {
            ok: true,
            data: {
              state: 'matched',
              roomId: body.roomId,
              waitedSec:
                typeof body.waitedSec === 'number' ? body.waitedSec : 0,
            },
          };
        }
        return {
          ok: true,
          data: {
            state: 'waiting',
            since:
              typeof body?.since === 'string'
                ? body.since
                : new Date(0).toISOString(),
            waitedSec:
              typeof body?.waitedSec === 'number' ? body.waitedSec : 0,
            lessonId: input.lessonId,
            game: normalizedGame,
          },
        };
      } catch {
        return networkError(
          'Không kết nối được máy chủ để vào hàng chờ. Em thử lại nhé!',
        );
      }
    },

    async cancelQueue() {
      try {
        const res = await fetchFn(`${base}/api/student/queue`, {
          method: 'DELETE',
          credentials: 'same-origin',
        });
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        return {
          ok: true,
          data:
            typeof body?.roomId === 'string'
              ? { ok: true, roomId: body.roomId }
              : { ok: true },
        };
      } catch {
        return networkError('Không kết nối được máy chủ để hủy hàng chờ.');
      }
    },

    async getQueue() {
      try {
        const res = await fetchFn(`${base}/api/student/queue`, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const waitedSec =
          typeof body?.waitedSec === 'number' && Number.isFinite(body.waitedSec)
            ? Math.max(0, Math.floor(body.waitedSec))
            : 0;
        if (body?.state === 'matched' && typeof body.roomId === 'string') {
          return {
            ok: true,
            data: { state: 'matched', roomId: body.roomId, waitedSec },
          };
        }
        if (body?.state === 'waiting') {
          return {
            ok: true,
            data: {
              state: 'waiting',
              since:
                typeof body.since === 'string'
                  ? body.since
                  : new Date(0).toISOString(),
              waitedSec,
              lessonId:
                typeof body.lessonId === 'string' ? body.lessonId : '',
              game: normalizeDuelGameId(body.game) ?? 'tug_of_war',
            },
          };
        }
        return { ok: true, data: { state: 'none' } };
      } catch {
        return networkError('Mất kết nối khi đang chờ ghép cặp.');
      }
    },

    async getRoom(roomId) {
      try {
        const res = await fetchFn(
          `${base}/api/student/rooms/${encodeURIComponent(roomId)}`,
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const mapped = mapApiRoomState(body);
        if (!mapped) {
          return {
            ok: false,
            error: {
              code: 'server_unavailable',
              status: res.status,
              message: 'Phản hồi thông tin phòng không đúng định dạng.',
            },
          };
        }
        return { ok: true, data: mapped };
      } catch {
        return networkError('Không kết nối được máy chủ để tải phòng chơi.');
      }
    },

    async ready(roomId) {
      try {
        const res = await fetchFn(
          `${base}/api/student/rooms/${encodeURIComponent(roomId)}/ready`,
          {
            method: 'POST',
            credentials: 'same-origin',
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const mapped = mapApiRoomState(body);
        if (!mapped) {
          return {
            ok: false,
            error: {
              code: 'server_unavailable',
              status: res.status,
              message: 'Phản hồi sẵn sàng từ máy chủ không đúng định dạng.',
            },
          };
        }
        return { ok: true, data: mapped };
      } catch {
        return networkError('Không kết nối được máy chủ khi bấm Sẵn sàng.');
      }
    },

    async sendProgress(roomId, progress) {
      try {
        const res = await fetchFn(
          `${base}/api/student/rooms/${encodeURIComponent(roomId)}/progress`,
          {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              answered: progress.answered,
              correct: progress.correct,
            }),
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const opp =
          body?.opponent &&
          typeof body.opponent === 'object' &&
          !Array.isArray(body.opponent)
            ? (body.opponent as Record<string, unknown>)
            : {};
        return {
          ok: true,
          data: {
            opponent: {
              answered:
                typeof opp.answered === 'number' && Number.isFinite(opp.answered)
                  ? Math.max(0, Math.floor(opp.answered))
                  : 0,
              correct:
                typeof opp.correct === 'number' && Number.isFinite(opp.correct)
                  ? Math.max(0, Math.floor(opp.correct))
                  : 0,
              finished: Boolean(opp.finished),
            },
          },
        };
      } catch {
        return networkError('Không đồng bộ được tiến độ trận đấu.');
      }
    },

    async sendResult(roomId, payload) {
      try {
        const res = await fetchFn(
          `${base}/api/student/rooms/${encodeURIComponent(roomId)}/result`,
          {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              correct: payload.correct,
              total: payload.total,
              wrongWordIds: payload.wrongWordIds,
              completed: payload.completed,
            }),
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const meObj =
          body?.me && typeof body.me === 'object' && !Array.isArray(body.me)
            ? (body.me as Record<string, unknown>)
            : {};
        const oppObj =
          body?.opponent &&
          typeof body.opponent === 'object' &&
          !Array.isArray(body.opponent)
            ? (body.opponent as Record<string, unknown>)
            : {};
        const meCorrect =
          typeof meObj.correct === 'number' ? meObj.correct : payload.correct;
        const oppCorrect =
          typeof oppObj.correct === 'number' ? oppObj.correct : 0;
        const parsedOutcome = parseRoomOutcome(body?.outcome);
        const isPending =
          body?.pending === true ||
          body?.outcome === null ||
          (parsedOutcome === null && body?.pending !== false);
        // Tuyệt đối không tự đoán thắng/thua khi đối thủ chưa nộp xong (pending: true / outcome: null)
        const outcome: RoomOutcome | null = isPending ? null : parsedOutcome;

        return {
          ok: true,
          data: {
            roomId: typeof body?.roomId === 'string' ? body.roomId : roomId,
            outcome,
            pending: isPending,
            winnerSeat: parseWinnerSeat(body?.winnerSeat),
            endReason:
              typeof body?.endReason === 'string' ? body.endReason : null,
            me: {
              nickname:
                typeof meObj.nickname === 'string' && meObj.nickname.trim()
                  ? meObj.nickname.trim()
                  : 'Em',
              correct: meCorrect,
              total:
                typeof meObj.total === 'number' ? meObj.total : payload.total,
              wrongWordIds: Array.isArray(meObj.wrongWordIds)
                ? meObj.wrongWordIds.filter(
                    (w): w is string => typeof w === 'string',
                  )
                : payload.wrongWordIds,
            },
            opponent: {
              nickname:
                typeof oppObj.nickname === 'string' && oppObj.nickname.trim()
                  ? oppObj.nickname.trim()
                  : Boolean(oppObj.isBot)
                    ? BOT_NICKNAME
                    : 'Bạn cùng lớp',
              isBot: Boolean(oppObj.isBot),
              correct: oppCorrect,
              total:
                typeof oppObj.total === 'number' ? oppObj.total : payload.total,
            },
            finishedAt:
              typeof body?.finishedAt === 'string' ? body.finishedAt : null,
          },
        };
      } catch {
        return networkError(
          'Không kết nối được máy chủ để nộp kết quả trận đấu. Em hãy thử lại!',
        );
      }
    },

    async leave(roomId) {
      try {
        const res = await fetchFn(
          `${base}/api/student/rooms/${encodeURIComponent(roomId)}/leave`,
          {
            method: 'POST',
            credentials: 'same-origin',
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        return { ok: true, data: { ok: true } };
      } catch {
        return networkError('Không kết nối được máy chủ khi rời phòng.');
      }
    },

    async listClassRooms(classId) {
      try {
        const res = await fetchFn(
          `${base}/api/classes/${encodeURIComponent(classId)}/rooms`,
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
          },
        );
        const body = await readRoomJsonSafe(res);
        if (!res.ok) {
          return { ok: false, error: mapRoomHttpError(res.status, body) };
        }
        const rawList = Array.isArray(body?.rooms) ? body.rooms : [];
        const rooms = rawList
          .map(mapApiClassRoomSummary)
          .filter((r): r is ClassRoomSummary => r !== null);
        return { ok: true, data: rooms };
      } catch {
        return networkError(
          'Không kết nối được máy chủ để tải danh sách phòng của lớp.',
        );
      }
    },
  };
}

export function createRoomDataSource(
  mode: HomePracticeSourceMode,
  options?: DemoRoomDataSourceOptions & {
    fetchImpl?: typeof fetch;
    baseUrl?: string;
  },
): RoomDataSource {
  if (mode === 'api') {
    return createApiRoomDataSource({
      fetchImpl: options?.fetchImpl,
      baseUrl: options?.baseUrl,
    });
  }
  return createDemoRoomDataSource(options);
}
