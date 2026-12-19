// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 3: the real session's own logic, pure (no React, no
// clock read here, tested). The server keeps the field and the match clock; the device only shows
// them, picks the cell it aims at and sends it with the answer.

import { FIELD_CELLS, fieldClaimAutoTarget, fieldClaimCount, fieldClaimInDecider, fieldClaimTargets, type FieldClaimState } from '../../../engine/fieldclaim';
import type { PublicQuestion } from '../../../engine';
import { formatClock } from '../../../engine/gameKit';

/** The server's clock as the device last heard it: `elapsedMs` at the device's own time `heardAt`. */
export interface HeardClock {
  elapsedMs: number;
  running: boolean;
  heardAt: number;
}

/** The match's time now (ms since its start), from the server's last word: never the device's own count. */
export function matchNow(clock: HeardClock | null, deviceNow: number): number {
  if (!clock) return 0;
  return clock.running ? clock.elapsedMs + Math.max(0, deviceNow - clock.heardAt) : clock.elapsedMs;
}

export interface PlayHud {
  clock: string;
  leftMs: number;
  me: number;
  bot: number;
  decider: boolean;
  /** The time is up on the device: ask the server for its end. */
  over: boolean;
}

/** The HUD from the server's field and its clock. */
export function playHud(f: FieldClaimState, now: number): PlayHud {
  const at = f.ending ? f.ending.at : now;
  const leftMs = Math.max(0, f.endsAt - at);
  return {
    clock: formatClock(leftMs),
    leftMs,
    me: fieldClaimCount(f, 0).cells,
    bot: fieldClaimCount(f, 1).cells,
    decider: fieldClaimInDecider(f, at),
    over: !!f.ending || now >= f.endsAt,
  };
}

/**
 * The cell sent with the answer: the student's tap when it is still allowed, else the game's own
 * pick (the server checks it again and picks itself when it is not allowed).
 */
export function aimFor(f: FieldClaimState, tapped: number | null): number | null {
  const allowed = fieldClaimTargets(f, 0);
  if (tapped !== null && allowed.includes(tapped)) return tapped;
  return fieldClaimAutoTarget(f, 0);
}

/** The answer's payload with the aimed cell (left out when there is none). */
export function withCell<T extends object>(payload: T, cell: number | null): T & { cell?: number } {
  return cell !== null && Number.isInteger(cell) && cell >= 0 && cell < FIELD_CELLS ? { ...payload, cell } : payload;
}

/** Multiple choice of 2–4 options shows the four trays; any other kind of question the kit's own screen. */
export function isFieldTray(q: Pick<PublicQuestion, 'type' | 'options'> | null | undefined): boolean {
  const n = q?.options?.length ?? 0;
  return !!q && q.type === 'mcq' && n >= 2 && n <= 4;
}

/** Words of the real session (TutorCraft's own). */
export const FIELD_PLAY_WORDS = {
  lobbySubtitle: (minutes: number) => `Ván ${minutes} phút với Bạn Máy. Trả lời đúng để cắm cờ, chiếm ruộng cho đội em!`,
  opening: 'Ra đồng nào!',
  leaveBody: 'Đồng hồ trận vẫn chạy khi em rời đi. Em vào lại thì chơi tiếp với thời gian còn lại.',
  details: 'Xem chi tiết',
  continueCta: 'Câu tiếp',
  syncing: 'Đang hỏi máy chủ kết quả…',
} as const;
