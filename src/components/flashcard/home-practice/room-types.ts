import type { LessonWordSnapshot } from './types';

/**
 * Hợp đồng kiểu dữ liệu phía giao diện cho S2: Phòng chơi 1-1 "Đấu với bạn".
 * Khớp thiết kế đã duyệt tại docs/s2-phong-choi-thiet-ke.md để nối API server ở S2-C/S2-D.
 */

export const DUEL_MAX_QUESTIONS = 10;
export const DUEL_MAX_DURATION_SEC = 150; // 2,5 phút
export const QUEUE_WAIT_BOT_SEC = 20;
export const READY_COUNTDOWN_SEC = 3;
export const BOT_NICKNAME = 'Bạn Máy' as const;
export const CLASS_MATCH_OPEN_MESSAGE =
  'Lớp đang có trận cả lớp. Em vào trận với cả lớp nhé!' as const;

/** Hai game 1-1 làm trước theo thiết kế S2 (mục 2) */
export type DuelGameId = 'tug_of_war' | 'kayak_rush';

export const DUEL_GAME_OPTIONS: readonly {
  id: DuelGameId;
  label: string;
  shortDesc: string;
}[] = [
  {
    id: 'tug_of_war',
    label: 'Kéo co',
    shortDesc: 'Trả lời đúng để kéo dây về phía mình',
  },
  {
    id: 'kayak_rush',
    label: 'Đua thuyền',
    shortDesc: 'Trả lời nhanh và đúng để chèo về đích trước',
  },
] as const;

export function getDuelGameLabel(game: DuelGameId): string {
  return DUEL_GAME_OPTIONS.find((g) => g.id === game)?.label ?? game;
}

const DUEL_GAME_ALIASES: Readonly<Record<string, DuelGameId>> = {
  tug: 'tug_of_war',
  tug_of_war: 'tug_of_war',
  kayak: 'kayak_rush',
  kayak_rush: 'kayak_rush',
};

/**
 * Chuẩn hóa tên game 1-1 về mã dài của engine (`tug_of_war` | `kayak_rush`),
 * khớp với `LESSON_GAME_ALIASES` trong src/server/lessons.ts.
 */
export function normalizeDuelGameId(raw: unknown): DuelGameId | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  return Object.hasOwn(DUEL_GAME_ALIASES, key) ? DUEL_GAME_ALIASES[key] : null;
}

/** Vòng đời phòng 1-1 (mục 3) */
export type RoomStatus =
  | 'waiting'
  | 'ready'
  | 'playing'
  | 'finished'
  | 'cancelled'
  | 'expired';

/** Lý do hủy phòng do server trả về */
export type RoomCancelReason = 'not-ready' | 'left' | 'class-match-open';

export function getRoomCancelReasonMessage(
  reason: RoomCancelReason | string | null | undefined,
): string {
  switch (reason) {
    case 'not-ready':
      return 'Phòng đã hủy vì chưa đủ hai người bấm Sẵn sàng kịp giờ.';
    case 'left':
      return 'Phòng đã hủy vì có người rời khỏi phòng.';
    case 'class-match-open':
      return CLASS_MATCH_OPEN_MESSAGE;
    default:
      return 'Phòng chơi đã bị hủy.';
  }
}

/** Mã lỗi phía phòng/hàng chờ (mục 4) */
export type RoomErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'bad_request'
  | 'in-room'
  | 'class-match-open'
  | 'wrong-status'
  | 'rate_limited'
  | 'server_unavailable'
  | 'network_error';

export interface RoomApiError {
  code: RoomErrorCode;
  status?: number;
  message: string;
}

export type RoomDataResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: RoomApiError };

/** Trạng thái hàng chờ ghép cặp (POST/GET /api/student/queue) */
export type QueueState =
  | { state: 'none' }
  | {
      state: 'waiting';
      since: string;
      waitedSec: number;
      lessonId: string;
      game: DuelGameId;
    }
  | {
      state: 'matched';
      roomId: string;
      waitedSec: number;
    };

/** Một ghế người chơi trong phòng 1-1 (mục 2: seat 1 | 2) */
export interface RoomPlayer {
  seat: 1 | 2;
  /** null khi là bot */
  studentId: string | null;
  /** Tên gọi hiển thị (bot luôn là "Bạn Máy") */
  nickname: string;
  isBot: boolean;
  /** true với chính học sinh đang xem màn hình */
  isMe: boolean;
  ready: boolean;
  answered: number;
  correct: number;
  finished: boolean;
  /** true nếu đối thủ đang mất kết nối tạm thời */
  away?: boolean;
}

/** Trạng thái một phòng 1-1 (GET /api/student/rooms/[rid]) */
export interface RoomState {
  id: string;
  classId: string;
  lessonId: string;
  lessonTitle: string;
  topicName: string;
  game: DuelGameId;
  status: RoomStatus;
  hasBot: boolean;
  /** Cố định 10 câu (hoặc ít hơn nếu bài có dưới 10 từ) */
  questionCount: number;
  /** null cho tới khi cả hai đã sẵn sàng (server mới phát seed + words) */
  seed: string | null;
  /** Ảnh chụp từ của bài (rỗng/null cho tới khi cả hai đã sẵn sàng) */
  words: LessonWordSnapshot[];
  players: [RoomPlayer, RoomPlayer];
  startsAt: string | null;
  endsAt: string | null;
  serverNow: string;
  /** Kết quả theo góc nhìn của học sinh đang xem (chỉ có khi status = 'finished') */
  outcome?: RoomOutcome | null;
  /** Ghế thắng (1 | 2), null nếu hòa hoặc chưa xong */
  winnerSeat?: 1 | 2 | null;
  /** Lý do kết thúc trận (nếu server gửi) */
  endReason?: string | null;
  /** Lý do hủy phòng ('not-ready' | 'left' | 'class-match-open') */
  cancelReason?: RoomCancelReason | null;
}

export type RoomOutcome = 'win' | 'lose' | 'draw';

/** Kết quả sau khi nộp điểm phòng (POST /api/student/rooms/[rid]/result) */
export interface RoomResult {
  roomId: string;
  /** null khi đối thủ chưa nộp xong (pending = true) — tuyệt đối không tự đoán */
  outcome: RoomOutcome | null;
  /** true nếu đối thủ (hoặc Bạn Máy) chưa hoàn thành */
  pending?: boolean;
  winnerSeat?: 1 | 2 | null;
  endReason?: string | null;
  me: {
    nickname: string;
    correct: number;
    total: number;
    wrongWordIds: string[];
  };
  opponent: {
    nickname: string;
    isBot: boolean;
    correct: number;
    total: number;
  };
  finishedAt: string | null;
}

/** Tóm tắt phòng dành cho màn "Phòng của lớp" của gia sư (GET /api/classes/[id]/rooms) */
export interface ClassRoomSummary {
  id: string;
  classId: string;
  lessonId: string;
  lessonTitle: string;
  topicName: string;
  game: DuelGameId;
  status: RoomStatus;
  hasBot: boolean;
  questionCount: number;
  winnerSeat?: 1 | 2 | null;
  cancelReason?: RoomCancelReason | null;
  createdAt: string;
  finishedAt: string | null;
  players: Array<{
    seat: 1 | 2;
    nickname: string;
    isBot: boolean;
    correct: number;
    answered: number;
  }>;
}
