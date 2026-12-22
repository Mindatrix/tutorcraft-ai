// Bài (lesson) input checks, S1 part A (owner, 16/12/2026). Pure functions: no store, no clock.
// - validateLessonInput / validateLessonPatch: what a tutor sends to create or edit a lesson.
// - validateAttemptInput: what a student's page reports after practising at home. In S1 the
//   student reports the score (owner, 16/12/2026); the server only checks that it is possible
//   for this lesson. Home attempts never count for the class leaderboard.
// - checkAttemptRateLimit: at most 30 attempts per student per lesson per hour; the caller
//   passes the time, nothing here reads the clock.
// Messages are Vietnamese because the API returns them to the tutor or student as they are.

import { gamesOn } from '../config/gameFlags';
import type {
  LessonSnapshotSettings,
  LessonWordSnapshot,
} from '../components/flashcard/home-practice/types';
import { UNCLASSIFIED_TOPIC_ID } from '../components/flashcard/topics';
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): the match's length kept in settings.extra (no new column).
import { FIELD_MINUTES_KEY } from '../components/flashcard/home-practice/lesson-draft';
import { FIELD_MINUTES } from '../engine/fieldclaim';

export const LESSON_TITLE_MAX = 80;
export const LESSON_TOPIC_NAME_MAX = 60;
export const LESSON_WORDS_MIN = 1;
export const LESSON_WORDS_MAX = 200;
export const WORD_ID_MAX = 64;
export const WORD_EN_MAX = 120;
export const WORD_VI_MAX = 200;
export const WORD_IPA_MAX = 80;
export const WORD_EXAMPLE_MAX = 300;
export const ROUND_SIZE_MAX = 200;
export const SETTINGS_EXTRA_MAX_KEYS = 20;
export const SETTINGS_EXTRA_KEY_MAX = 40;
export const SETTINGS_EXTRA_STRING_MAX = 200;
export const ATTEMPT_TOTAL_MAX = 500;
export const ATTEMPT_WRONG_MAX = 200;
export const ATTEMPTS_PER_HOUR = 30;
export const ATTEMPT_WINDOW_MS = 60 * 60 * 1000;

/** The game for a lesson that was plain practice, not one of the games. */
export const PRACTICE_GAME = 'practice';

/**
 * Short names the student page's fixtures use ('fishing', 'tug', …) mapped to the engine's game
 * ids, so either spelling is accepted and the engine id is what gets stored.
 */
export const LESSON_GAME_ALIASES: Readonly<Record<string, string>> = {
  kayak: 'kayak_rush',
  fishing: 'river_fishing',
  climb: 'mountain_climb',
  tug: 'tug_of_war',
  boss: 'boss_raid',
  // Võ Đài Từ Vựng (PR 3): accepted only while its flag is on (lessonGames).
  arena: 'word_arena',
  // Quán Bánh Mì Từ Vựng (PR 3): accepted only while its flag is on (lessonGames).
  banhmi: 'banh_mi_shop',
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): accepted only while its flag is on (lessonGames).
  chiemo: 'field_claim',
  // Cờ vua (PR 5a): accepted only while its flag is on (lessonGames).
  covua: 'chess',
};

/** Games a lesson may name: every game switched on in gameFlags.ts, plus 'practice'. */
export function lessonGames(): string[] {
  return [...gamesOn(), PRACTICE_GAME];
}

/** The stored game id for `raw`, or null when it is not a game a lesson may name. */
export function normalizeLessonGame(raw: unknown, games: readonly string[] = lessonGames()): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  const id = Object.hasOwn(LESSON_GAME_ALIASES, key) ? LESSON_GAME_ALIASES[key] : key;
  return games.includes(id) ? id : null;
}

export interface FieldIssue {
  field: string;
  message: string;
}

export type Checked<T> = { ok: true; value: T } | { ok: false; issues: FieldIssue[] };

export interface LessonInput {
  title: string;
  topicId: string;
  topicName: string;
  game: string;
  words: LessonWordSnapshot[];
  settings: LessonSnapshotSettings;
}

export interface AttemptInput {
  correct: number;
  total: number;
  wrongWordIds: string[];
  completed: boolean;
}

const TOPIC_ID_RE = /^[a-z0-9-]{2,60}$/;
// Control characters (C0, DEL, C1) never belong in a name or a word.
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** Length in characters as a person counts them (an emoji is one, not two). */
function charLength(s: string): number {
  return [...s].length;
}

/** Trimmed text with runs of spaces made one; null when not a string. */
function cleanText(v: unknown): string | null {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : null;
}

function checkText(
  v: unknown,
  field: string,
  label: string,
  max: number,
  issues: FieldIssue[],
): string | null {
  const s = cleanText(v);
  if (s === null || s === '') {
    issues.push({ field, message: `${label} không được để trống.` });
    return null;
  }
  if (CONTROL_RE.test(s)) {
    issues.push({ field, message: `${label} có ký tự không hợp lệ.` });
    return null;
  }
  if (charLength(s) > max) {
    issues.push({ field, message: `${label} tối đa ${max} ký tự.` });
    return null;
  }
  return s;
}

function checkOptionalText(
  v: unknown,
  field: string,
  label: string,
  max: number,
  issues: FieldIssue[],
): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = cleanText(v);
  if (s === null) {
    issues.push({ field, message: `${label} phải là chữ.` });
    return undefined;
  }
  if (s === '') return undefined;
  return checkText(s, field, label, max, issues) ?? undefined;
}

function checkWords(raw: unknown, issues: FieldIssue[]): LessonWordSnapshot[] | null {
  if (!Array.isArray(raw)) {
    issues.push({ field: 'words', message: 'Danh sách từ phải là một mảng.' });
    return null;
  }
  if (raw.length < LESSON_WORDS_MIN || raw.length > LESSON_WORDS_MAX) {
    issues.push({ field: 'words', message: `Bài cần từ ${LESSON_WORDS_MIN} đến ${LESSON_WORDS_MAX} từ.` });
    return null;
  }
  const words: LessonWordSnapshot[] = [];
  const seen = new Set<string>();
  const before = issues.length;
  raw.forEach((w, i) => {
    const f = `words[${i}]`;
    if (!isPlainObject(w)) {
      issues.push({ field: f, message: `Từ thứ ${i + 1} không hợp lệ.` });
      return;
    }
    const id = checkText(w.id, `${f}.id`, `Mã từ thứ ${i + 1}`, WORD_ID_MAX, issues);
    const en = checkText(w.en, `${f}.en`, `Từ tiếng Anh thứ ${i + 1}`, WORD_EN_MAX, issues);
    const vi = checkText(w.vi, `${f}.vi`, `Nghĩa tiếng Việt thứ ${i + 1}`, WORD_VI_MAX, issues);
    const ipa = checkOptionalText(w.ipa, `${f}.ipa`, `Phiên âm thứ ${i + 1}`, WORD_IPA_MAX, issues);
    const exampleEn = checkOptionalText(w.exampleEn, `${f}.exampleEn`, `Câu ví dụ thứ ${i + 1}`, WORD_EXAMPLE_MAX, issues);
    if (id === null || en === null || vi === null) return;
    if (seen.has(id)) {
      issues.push({ field: `${f}.id`, message: `Mã từ "${id}" bị trùng.` });
      return;
    }
    seen.add(id);
    // Only the contract's fields are kept; anything else the page sent is dropped.
    const word: LessonWordSnapshot = { id, en, vi };
    if (ipa !== undefined) word.ipa = ipa;
    if (exampleEn !== undefined) word.exampleEn = exampleEn;
    words.push(word);
  });
  return issues.length === before ? words : null;
}

function checkSettings(raw: unknown, issues: FieldIssue[]): LessonSnapshotSettings | null {
  if (raw === undefined) return {};
  if (!isPlainObject(raw)) {
    issues.push({ field: 'settings', message: 'Cài đặt bài phải là một đối tượng.' });
    return null;
  }
  const before = issues.length;
  const out: LessonSnapshotSettings = {};
  if (raw.roundSize !== undefined) {
    const n = raw.roundSize;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > ROUND_SIZE_MAX) {
      issues.push({ field: 'settings.roundSize', message: `Số từ mỗi lượt phải là số nguyên từ 1 đến ${ROUND_SIZE_MAX}.` });
    } else out.roundSize = n;
  }
  if (raw.direction !== undefined) {
    const d = raw.direction;
    if (d !== 'en-vi' && d !== 'vi-en' && d !== 'mixed') {
      issues.push({ field: 'settings.direction', message: 'Chiều hỏi phải là en-vi, vi-en hoặc mixed.' });
    } else out.direction = d;
  }
  if (raw.extra !== undefined) {
    const e = raw.extra;
    if (!isPlainObject(e)) {
      issues.push({ field: 'settings.extra', message: 'Cài đặt thêm phải là một đối tượng.' });
    } else {
      const keys = Object.keys(e);
      if (keys.length > SETTINGS_EXTRA_MAX_KEYS) {
        issues.push({ field: 'settings.extra', message: `Cài đặt thêm tối đa ${SETTINGS_EXTRA_MAX_KEYS} mục.` });
      } else {
        const extra: Record<string, string | number | boolean> = {};
        for (const k of keys) {
          const v = e[k];
          const keyOk = k.length >= 1 && k.length <= SETTINGS_EXTRA_KEY_MAX && !CONTROL_RE.test(k);
          const valueOk =
            typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v)) ||
            (typeof v === 'string' && charLength(v) <= SETTINGS_EXTRA_STRING_MAX && !CONTROL_RE.test(v));
          if (!keyOk || !valueOk) {
            issues.push({ field: `settings.extra.${k.slice(0, SETTINGS_EXTRA_KEY_MAX)}`, message: 'Giá trị cài đặt thêm không hợp lệ.' });
          } else extra[k] = v as string | number | boolean;
        }
        if (issues.length === before) out.extra = extra;
      }
    }
  }
  return issues.length === before ? out : null;
}

function checkTopic(
  idRaw: unknown,
  nameRaw: unknown,
  issues: FieldIssue[],
): { topicId: string; topicName: string } | null {
  const before = issues.length;
  const topicId = typeof idRaw === 'string' ? idRaw.trim() : '';
  if (!topicId || topicId === UNCLASSIFIED_TOPIC_ID) {
    // Every lesson needs a real topic (owner's data rule); "Chưa phân loại" does not count.
    issues.push({ field: 'topicId', message: 'Bài phải có chủ đề.' });
  } else if (!TOPIC_ID_RE.test(topicId)) {
    issues.push({ field: 'topicId', message: 'Mã chủ đề không hợp lệ.' });
  }
  const topicName = checkText(nameRaw, 'topicName', 'Tên chủ đề', LESSON_TOPIC_NAME_MAX, issues);
  return issues.length === before && topicName !== null ? { topicId, topicName } : null;
}

function checkGame(raw: unknown, games: readonly string[], issues: FieldIssue[]): string | null {
  const game = normalizeLessonGame(raw, games);
  if (game === null) issues.push({ field: 'game', message: 'Game của bài không hợp lệ.' });
  return game;
}

/** A new lesson from the tutor. `games` defaults to lessonGames(). */
/**
 * Cắm Cờ Đồng Làng (Chiếm Ô): the match's length, when the lesson sets one, is 5, 10, 15 or 30
 * minutes (settings.extra.fieldMinutes). Missing = 10, read by lessonFieldMinutes.
 */
function checkFieldMinutes(settings: LessonSnapshotSettings | null, issues: FieldIssue[]): void {
  const v = settings?.extra?.[FIELD_MINUTES_KEY];
  if (v === undefined) return;
  if (typeof v !== 'number' || !(FIELD_MINUTES as readonly number[]).includes(v)) {
    issues.push({ field: `settings.extra.${FIELD_MINUTES_KEY}`, message: 'Thời lượng Cắm Cờ Đồng Làng phải là 5, 10, 15 hoặc 30 phút.' });
  }
}

export function validateLessonInput(raw: unknown, games: readonly string[] = lessonGames()): Checked<LessonInput> {
  if (!isPlainObject(raw)) return { ok: false, issues: [{ field: '', message: 'Dữ liệu bài không hợp lệ.' }] };
  const issues: FieldIssue[] = [];
  const title = checkText(raw.title, 'title', 'Tên bài', LESSON_TITLE_MAX, issues);
  const topic = checkTopic(raw.topicId, raw.topicName, issues);
  const game = checkGame(raw.game, games, issues);
  const words = checkWords(raw.words, issues);
  const settings = checkSettings(raw.settings, issues);
  checkFieldMinutes(settings, issues);
  if (issues.length || title === null || !topic || game === null || !words || !settings) {
    return { ok: false, issues };
  }
  return { ok: true, value: { title, ...topic, game, words, settings } };
}

/**
 * An edit from the tutor: any of the lesson's fields, at least one. A topic change needs both
 * topicId and topicName (the name is a snapshot of that topic).
 */
export function validateLessonPatch(raw: unknown, games: readonly string[] = lessonGames()): Checked<Partial<LessonInput>> {
  if (!isPlainObject(raw)) return { ok: false, issues: [{ field: '', message: 'Dữ liệu sửa bài không hợp lệ.' }] };
  const issues: FieldIssue[] = [];
  const out: Partial<LessonInput> = {};
  if (raw.title !== undefined) {
    const t = checkText(raw.title, 'title', 'Tên bài', LESSON_TITLE_MAX, issues);
    if (t !== null) out.title = t;
  }
  if (raw.topicId !== undefined || raw.topicName !== undefined) {
    const topic = checkTopic(raw.topicId, raw.topicName, issues);
    if (topic) Object.assign(out, topic);
  }
  if (raw.game !== undefined) {
    const g = checkGame(raw.game, games, issues);
    if (g !== null) out.game = g;
  }
  if (raw.words !== undefined) {
    const w = checkWords(raw.words, issues);
    if (w) out.words = w;
  }
  if (raw.settings !== undefined) {
    const s = checkSettings(raw.settings, issues);
    checkFieldMinutes(s, issues);
    if (s) out.settings = s;
  }
  if (issues.length) return { ok: false, issues };
  if (Object.keys(out).length === 0) return { ok: false, issues: [{ field: '', message: 'Không có gì để sửa.' }] };
  return { ok: true, value: out };
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

/**
 * A home attempt the student's page reports for `lesson`. The score must be possible: total from
 * 1 to min(500, the lesson's word count), correct from 0 to total, wrong words that are the
 * lesson's own, without repeats, at most 200 and no more than the wrong answers (total − correct).
 */
export function validateAttemptInput(
  raw: unknown,
  lesson: { words: readonly Pick<LessonWordSnapshot, 'id'>[] },
): Checked<AttemptInput> {
  if (!isPlainObject(raw)) return { ok: false, issues: [{ field: '', message: 'Kết quả luyện không hợp lệ.' }] };
  const issues: FieldIssue[] = [];
  const maxTotal = Math.min(ATTEMPT_TOTAL_MAX, lesson.words.length);
  const { correct, total, wrongWordIds, completed } = raw;

  if (!isCount(total) || total < 1 || total > maxTotal) {
    issues.push({ field: 'total', message: `Tổng số câu phải từ 1 đến ${maxTotal}.` });
  }
  if (!isCount(correct) || correct < 0) {
    issues.push({ field: 'correct', message: 'Số câu đúng phải là số nguyên không âm.' });
  } else if (isCount(total) && correct > total) {
    issues.push({ field: 'correct', message: 'Số câu đúng không được lớn hơn tổng số câu.' });
  }
  if (typeof completed !== 'boolean') {
    issues.push({ field: 'completed', message: 'Thiếu trạng thái hoàn thành.' });
  }

  let wrong: string[] = [];
  if (wrongWordIds === undefined) {
    wrong = [];
  } else if (!Array.isArray(wrongWordIds) || !wrongWordIds.every((x) => typeof x === 'string')) {
    issues.push({ field: 'wrongWordIds', message: 'Danh sách từ sai không hợp lệ.' });
  } else {
    const ids = new Set(lesson.words.map((w) => w.id));
    if (wrongWordIds.length > ATTEMPT_WRONG_MAX) {
      issues.push({ field: 'wrongWordIds', message: `Tối đa ${ATTEMPT_WRONG_MAX} từ sai.` });
    } else if (new Set(wrongWordIds).size !== wrongWordIds.length) {
      issues.push({ field: 'wrongWordIds', message: 'Danh sách từ sai bị trùng.' });
    } else if (!wrongWordIds.every((id) => ids.has(id))) {
      issues.push({ field: 'wrongWordIds', message: 'Có từ sai không thuộc bài này.' });
    } else if (isCount(total) && isCount(correct) && wrongWordIds.length > total - correct) {
      issues.push({ field: 'wrongWordIds', message: 'Số từ sai nhiều hơn số câu sai.' });
    } else {
      wrong = [...wrongWordIds];
    }
  }

  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    value: { correct: correct as number, total: total as number, wrongWordIds: wrong, completed: completed as boolean },
  };
}

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; retryAfterMs: number };

/**
 * May this student record one more attempt on this lesson at `now` (ms)? `previous` holds the
 * times (ISO strings or ms) of the student's earlier attempts on this lesson; only those inside
 * the last hour count. Pure: the caller supplies `now`.
 */
export function checkAttemptRateLimit(
  previous: readonly (string | number)[],
  now: number,
  opts: { max?: number; windowMs?: number } = {},
): RateLimitResult {
  const max = opts.max ?? ATTEMPTS_PER_HOUR;
  const windowMs = opts.windowMs ?? ATTEMPT_WINDOW_MS;
  const start = now - windowMs;
  const inWindow = previous
    .map((t) => (typeof t === 'number' ? t : Date.parse(t)))
    .filter((t) => Number.isFinite(t) && t > start && t <= now)
    .sort((a, b) => a - b);
  if (inWindow.length < max) return { ok: true, remaining: max - inWindow.length - 1 };
  // The slot frees when the oldest attempt that keeps the count at `max` leaves the window.
  const freeAt = inWindow[inWindow.length - max] + windowMs;
  return { ok: false, retryAfterMs: Math.max(1, freeAt - now) };
}
