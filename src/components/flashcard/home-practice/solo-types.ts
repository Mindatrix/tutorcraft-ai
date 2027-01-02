// Chơi một mình từ Bài, PR S2 (docs/choi-mot-minh-ke-hoach.md, Q1–Q15 đã duyệt 19/12/2026).
// The "Chơi một mình" button on "Bài của tôi" and the page it opens. Pure helpers here (tested in
// tests/solo-button.test.ts); the server side is src/server/soloLesson.ts (PR S1, #140).
//   - Q1: only the three one-player games: Võ Đài (word_arena), Quán Bánh Mì (banh_mi_shop),
//     Cắm Cờ Đồng Làng (field_claim). The 5 older games keep their place-holder button.
//   - The button shows only with the real API (a demo lesson has no server battle), the game's
//     flag on, and at least 4 usable words (Q4, the same count as the server).
//   - Errors are told in plain words; no status code or technical code reaches the student.
import { GameMode } from '../../../engine';
import { isGameOn } from '../../../config/gameFlags';
import { soloGameName } from './attempt-sources';

/** Q1: the games with a "Chơi một mình" button (same list as the server's SOLO_GAMES). */
export const SOLO_GAME_IDS = [GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM] as const;
export type SoloGameId = (typeof SOLO_GAME_IDS)[number];

/** Q4: fewer usable words than this and there is no button (the server says the same). */
export const SOLO_MIN_WORDS = 4;

/** The three games' names as the student sees them. */
export const SOLO_GAME_LABELS: Readonly<Record<SoloGameId, string>> = {
  [GameMode.WORD_ARENA]: 'Võ Đài Từ Vựng',
  [GameMode.BANH_MI_SHOP]: 'Quán Bánh Mì Từ Vựng',
  [GameMode.FIELD_CLAIM]: 'Cắm Cờ Đồng Làng',
};

/** Q2: the button's words. */
export const SOLO_BUTTON_LABEL = 'Chơi một mình';

const SOLO_ALIASES: Readonly<Record<string, SoloGameId>> = {
  arena: GameMode.WORD_ARENA,
  word_arena: GameMode.WORD_ARENA,
  banhmi: GameMode.BANH_MI_SHOP,
  banh_mi_shop: GameMode.BANH_MI_SHOP,
  chiemo: GameMode.FIELD_CLAIM,
  field_claim: GameMode.FIELD_CLAIM,
};

/** The one-player game a lesson names (short or long id), else null. Does not look at flags. */
export function normalizeSoloGameId(raw: unknown): SoloGameId | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  return Object.hasOwn(SOLO_ALIASES, key) ? SOLO_ALIASES[key] : null;
}

/**
 * Cờ vua (PR 5b, Đạt 20/12 cách B): played alone too, kept apart from SOLO_GAME_IDS (its own
 * lines), like the server's SOLO_CHESS. Short and long ids, as the other games.
 */
export const SOLO_CHESS_ID = GameMode.CHESS;
export const SOLO_CHESS_LABEL = 'Cờ vua';
const SOLO_CHESS_ALIASES: readonly string[] = ['covua', 'chess'];

/** Cờ vua when the lesson names it (short or long id), else null. Does not look at flags. */
export function normalizeSoloChessId(raw: unknown): typeof SOLO_CHESS_ID | null {
  return typeof raw === 'string' && SOLO_CHESS_ALIASES.includes(raw.trim().toLowerCase()) ? SOLO_CHESS_ID : null;
}

/** Words the server can make a question of: id, English and Vietnamese all non-empty. */
export function soloUsableWords(words: readonly { id?: unknown; en?: unknown; vi?: unknown }[]): number {
  const filled = (v: unknown) => typeof v === 'string' && v.trim() !== '';
  return words.filter((w) => filled(w.id) && filled(w.en) && filled(w.vi)).length;
}

/**
 * Show "Chơi một mình" for this lesson? Real API only, one of the three games, its flag on, and
 * at least 4 usable words. `gameOn` is the flag check (tests pass their own).
 */
export function canPlaySolo(
  lesson: { gameId: unknown; words: readonly { id?: unknown; en?: unknown; vi?: unknown }[] },
  sourceMode: 'demo' | 'api',
  gameOn: (game: GameMode) => boolean = isGameOn,
): boolean {
  if (sourceMode !== 'api') return false;
  // Cờ vua: the same rule (its flag on, at least 4 usable words).
  if (normalizeSoloChessId(lesson.gameId)) return gameOn(SOLO_CHESS_ID) && soloUsableWords(lesson.words) >= SOLO_MIN_WORDS;
  const game = normalizeSoloGameId(lesson.gameId);
  return game !== null && gameOn(game) && soloUsableWords(lesson.words) >= SOLO_MIN_WORDS;
}

/** The page that opens the lesson's hidden battle and plays it. */
export function soloPlayHref(lessonId: string): string | null {
  const id = lessonId.trim();
  return id ? `/student/lessons/${encodeURIComponent(id)}/play` : null;
}

/** "Bài của tôi" with the real API: where the student goes back to. */
export const SOLO_BACK_HREF = '/flashcard-demo/bai-cua-toi?source=api';
/** The way back on every screen of a match played alone (01/01/2027). */
export const SOLO_LEAVE_LABEL = 'Về Bài của em';
export const SOLO_LOGIN_HREF = '/student/login';

export type SoloErrorKind = 'signed-out' | 'home-off' | 'not-found' | 'not-playable' | 'too-many' | 'busy' | 'network';

export interface SoloError {
  kind: SoloErrorKind;
  /** What the student reads: plain words, no code. */
  message: string;
  /** 401 only: the student should sign in again. */
  signIn: boolean;
}

/** A failed answer of POST /api/student/lessons/[lid]/solo, in plain words (never the codes). */
export function mapSoloError(status: number, body: unknown): SoloError {
  const retry = body && typeof body === 'object' ? (body as Record<string, unknown>).retryAfterSec : undefined;
  if (status === 401) return { kind: 'signed-out', message: 'Em cần đăng nhập bằng mã lớp và PIN để chơi một mình nhé.', signIn: true };
  if (status === 403) return { kind: 'home-off', message: 'Thầy/cô đang tắt Luyện ở nhà cho lớp này. Em hỏi thầy/cô nhé!', signIn: false };
  if (status === 404) return { kind: 'not-found', message: 'Không tìm thấy bài này trong lớp của em.', signIn: false };
  if (status === 409) return { kind: 'not-playable', message: 'Bài này chưa chơi một mình được (bài đã cất đi, game chưa mở hoặc bài chưa đủ 4 từ).', signIn: false };
  if (status === 429) {
    const mins = typeof retry === 'number' && Number.isFinite(retry) && retry > 0 ? Math.ceil(retry / 60) : null;
    return { kind: 'too-many', message: mins ? `Em đã luyện bài này nhiều lần rồi. Nghỉ khoảng ${mins} phút rồi chơi tiếp nhé!` : 'Em đã luyện bài này nhiều lần rồi. Nghỉ một chút rồi chơi tiếp nhé!', signIn: false };
  }
  return { kind: 'busy', message: 'Chưa mở được trận. Em thử lại sau một chút nhé!', signIn: false };
}

export const SOLO_NETWORK_ERROR: SoloError = { kind: 'network', message: 'Không kết nối được máy chủ. Em kiểm tra mạng rồi thử lại nhé!', signIn: false };

export type SoloPlayGameId = SoloGameId | typeof SOLO_CHESS_ID;

export const SOLO_FALLBACK_TITLE = 'Trận của bài';

/** Tiêu đề màn Chơi một mình: lấy tên game từ bảng chung (attempt-sources), không thấy thì giữ "Trận của bài". */
export function soloPlayTitle(game: string | null | undefined): string {
  if (!game) return SOLO_FALLBACK_TITLE;
  const trimmed = game.trim();
  if (!trimmed) return SOLO_FALLBACK_TITLE;
  const resolved = normalizeSoloGameId(trimmed) ?? normalizeSoloChessId(trimmed) ?? trimmed;
  const name = soloGameName(resolved);
  return name !== resolved ? name : SOLO_FALLBACK_TITLE;
}

export type SoloStartResult = { ok: true; battleId: string; game: SoloPlayGameId | null } | { ok: false; error: SoloError };

/** Asks the server for the lesson's hidden battle (the student's cookie goes along). */
export async function startSoloLesson(lessonId: string, fetchFn: typeof fetch = fetch): Promise<SoloStartResult> {
  try {
    const res = await fetchFn(`/api/student/lessons/${encodeURIComponent(lessonId)}/solo`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      cache: 'no-store',
    });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: mapSoloError(res.status, body) };
    const id = body && typeof body === 'object' ? (body as Record<string, unknown>).battleId : null;
    if (typeof id !== 'string' || !id) return { ok: false, error: mapSoloError(500, null) };
    const rawGame = (body as Record<string, unknown>).game;
    const game = normalizeSoloGameId(rawGame) ?? normalizeSoloChessId(rawGame);
    return { ok: true, battleId: id, game };
  } catch {
    return { ok: false, error: SOLO_NETWORK_ERROR };
  }
}
