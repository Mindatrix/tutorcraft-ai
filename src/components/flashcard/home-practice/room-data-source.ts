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
  QUEUE_WAIT_BOT_SEC,
  READY_COUNTDOWN_SEC,
  type ClassRoomSummary,
  type DuelGameId,
  type QueueState,
  type RoomDataResult,
  type RoomOutcome,
  type RoomPlayer,
  type RoomResult,
  type RoomState,
} from './room-types';
import type { LessonSnapshot } from './types';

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
        room.state.seed,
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
        room.state.seed,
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
