// Chơi một mình từ Bài, PR S1 (docs/choi-mot-minh-ke-hoach.md, đã duyệt Q1–Q15 19/12/2026).
// A signed-in student (class code + PIN) plays a lesson's game alone on the server:
//   - the lesson becomes a "trận ẩn của Bài": one real battles row per lesson version (updatedAt),
//     no tutor_id and no code, so it is in no tutor's list, has no join code and opens no class
//     match (matchService refuses it as well);
//   - its questions are the lesson's words, one question per word (at most 200), built by the same
//     seeded generator as the 1-1 rooms (engine/roomQuiz) with the room's 10-question cap lifted.
//     Cắm Cờ Đồng Làng draws its long match from these by its own seed (fieldClaimQuestionSet);
//   - the result is one lesson_attempts row (source 'solo', session_id unique), never
//     battle_results and never weak_knowledge_matrix, so no class leaderboard sees it.
// Q1: only the three new one-player games, and only while their flag is on. The 5 older games keep
// their place-holder button (a separate PR later).
import {
  GameMode,
  REVIEW_ID_STEP,
  isAnswerCorrect,
  normalizeConfig,
  type Question,
} from '../engine';
import { roomQuestions as quizQuestions, usableRoomWords } from '../engine/roomQuiz';
import type { BattleCtx, BattleState } from '../engine/battleState';
import { isGameOn } from '../config/gameFlags';
import { findSoloBattle, insertSoloBattle, type LoadedBattle, type SoloLessonRef, type StoredConfig } from './battles';
import { LessonStoreError, type LessonRow, type LessonStore } from './lessonStore';
import type { SessionRecord } from './sessionStore';
import { accountIdOf } from './studentLink';
// Cờ vua (PR 5b): the keys and readers of PR 5a (Giao bài), so the lesson and its game agree.
import { lessonChessLevel, lessonChessMinutes } from '../components/flashcard/home-practice/lesson-draft';

/** Q1: the games with a "Chơi một mình" button in this plan. */
export const SOLO_GAMES: readonly GameMode[] = [GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM];
/**
 * Cờ vua (PR 5b, Đạt 20/12 cách B): played alone too, but kept apart from SOLO_GAMES (its own lines
 * below), so the three games' lists and tests stay as they are. Its flag is checked the same way.
 */
export const SOLO_CHESS = GameMode.CHESS;
/** Q4: fewer usable words than this and the button stays hidden (not enough wrong options). */
export const SOLO_MIN_WORDS = 4;
/** One question per word, as many as a lesson may hold. */
export const SOLO_MAX_QUESTIONS = 200;
/** lesson_attempts.total is 1..500: a long Chiếm Ô match is counted up to this. */
export const SOLO_ATTEMPT_MAX = 500;
/** Class code stored on a hidden battle: it belongs to no class match. */
export const SOLO_CLASS_CODE = 'solo';

export const SOLO_GAME_OFF = { code: 'solo-game-off', error: 'Bài này chưa có game chơi một mình.' } as const;
export const SOLO_FEW_WORDS = { code: 'solo-few-words', error: `Bài cần ít nhất ${SOLO_MIN_WORDS} từ để chơi một mình.` } as const;
export const SOLO_NOT_SAVED = { code: 'solo-not-saved', error: 'Chưa mở được trận. Em thử lại sau một chút nhé!' } as const;

/** The lesson's game when it may be played alone now (one of SOLO_GAMES, flag on), else null. */
export function soloGameOf(lesson: Pick<LessonRow, 'game'>): GameMode | null {
  if (lesson.game === SOLO_CHESS) return isGameOn(SOLO_CHESS) ? SOLO_CHESS : null;
  const game = SOLO_GAMES.find((g) => g === lesson.game);
  return game && isGameOn(game) ? game : null;
}

/** Usable words (id, en, vi all non-empty) of a lesson. */
export function soloWordCount(lesson: Pick<LessonRow, 'words'>): number {
  return usableRoomWords(lesson.words).length;
}

/** What a hidden battle is made of; null when the lesson cannot be played alone. */
export interface SoloBattleDraft {
  topic: string;
  config: StoredConfig & { soloLesson: SoloLessonRef; fieldMinutes?: number };
  questions: Question[];
}

/**
 * The hidden battle of one lesson version (pure: same lesson, same battle). Questions with fewer
 * than 2 options (words sharing a meaning) are left out; ids stay 1..n in order and
 * soloLesson.wordIds[id - 1] is the word behind question `id`.
 */
export function soloBattleFromLesson(lesson: Pick<LessonRow, 'id' | 'game' | 'words' | 'settings' | 'topicName' | 'updatedAt'>): SoloBattleDraft | null {
  if (lesson.game === SOLO_CHESS) return soloChessBattle(lesson);
  const game = SOLO_GAMES.find((g) => g === lesson.game);
  if (!game || soloWordCount(lesson) < SOLO_MIN_WORDS) return null;
  const set = quizQuestions(lesson.words, `solo:${lesson.id}:${lesson.updatedAt}`, {
    direction: lesson.settings.direction,
    topic: lesson.topicName,
    max: SOLO_MAX_QUESTIONS,
  });
  const kept = set.questions.map((q, i) => ({ q, wordId: set.wordIds[i] })).filter(({ q }) => (q.options?.length ?? 0) >= 2);
  if (kept.length < SOLO_MIN_WORDS) return null;
  const questions = kept.map(({ q }, i) => ({ ...q, id: i + 1 }));
  const base = normalizeConfig({ scenario: 'homework', gameMode: game, mode: 'gamified', studentCount: 1 });
  const minutes = lesson.settings.extra?.fieldMinutes;
  return {
    topic: lesson.topicName,
    config: {
      ...base,
      classCode: SOLO_CLASS_CODE,
      tutorName: '',
      soloLesson: { lessonId: lesson.id, version: lesson.updatedAt, wordIds: kept.map(({ wordId }) => wordId) },
      ...(game === GameMode.FIELD_CLAIM && typeof minutes === 'number' ? { fieldMinutes: minutes } : {}),
    },
    questions,
  };
}

/**
 * Cờ vua's hidden battle: the same questions as the other games (built by the same steps, so the
 * same lesson gives the same questions), the game's length and the bot's level from the lesson
 * (PR 5a: 10/20/30 minutes, level 1–5; an odd value = 30 minutes, level 3). The level goes in
 * `config.level`, where chessBotLevel (chessSession.ts) reads it.
 */
function soloChessBattle(lesson: Pick<LessonRow, 'id' | 'game' | 'words' | 'settings' | 'topicName' | 'updatedAt'>): SoloBattleDraft | null {
  const built = soloBattleFromLesson({ ...lesson, game: GameMode.WORD_ARENA });
  if (!built) return null;
  const base = normalizeConfig({ scenario: 'homework', gameMode: SOLO_CHESS, mode: 'gamified', studentCount: 1 });
  return {
    topic: built.topic,
    config: {
      ...base,
      classCode: SOLO_CLASS_CODE,
      tutorName: '',
      soloLesson: built.config.soloLesson,
      chessMinutes: lessonChessMinutes(lesson.settings),
      level: lessonChessLevel(lesson.settings) as StoredConfig['level'],
    },
    questions: built.questions,
  };
}

export interface SoloBattleStore {
  find(lessonId: string, version: string): Promise<Pick<LoadedBattle, 'id'> | null>;
  insert(draft: SoloBattleDraft): Promise<string | null>;
}

export const dbSoloBattles: SoloBattleStore = {
  find: findSoloBattle,
  insert: insertSoloBattle,
};

/**
 * The hidden battle's id for this lesson version: the one already saved, else a new one. Two
 * students starting at once may both insert; the oldest row is then the one found afterwards,
 * and either id plays the same questions, so nothing breaks (Q15: extra rows are cleaned later).
 */
export async function openSoloBattle(store: SoloBattleStore, draft: SoloBattleDraft): Promise<string | null> {
  const { lessonId, version } = draft.config.soloLesson;
  const found = await store.find(lessonId, version);
  if (found) return found.id;
  return (await store.insert(draft)) ?? (await store.find(lessonId, version))?.id ?? null;
}

/** The lesson word behind a question id (a Chiếm Ô repeat counts as its first copy). */
export function soloWordOf(ref: SoloLessonRef, questionId: number): string | null {
  const base = questionId % REVIEW_ID_STEP;
  return ref.wordIds[base - 1] || null;
}

/** The lesson attempt of a finished solo session, or null when there is nothing to save. */
export function soloAttemptOf(
  ref: SoloLessonRef,
  rec: Pick<SessionRecord, 'id' | 'studentKey'>,
  ctx: Pick<BattleCtx, 'questions'>,
  state: Pick<BattleState, 'answers'>,
): { lessonId: string; studentId: string; sessionId: string; correct: number; total: number; wrongWordIds: string[]; completed: boolean } | null {
  const studentId = accountIdOf(rec.studentKey);
  if (!studentId) return null;
  const byId = new Map(ctx.questions.map((q) => [q.id, q]));
  let correct = 0;
  let total = 0;
  const wrong = new Set<string>();
  for (const a of state.answers) {
    const q = byId.get(a.questionId);
    if (!q) continue;
    total++;
    if (isAnswerCorrect(q, a)) correct++;
    else {
      const word = soloWordOf(ref, a.questionId);
      if (word) wrong.add(word);
    }
  }
  if (total < 1) return null;
  const capped = Math.min(total, SOLO_ATTEMPT_MAX);
  return {
    lessonId: ref.lessonId,
    studentId,
    sessionId: rec.id,
    correct: Math.min(correct, capped),
    total: capped,
    wrongWordIds: [...wrong].slice(0, 200),
    completed: true,
  };
}

/**
 * sessions.ts persistResult for a hidden battle: one lesson_attempts row (source 'solo').
 * true = saved (or saved before), 'skipped' = nothing to save or the lesson is gone/archived,
 * false = the database failed (the session's retry queue tries again; session_id stops a double).
 */
export async function persistSoloAttempt(
  lessons: LessonStore | null,
  battle: Pick<LoadedBattle, 'soloLesson'>,
  rec: Pick<SessionRecord, 'id' | 'studentKey'>,
  ctx: Pick<BattleCtx, 'questions'>,
  state: Pick<BattleState, 'answers'>,
): Promise<boolean | 'skipped'> {
  if (!battle.soloLesson || !lessons) return 'skipped';
  const attempt = soloAttemptOf(battle.soloLesson, rec, ctx, state);
  if (!attempt) return 'skipped';
  if ((ctx as { chessAbandoned?: unknown }).chessAbandoned === true) attempt.completed = false; // Cờ vua PR 5c (Đạt): a game left half way
  try {
    await lessons.recordAttempt({ ...attempt, source: 'solo' });
    return true;
  } catch (e) {
    if (e instanceof LessonStoreError) return 'skipped';
    console.error('solo attempt insert failed:', e instanceof Error ? e.message : String(e));
    return false;
  }
}

/**
 * Who plays a hidden battle (the session route's own branch): only a student signed in with class
 * code + PIN (Q14) whose class owns the lesson. Anything else is refused, never played anonymously.
 */
export async function soloAccountFor(
  cookieValue: string | null,
  ref: SoloLessonRef,
  deps: { accounts: { me(value: string): Promise<{ ok: true; me: { studentId: string; nickname: string; classId: string } } | { ok: false }> } | null; lessons: Pick<LessonStore, 'get'> | null },
): Promise<{ ok: true; account: { studentId: string; nickname: string } } | { ok: false; status: number; error: string }> {
  if (!deps.accounts || !deps.lessons) return { ok: false, status: 503, error: 'Chưa cấu hình máy chủ.' };
  if (!cookieValue) return { ok: false, status: 401, error: SOLO_SIGN_IN };
  const who = await deps.accounts.me(cookieValue);
  if (!who.ok) return { ok: false, status: 401, error: SOLO_SIGN_IN };
  const lesson = await deps.lessons.get(ref.lessonId);
  if (!lesson || lesson.classId !== who.me.classId) return { ok: false, status: 404, error: 'Không tìm thấy bài này.' };
  if (lesson.archivedAt !== null) return { ok: false, status: 409, error: 'Bài đã lưu trữ.' };
  return { ok: true, account: { studentId: who.me.studentId, nickname: who.me.nickname } };
}

export const SOLO_SIGN_IN = 'Em đăng nhập bằng mã lớp và PIN để chơi một mình nhé.';
