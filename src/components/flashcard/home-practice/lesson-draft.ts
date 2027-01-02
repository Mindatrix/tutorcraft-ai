import {
  resolveTopicById,
  validateDeckTopicAndTags,
  type Topic,
} from '../topics';
import { GAME_FLAGS } from '../../../config/gameFlags';
import { GAME_MODES, isGameMode } from '../../../engine/gameModes';
import { GameMode } from '../../../engine/types';
import type {
  LessonSnapshot,
  LessonSnapshotSettings,
  LessonWordSnapshot,
} from './types';

export const MIN_LESSON_TITLE_LENGTH = 1;
export const MAX_LESSON_TITLE_LENGTH = 80;
export const MIN_LESSON_WORDS = 1;
export const MAX_LESSON_WORDS = 200;

/**
 * Danh sách mã game/chế độ đã có trong hợp đồng types.ts & fixtures.ts
 * (không tự nghĩ thêm mã ngoài danh sách này).
 */
export const LESSON_GAME_OPTIONS = [
  { id: 'practice', label: 'Luyện tập (Flashcard)' },
  { id: 'fishing', label: 'Câu cá' },
  { id: 'tug', label: 'Kéo co' },
  { id: 'climb', label: 'Leo núi' },
  // 'boss' was labelled "Đấu Boss" but the server stores it as boss_raid (LESSON_GAME_ALIASES in
  // server/lessons.ts): it always played Đại chiến Boss. Đấu Boss is no longer offered (01/01/2027),
  // so the same id now says what it plays; lessons already given are unchanged.
  { id: 'boss', label: 'Đại chiến Boss' },
  { id: 'kayak', label: 'Đua thuyền' },
  // Võ Đài Từ Vựng (PR 3b): only while its flag is on (config/gameFlags); off by default.
  ...arenaLessonOption(GAME_FLAGS.word_arena),
  // Quán Bánh Mì Từ Vựng (PR 3b): only while its flag is on; off by default.
  ...banhMiLessonOption(GAME_FLAGS.banh_mi_shop),
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): only while its flag is on; off by default.
  ...fieldClaimLessonOption(GAME_FLAGS.field_claim),
  // Cờ vua (PR 5a): only while its flag is on; off by default.
  ...chessLessonOption(GAME_FLAGS.chess),
] as const;

/** Võ Đài Từ Vựng's choice in "Giao bài": listed only when `on` (its game flag). */
export function arenaLessonOption(on: boolean): readonly { readonly id: 'arena'; readonly label: 'Võ Đài Từ Vựng' }[] {
  return on ? [{ id: 'arena', label: 'Võ Đài Từ Vựng' }] : [];
}

/** Quán Bánh Mì Từ Vựng's choice in "Giao bài": listed only when `on` (its game flag). */
export function banhMiLessonOption(on: boolean): readonly { readonly id: 'banhmi'; readonly label: 'Quán Bánh Mì Từ Vựng' }[] {
  return on ? [{ id: 'banhmi', label: 'Quán Bánh Mì Từ Vựng' }] : [];
}

/** Cắm Cờ Đồng Làng's choice in "Giao bài": listed only when `on` (its game flag). */
export function fieldClaimLessonOption(on: boolean): readonly { readonly id: 'chiemo'; readonly label: 'Cắm Cờ Đồng Làng' }[] {
  return on ? [{ id: 'chiemo', label: 'Cắm Cờ Đồng Làng' }] : [];
}

/** Cờ vua's choice in "Giao bài": listed only when `on` (its game flag). */
export function chessLessonOption(on: boolean): readonly { readonly id: 'covua'; readonly label: 'Cờ vua' }[] {
  return on ? [{ id: 'covua', label: 'Cờ vua' }] : [];
}

/**
 * Cắm Cờ Đồng Làng: the match's length the tutor picks in "Giao bài" (N1; not in the Studio yet),
 * kept in the lesson's settings.extra under this key (no new column). 5/10/15/30, default 10.
 */
export const FIELD_MINUTES_KEY = 'fieldMinutes';
export const FIELD_MINUTE_CHOICES = [5, 10, 15, 30] as const;
export const FIELD_MINUTES_DEFAULT = 10;

/** The length of a lesson's match: its saved choice, or 10 (lessons given before the choice existed). */
export function lessonFieldMinutes(settings: LessonSnapshotSettings | null | undefined): number {
  const v = settings?.extra?.[FIELD_MINUTES_KEY];
  return typeof v === 'number' && (FIELD_MINUTE_CHOICES as readonly number[]).includes(v) ? v : FIELD_MINUTES_DEFAULT;
}

/**
 * Cờ vua (PR 5a): the game's length and the bot's level the tutor picks in "Giao bài", kept in the
 * lesson's settings.extra under these keys (no new column). 10/20/30 minutes (default 30), level 1–5
 * (default 3). Same rule as Cắm Cờ Đồng Làng: a value that was set must be one of the choices;
 * missing = the default.
 */
export const CHESS_MINUTES_KEY = 'chessMinutes';
export const CHESS_LESSON_MINUTE_CHOICES = [10, 20, 30] as const;
export const CHESS_LESSON_MINUTES_DEFAULT = 30;
export const CHESS_LEVEL_KEY = 'chessLevel';
export const CHESS_LESSON_LEVEL_CHOICES = [1, 2, 3, 4, 5] as const;
export const CHESS_LESSON_LEVEL_DEFAULT = 3;
/** The short note under Cờ vua's choices. */
export const CHESS_LESSON_NOTE = 'Cờ vua: mỗi lượt có một câu hỏi; trả lời sai thì mất lượt.';

/** The game's length of a lesson: its saved choice, or 30. */
export function lessonChessMinutes(settings: LessonSnapshotSettings | null | undefined): number {
  const v = settings?.extra?.[CHESS_MINUTES_KEY];
  return typeof v === 'number' && (CHESS_LESSON_MINUTE_CHOICES as readonly number[]).includes(v) ? v : CHESS_LESSON_MINUTES_DEFAULT;
}

/** The bot's level of a lesson: its saved choice, or 3. */
export function lessonChessLevel(settings: LessonSnapshotSettings | null | undefined): number {
  const v = settings?.extra?.[CHESS_LEVEL_KEY];
  return typeof v === 'number' && (CHESS_LESSON_LEVEL_CHOICES as readonly number[]).includes(v) ? v : CHESS_LESSON_LEVEL_DEFAULT;
}

/** The error for Cờ vua's settings (a set value off the choices), else null. */
export function chessLessonSettingsError(extra: LessonSnapshotSettings['extra'] | null | undefined): string | null {
  const minutes = extra?.[CHESS_MINUTES_KEY];
  if (minutes !== undefined && !(CHESS_LESSON_MINUTE_CHOICES as readonly unknown[]).includes(minutes)) return 'Thời lượng Cờ vua phải là 10, 20 hoặc 30 phút.';
  const level = extra?.[CHESS_LEVEL_KEY];
  if (level !== undefined && !(CHESS_LESSON_LEVEL_CHOICES as readonly unknown[]).includes(level)) return 'Mức máy Cờ vua phải từ 1 đến 5.';
  return null;
}

export type LessonGameId = (typeof LESSON_GAME_OPTIONS)[number]['id'];

const ALLOWED_GAME_IDS = new Set<string>(
  LESSON_GAME_OPTIONS.map((g) => g.id),
);

/**
 * The short ids of "Giao bài" and the game each plays, as the server stores it (server/lessons.ts,
 * LESSON_GAME_ALIASES): a lesson read back carries the stored id (boss_raid, river_fishing…).
 */
const LESSON_GAME_MODES: Readonly<Record<string, GameMode>> = {
  kayak: GameMode.KAYAK_RUSH_3D,
  fishing: GameMode.RIVER_FISHING,
  climb: GameMode.MOUNTAIN_CLIMB,
  tug: GameMode.TUG_OF_WAR,
  boss: GameMode.BOSS_RAID,
  arena: GameMode.WORD_ARENA,
  banhmi: GameMode.BANH_MI_SHOP,
  chiemo: GameMode.FIELD_CLAIM,
  covua: GameMode.CHESS,
};

/** What a lesson's game is called for people (01/01/2027): never a code like boss_raid. */
export function getLessonGameLabel(gameId: string): string {
  // The same words as the "Giao bài" list, whether the id is the short one or the stored one.
  const option = LESSON_GAME_OPTIONS.find((g) => g.id === gameId || LESSON_GAME_MODES[g.id] === gameId);
  if (option) return option.label;
  const mode = Object.hasOwn(LESSON_GAME_MODES, gameId) ? LESSON_GAME_MODES[gameId] : gameId;
  return isGameMode(mode) ? GAME_MODES[mode].nameVi : 'Trò chơi';
}

/** Bản nháp giao bài trước khi chụp thành LessonSnapshot */
export interface LessonDraft {
  classId: string;
  title: string;
  topicId: string;
  words: readonly LessonWordSnapshot[];
  gameId: string;
  settings?: LessonSnapshotSettings;
}

/** Danh sách lỗi tiếng Việt theo từng trường của bản nháp giao bài */
export interface LessonDraftFieldErrors {
  classId?: string;
  title?: string;
  topicId?: string;
  words?: string;
  gameId?: string;
}

export interface ValidateLessonDraftResult {
  ok: boolean;
  errors: LessonDraftFieldErrors;
}

/**
 * Kiểm tra bản nháp giao bài theo đúng quy định (máy chủ S1 sẽ dùng cùng các luật này):
 * - Lớp học bắt buộc.
 * - Tiêu đề 1–80 ký tự (sau khi bỏ khoảng trắng đầu/cuối).
 * - Chủ đề chính bắt buộc và phải thuộc danh mục hợp lệ (hoặc chủ đề riêng hợp lệ).
 * - Từ vựng: 1–200 từ, mỗi từ phải có đủ cả mặt tiếng Anh (`en`) và nghĩa tiếng Việt (`vi`).
 * - Game: phải thuộc danh sách game hợp lệ (`LESSON_GAME_OPTIONS`).
 */
export function validateLessonDraft(
  draft: LessonDraft,
  customTopics: readonly Topic[] = [],
): ValidateLessonDraftResult {
  const errors: LessonDraftFieldErrors = {};

  if (!draft.classId || !draft.classId.trim()) {
    errors.classId = 'Vui lòng chọn lớp học để giao bài.';
  }

  const trimmedTitle = (draft.title ?? '').trim();
  if (trimmedTitle.length < MIN_LESSON_TITLE_LENGTH) {
    errors.title = 'Vui lòng nhập tiêu đề bài giao (1–80 ký tự).';
  } else if (trimmedTitle.length > MAX_LESSON_TITLE_LENGTH) {
    errors.title = `Tiêu đề bài giao tối đa ${MAX_LESSON_TITLE_LENGTH} ký tự (hiện có ${trimmedTitle.length} ký tự).`;
  }

  const topicCheck = validateDeckTopicAndTags({ topicId: draft.topicId });
  const resolvedTopic = resolveTopicById(draft.topicId, customTopics);
  if (!topicCheck.ok || resolvedTopic.isUnclassified) {
    errors.topicId = 'Vui lòng chọn 1 chủ đề chính (bắt buộc) trước khi giao bài.';
  }

  if (!Array.isArray(draft.words) || draft.words.length < MIN_LESSON_WORDS) {
    errors.words = `Bài giao phải có ít nhất ${MIN_LESSON_WORDS} từ vựng (từ ${MIN_LESSON_WORDS}–${MAX_LESSON_WORDS} từ).`;
  } else if (draft.words.length > MAX_LESSON_WORDS) {
    errors.words = `Bài giao chỉ được tối đa ${MAX_LESSON_WORDS} từ vựng (hiện có ${draft.words.length} từ).`;
  } else {
    let invalidWordCount = 0;
    for (const w of draft.words) {
      if (
        !w ||
        typeof w.en !== 'string' ||
        !w.en.trim() ||
        typeof w.vi !== 'string' ||
        !w.vi.trim()
      ) {
        invalidWordCount += 1;
      }
    }
    if (invalidWordCount > 0) {
      errors.words = `Có ${invalidWordCount} từ bị thiếu mặt tiếng Anh hoặc nghĩa tiếng Việt.`;
    }
  }

  if (!draft.gameId || !ALLOWED_GAME_IDS.has(draft.gameId)) {
    errors.gameId = 'Trò chơi / chế độ luyện được chọn không hợp lệ.';
  }
  // Cắm Cờ Đồng Làng: a length the tutor set must be one of 5/10/15/30 minutes (missing = 10).
  const fieldMinutes = draft.settings?.extra?.[FIELD_MINUTES_KEY];
  if (!errors.gameId && draft.gameId === 'chiemo' && fieldMinutes !== undefined && !(FIELD_MINUTE_CHOICES as readonly unknown[]).includes(fieldMinutes)) {
    errors.gameId = 'Thời lượng Cắm Cờ Đồng Làng phải là 5, 10, 15 hoặc 30 phút.';
  }
  // Cờ vua: a length or a level the tutor set must be one of the choices (missing = 30 minutes, level 3).
  const chessError = !errors.gameId && draft.gameId === 'covua' ? chessLessonSettingsError(draft.settings?.extra) : null;
  if (chessError) errors.gameId = chessError;

  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Hàm thuần tạo bản chụp `LessonSnapshot` từ bản nháp hợp lệ.
 * Nhận `now` và `idFactory` từ ngoài để kiểm thử bất biến (không dùng Date.now / Math.random).
 */
export function buildLessonSnapshot(
  draft: LessonDraft,
  now: Date,
  idFactory: () => string,
  customTopics: readonly Topic[] = [],
): LessonSnapshot {
  const check = validateLessonDraft(draft, customTopics);
  if (!check.ok) {
    const firstError =
      Object.values(check.errors)[0] ?? 'Bản nháp bài giao không hợp lệ.';
    throw new Error(firstError);
  }

  const resolvedTopic = resolveTopicById(draft.topicId, customTopics);
  const snapshotWords: LessonWordSnapshot[] = draft.words.map((w, idx) => ({
    id: w.id && w.id.trim() ? w.id.trim() : `word-${idx + 1}`,
    en: w.en.trim(),
    vi: w.vi.trim(),
    ...(w.ipa && w.ipa.trim() ? { ipa: w.ipa.trim() } : {}),
    ...(w.exampleEn && w.exampleEn.trim()
      ? { exampleEn: w.exampleEn.trim() }
      : {}),
  }));

  const settings: LessonSnapshotSettings = {
    ...(draft.settings?.roundSize !== undefined
      ? { roundSize: draft.settings.roundSize }
      : {}),
    ...(draft.settings?.direction !== undefined
      ? { direction: draft.settings.direction }
      : {}),
    ...(draft.settings?.extra ? { extra: { ...draft.settings.extra } } : {}),
  };

  return {
    id: idFactory(),
    classId: draft.classId.trim(),
    title: draft.title.trim(),
    topicId: resolvedTopic.id,
    topicName: resolvedTopic.name,
    words: snapshotWords,
    gameId: draft.gameId,
    taughtAt: now.toISOString(),
    settings,
  };
}
