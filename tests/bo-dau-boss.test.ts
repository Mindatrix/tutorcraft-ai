import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { GameMode } from '../src/engine';
import { CLASSIC_BOSS_CHOICE, PLAY_CHOICES, choiceOf, defaultPlayChoice, playChoice, playChoicesOn, settingsFor } from '../src/config/playChoices';
import { LESSON_GAME_OPTIONS, getLessonGameLabel } from '../src/components/flashcard/home-practice/lesson-draft';
import { normalizeLessonGame } from '../src/server/lessons';
import { battleFromRow } from '../src/server/battles';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';

// Bỏ ô "Đấu Boss" (Đạt, 01/01/2027): the classic Boss battle (no gameMode, gamified) is no longer
// offered anywhere a tutor picks a game (the Studio, its preview, "Giao bài"), and nothing falls
// back to it: a new battle starts on one of the nine games, an old draft or a switched-off game
// reads as the default game. A battle already made with Đấu Boss still opens and plays.

const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');

test('Đấu Boss is not offered: nine games and Làm bài thường', () => {
  assert.ok(!PLAY_CHOICES.some((c) => c.id === 'boss' || c.name === 'Đấu Boss'));
  assert.ok(!playChoicesOn().some((c) => c.id === 'boss'));
  assert.equal(PLAY_CHOICES.filter((c) => c.game).length, 9);
  assert.ok(PLAY_CHOICES.some((c) => c.id === 'standard' && c.mode === 'standard'), 'Làm bài thường stays');
  assert.ok(PLAY_CHOICES.some((c) => c.id === 'raid' && c.game === GameMode.BOSS_RAID), 'Đại chiến Boss stays');
});

test('the default is a game: Đại chiến Boss, ở nhà', () => {
  assert.equal(defaultPlayChoice(), 'raid');
  assert.ok(playChoice(defaultPlayChoice()).game, 'one of the nine games');
  const studio = src('src/components/studio/LessonStep.tsx');
  assert.match(studio, /\.\.\.settingsFor\(defaultPlayChoice\(\), 'homework'\),\n\};/, 'DEFAULT_SETTINGS');
  assert.doesNotMatch(studio, /\n  gameMode: null,\n\};/);
});

test('nothing reads back as Đấu Boss: old drafts and off games give the default game, in their place', () => {
  for (const place of ['homework', 'in_class'] as const) {
    assert.deepEqual(choiceOf({ scenario: place, mode: 'gamified' }), { choice: 'raid', place });
    assert.deepEqual(choiceOf({ scenario: place, mode: 'gamified', gameMode: null }), { choice: 'raid', place });
    assert.deepEqual(choiceOf(settingsFor('boss', place)), { choice: 'raid', place }, 'a draft saved as Đấu Boss');
    assert.deepEqual(choiceOf(E.normalizeConfig({ scenario: place, mode: 'gamified' })), { choice: 'raid', place });
  }
  assert.deepEqual(choiceOf({ scenario: 'coop_raid', mode: 'gamified' }), { choice: 'raid', place: 'in_class' });
  assert.notEqual(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: 'not_a_game' }).choice, 'boss');
  // Làm bài thường still reads as itself.
  assert.deepEqual(choiceOf({ scenario: 'in_class', mode: 'standard' }), { choice: 'standard', place: 'in_class' });
});

test('the old choice is kept only to read old battles: same fields as before', () => {
  assert.equal(CLASSIC_BOSS_CHOICE.id, 'boss');
  assert.equal(playChoice('boss'), CLASSIC_BOSS_CHOICE);
  assert.deepEqual(settingsFor('boss', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: null });
});

test('"Giao bài": no "Đấu Boss"; the same id says what it always played (Đại chiến Boss)', () => {
  assert.ok(!LESSON_GAME_OPTIONS.some((g) => (g.label as string) === 'Đấu Boss'));
  assert.equal(getLessonGameLabel('boss'), 'Đại chiến Boss');
  // A lesson read back carries the stored id (01/01/2027): its name shows, never the code.
  assert.equal(getLessonGameLabel('boss_raid'), 'Đại chiến Boss');
  assert.equal(getLessonGameLabel('river_fishing'), 'Câu cá');
  assert.equal(getLessonGameLabel('mountain_climb'), 'Leo núi');
  assert.equal(getLessonGameLabel('kayak_rush'), 'Đua thuyền');
  assert.equal(getLessonGameLabel('tug_of_war'), 'Kéo co');
  assert.equal(getLessonGameLabel('practice'), 'Luyện tập (Flashcard)');
  assert.equal(getLessonGameLabel('summer_camp'), 'Trò chơi', 'a removed game: no code either');
  for (const id of ['word_arena', 'banh_mi_shop', 'field_claim', 'chess']) assert.doesNotMatch(getLessonGameLabel(id), /_|^[a-z]+$/, id);
  assert.equal(normalizeLessonGame('boss', [GameMode.BOSS_RAID, 'practice']), GameMode.BOSS_RAID, 'stored as boss_raid, as before');
  for (const f of ['src/components/studio/PlayPicker.tsx', 'src/components/studio/LessonStep.tsx', 'src/components/studio/PreviewStep.tsx', 'src/components/flashcard/home-practice/AssignLessonView.tsx'])
    assert.doesNotMatch(src(f), /'Đấu Boss'|"Đấu Boss"|>Đấu Boss</, f);
});

test('a battle made with Đấu Boss still opens and plays (no gameMode, gamified)', async () => {
  const b = battleFromRow({ id: 'old-boss', raw_input: 'old', questions: E.fallbackPayload(3, 'x').questions, config: { scenario: 'homework', mode: 'gamified' } });
  assert.equal(b.config.gameMode, undefined);
  assert.equal(b.config.mode, 'gamified');
  const store = new MemorySessionStore();
  const svc = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => store, persistResult: async () => true, classSchedule: async () => null, now: () => 1_000_000 });
  const { token, view } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
  assert.ok(view, 'the session starts');
  assert.ok(await svc.current(token), 'and serves its state');
});
