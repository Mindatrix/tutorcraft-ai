import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_FLAGS } from '../src/config/gameFlags';
import { LESSON_GAME_ALIASES, lessonGames, normalizeLessonGame, validateLessonInput, validateLessonPatch } from '../src/server/lessons';
import {
  CHESS_LESSON_LEVEL_DEFAULT,
  CHESS_LESSON_MINUTES_DEFAULT,
  CHESS_LESSON_NOTE,
  CHESS_LEVEL_KEY,
  CHESS_MINUTES_KEY,
  LESSON_GAME_OPTIONS,
  chessLessonOption,
  chessLessonSettingsError,
  lessonChessLevel,
  lessonChessMinutes,
  validateLessonDraft,
} from '../src/components/flashcard/home-practice/lesson-draft';
import { soloGameName, soloReportLabel } from '../src/components/flashcard/home-practice/attempt-sources';
import { buildDuelRoomHref } from '../src/components/flashcard/home-practice/room-types';

// Cờ vua PR 5a (20/12/2026): a lesson given with Cờ vua ("Giao bài"). The flag stays off: the game
// is switched on here only by passing the list of games on, as the other games' tests do.

const ON = [...lessonGames(), 'chess'];
const body = (over: Record<string, unknown> = {}) => ({ title: 'Cờ tuần 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'covua', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], ...over });

describe('Cờ vua PR 5a: a lesson with Cờ vua', () => {
  it('covua is the alias of chess, accepted only with the game on', () => {
    assert.equal(LESSON_GAME_ALIASES.covua, 'chess');
    assert.equal(normalizeLessonGame('covua', ON), 'chess');
    assert.equal(normalizeLessonGame(' CoVua ', ON), 'chess');
    assert.equal(normalizeLessonGame('chess', ON), 'chess');
    const created = validateLessonInput(body(), ON);
    assert.equal(created.ok, true);
    assert.equal(created.ok && created.value.game, 'chess', 'stored as the engine id');
    const patched = validateLessonPatch({ game: 'covua' }, ON);
    assert.equal(patched.ok && patched.value.game, 'chess');
  });

  it('while the flag is off: not a lesson game, "Game của bài không hợp lệ" on create and edit, no choice in Giao bài', () => {
    assert.equal(GAME_FLAGS.chess, true, 'on since 01/01/2027: the off case is a game list without chess');
    assert.ok(lessonGames().includes('chess'), 'on since 01/01/2027');
    assert.equal(normalizeLessonGame('covua', lessonGames().filter((g) => g !== 'chess')), null);
    for (const r of [validateLessonInput(body(), lessonGames().filter((g) => g !== 'chess')), validateLessonPatch({ game: 'covua' }, lessonGames().filter((g) => g !== 'chess'))]) {
      assert.equal(r.ok, false);
      assert.ok(!r.ok && r.issues.some((i) => i.field === 'game' && i.message === 'Game của bài không hợp lệ.'));
    }
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'covua'), 'on since 01/01/2027');
    assert.deepEqual(chessLessonOption(false), []);
    assert.deepEqual(chessLessonOption(true), [{ id: 'covua', label: 'Cờ vua' }]);
    const draft = validateLessonDraft({ classId: 'c1', title: 'Cờ', topicId: 'gia-dinh', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], gameId: 'covua' });
    assert.ok(!draft.errors.gameId, 'on since 01/01/2027: the draft accepts it');
  });

  it('minutes: 10/20/30, missing = 30; anything else is an error', () => {
    assert.equal(lessonChessMinutes(undefined), CHESS_LESSON_MINUTES_DEFAULT);
    assert.equal(CHESS_LESSON_MINUTES_DEFAULT, 30);
    for (const m of [10, 20, 30]) {
      assert.equal(lessonChessMinutes({ extra: { [CHESS_MINUTES_KEY]: m } }), m);
      assert.equal(chessLessonSettingsError({ [CHESS_MINUTES_KEY]: m }), null);
    }
    for (const bad of [5, 15, 0, '30', true]) {
      assert.equal(lessonChessMinutes({ extra: { [CHESS_MINUTES_KEY]: bad } }), 30, `read ${String(bad)} as the default`);
      assert.match(chessLessonSettingsError({ [CHESS_MINUTES_KEY]: bad }) ?? '', /10, 20 hoặc 30 phút/);
    }
    assert.equal(chessLessonSettingsError(undefined), null);
  });

  it('the bot\'s level: 1–5, missing = 3; anything else is an error', () => {
    assert.equal(lessonChessLevel(null), CHESS_LESSON_LEVEL_DEFAULT);
    assert.equal(CHESS_LESSON_LEVEL_DEFAULT, 3);
    for (const l of [1, 2, 3, 4, 5]) {
      assert.equal(lessonChessLevel({ extra: { [CHESS_LEVEL_KEY]: l } }), l);
      assert.equal(chessLessonSettingsError({ [CHESS_LEVEL_KEY]: l }), null);
    }
    for (const bad of [0, 6, 2.5, '3']) {
      assert.equal(lessonChessLevel({ extra: { [CHESS_LEVEL_KEY]: bad } }), 3);
      assert.match(chessLessonSettingsError({ [CHESS_LEVEL_KEY]: bad }) ?? '', /từ 1 đến 5/);
    }
  });

  it('the report\'s name, and no "Đấu với bạn" for a Cờ vua lesson', () => {
    assert.equal(soloGameName('chess'), 'Cờ vua');
    assert.equal(soloReportLabel([{ game: 'chess', attempts: 2 }]), 'Chơi một mình · Cờ vua (2 lượt)');
    assert.equal(buildDuelRoomHref('l1', 'chess', 'api'), null);
    assert.equal(buildDuelRoomHref('l1', 'covua', 'api'), null);
  });

  it('Giao bài: minutes and level only for covua, the note, G15 (16 px, 44 px, no banned classes)', () => {
    assert.equal(CHESS_LESSON_NOTE, 'Cờ vua: mỗi lượt có một câu hỏi; trả lời sai thì mất lượt.');
    const src = readFileSync('src/components/flashcard/home-practice/AssignLessonView.tsx', 'utf8');
    const start = src.indexOf("{gameId === 'covua' && (");
    assert.ok(start > 0);
    const block = src.slice(start, src.indexOf('data-chess-lesson-settings') + 2000);
    assert.match(block, /\{CHESS_LESSON_NOTE\}/);
    assert.equal((block.match(/<select/g) ?? []).length, 2);
    for (const m of block.matchAll(/<select[\s\S]*?className="([^"]*)"/g)) {
      assert.match(m[1], /min-h-\[44px\]/);
      assert.match(m[1], /text-base/);
    }
    assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
    assert.match(src, /\.\.\.\(gameId === 'covua' \? \{ settings: \{ roundSize: 6, direction: 'en-vi' as const, extra: \{ \[CHESS_MINUTES_KEY\]: chessMinutes, \[CHESS_LEVEL_KEY\]: chessLevel \} as Record<string, number> \} \} : \{\}\),/);
  });
});
