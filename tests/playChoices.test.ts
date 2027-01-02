import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { GameMode } from '../src/engine';
import { PLAY_CHOICES, PLAY_PLACES, choiceOf, playChoicesOn, settingsFor, type PlayChoiceId } from '../src/config/playChoices';
import { battleFromRow } from '../src/server/battles';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';

// Cleanup of 05/12/2026 (owner):
//  - Game Studio step 1 is ONE choice (Đua thuyền, Câu cá, Đấu Boss, Làm bài thường) plus "Ở nhà /
//    Trên lớp" for the last three; it is stored in the same fields as before;
//  - Đột kích tổ đội (coop_raid) is gone: a battle saved with it opens as in_class;
//  - "Bối cảnh game" is gone: one theme is left, and a battle saved with another still opens.

test('play choices: the nine games and Làm bài thường, in order, all on (Đấu Boss no longer offered, 01/01/2027)', () => {
  assert.deepEqual(PLAY_CHOICES.map((c) => c.id), ['kayak', 'fishing', 'climb', 'tug', 'raid', 'arena', 'banhmi', 'chiemo', 'covua', 'standard']);
  assert.deepEqual(playChoicesOn().map((c) => c.id), ['kayak', 'fishing', 'climb', 'tug', 'raid', 'arena', 'banhmi', 'chiemo', 'covua', 'standard'], 'Võ Đài, Bánh Mì, Chiếm Ô and Cờ vua on since 01/01/2027');
  assert.deepEqual(PLAY_PLACES.map((p) => p.id), ['homework', 'in_class']);
});

test('play choices: each choice is saved as scenario + mode + gameMode', () => {
  assert.deepEqual(settingsFor('kayak', 'in_class'), { scenario: 'boat_race', mode: 'gamified', gameMode: GameMode.KAYAK_RUSH_3D }, 'Đua thuyền does not ask the place');
  assert.deepEqual(settingsFor('fishing', 'homework'), { scenario: 'homework', mode: 'gamified', gameMode: GameMode.RIVER_FISHING });
  assert.deepEqual(settingsFor('tug', 'homework'), { scenario: 'homework', mode: 'gamified', gameMode: GameMode.TUG_OF_WAR });
  assert.deepEqual(settingsFor('tug', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: GameMode.TUG_OF_WAR });
  assert.deepEqual(choiceOf({ scenario: 'in_class', mode: 'gamified', gameMode: GameMode.TUG_OF_WAR }), { choice: 'tug', place: 'in_class' });
  assert.deepEqual(settingsFor('raid', 'homework'), { scenario: 'homework', mode: 'gamified', gameMode: GameMode.BOSS_RAID });
  assert.deepEqual(settingsFor('raid', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: GameMode.BOSS_RAID });
  assert.deepEqual(choiceOf({ scenario: 'in_class', mode: 'gamified', gameMode: GameMode.BOSS_RAID }), { choice: 'raid', place: 'in_class' });
  assert.deepEqual(settingsFor('fishing', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: GameMode.RIVER_FISHING });
  assert.deepEqual(settingsFor('boss', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: null });
  assert.deepEqual(settingsFor('standard', 'homework'), { scenario: 'homework', mode: 'standard', gameMode: null });
});

test('play choices: saved settings read back as the same choice and place', () => {
  // Đấu Boss is not read back as itself any more (01/01/2027): see tests/bo-dau-boss.test.ts.
  const ids: PlayChoiceId[] = ['kayak', 'fishing', 'raid', 'standard'];
  for (const choice of ids) {
    for (const place of ['homework', 'in_class'] as const) {
      const back = choiceOf(settingsFor(choice, place));
      assert.equal(back.choice, choice, `${choice}/${place}`);
      if (choice !== 'kayak') assert.equal(back.place, place, `${choice}/${place}`);
    }
  }
  // And through normalizeConfig, as a saved battle is read.
  for (const choice of ids) {
    const cfg = E.normalizeConfig({ ...settingsFor(choice, 'in_class'), gameMode: settingsFor(choice, 'in_class').gameMode ?? undefined });
    assert.equal(choiceOf(cfg).choice, choice, choice);
  }
});

test('play choices: old battles read as the closest choice', () => {
  assert.deepEqual(choiceOf({ scenario: 'coop_raid', mode: 'gamified' }), { choice: 'raid', place: 'in_class' }, 'no game: the default game, not Đấu Boss (01/01/2027)');
  assert.deepEqual(choiceOf({ scenario: 'coop_raid', mode: 'standard' }), { choice: 'standard', place: 'in_class' });
  // A deleted game (06/12/2026) plays as "Làm bài thường", so it reads as that, in its place.
  assert.deepEqual(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: 'dino_journey' }), { choice: 'standard', place: 'homework' });
  assert.deepEqual(choiceOf({ scenario: 'in_class', mode: 'gamified', gameMode: 'river_survival' }), { choice: 'standard', place: 'in_class' });
  assert.equal(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: 'summer_camp' }).choice, 'standard');
  assert.equal(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: 'multiverse_portal' }).choice, 'standard');
  // Standard mode wins over a game left in the saved data.
  assert.equal(choiceOf({ scenario: 'homework', mode: 'standard', gameMode: GameMode.RIVER_FISHING }).choice, 'standard');
});

test('coop_raid is gone: not a scenario any more, an old value reads as in_class', () => {
  assert.equal(E.isScenarioId('coop_raid'), false);
  assert.ok(!E.SCENARIO_IDS.includes('coop_raid' as E.ScenarioId));
  assert.equal(E.normalizeScenario('coop_raid'), 'in_class');
  assert.equal(E.normalizeScenario('boat_race'), 'boat_race');
  assert.equal(E.normalizeScenario('toString'), 'homework', 'no prototype key');
  assert.equal(E.normalizeScenario(undefined), 'homework');

  const old = E.normalizeConfig({ scenario: 'coop_raid', examType: 'group', teamSize: 4, mode: 'gamified', durationMinutes: 10, level: 3 });
  const now = E.normalizeConfig({ scenario: 'in_class', mode: 'gamified', durationMinutes: 10, level: 3 });
  assert.equal(old.scenario, 'in_class');
  assert.equal(old.examType, 'individual');
  assert.deepEqual(E.computeScaling(old, 7), E.computeScaling(now, 7), 'the boss is as strong as in_class');
});

test('old themes: any saved theme reads as the one theme left', () => {
  assert.deepEqual(E.THEME_IDS, ['rpg_classic']);
  for (const themes of [['minecraft'], ['genshin', 'pokemon'], ['survival'], [], undefined, 'x']) {
    assert.deepEqual(E.normalizeThemes(themes), ['rpg_classic'], JSON.stringify(themes));
  }
  assert.equal(E.themeForQuestion(['minecraft' as E.ThemeId], 3).id, 'rpg_classic');
  assert.equal(E.isThemeId('constructor'), false);
});

test('an old coop_raid battle with an old theme opens as in_class and can be played', async () => {
  const b = battleFromRow({
    id: 'old-raid',
    raw_input: 'old',
    questions: E.fallbackPayload(3, 'raid').questions,
    config: { scenario: 'coop_raid', themes: ['minecraft'], examType: 'group', teamSize: 4, mode: 'gamified', classCode: 'L5A' },
  });
  assert.equal(b.config.scenario, 'in_class');
  assert.deepEqual(b.config.themes, ['rpg_classic']);
  assert.equal(b.config.examType, 'individual');
  assert.equal(b.config.gameMode, undefined);

  const store = new MemorySessionStore();
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => true,
    classSchedule: async () => null,
    now: () => 1_000_000,
  });
  const { token, view } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
  assert.ok((await svc.student(token)).id);
  assert.ok(view, 'the session starts');
  assert.ok((await svc.current(token)), 'and serves its state');
});
