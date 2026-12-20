import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_MODES,
  GAME_MODE_IDS,
  GameMode,
  isGameMode,
  modesForScenario,
  normalizeConfig,
  normalizeGameMode,
  resolveGameMode,
} from '../src/engine';

test('GameMode enum: Đua thuyền, Câu cá, Leo núi (07/12/2026), Kéo co and Đại chiến Boss (09/12/2026); old and deleted modes are gone', () => {
  assert.deepEqual(Object.keys(GameMode), ['KAYAK_RUSH_3D', 'RIVER_FISHING', 'MOUNTAIN_CLIMB', 'TUG_OF_WAR', 'BOSS_RAID', 'WORD_ARENA', 'BANH_MI_SHOP', 'FIELD_CLAIM', 'CHESS']);
  assert.equal(GAME_MODE_IDS.length, 9);
  const replaced = ['COSMIC_CARD_BATTLER', 'DINO_ISLAND_RUN_2D', 'AI_AGENT_WORLD_3D', 'cosmic_card', 'dino_island', 'ai_agent_world'];
  // Deleted on 06/12/2026 (owner): tests/droppedGames.test.ts checks their old battles still open.
  replaced.push('MULTIVERSE_PORTAL_RPG', 'SUMMER_CAMP_QUESTS', 'RIVER_SURVIVAL', 'DINO_JOURNEY', 'multiverse_portal', 'summer_camp', 'river_survival', 'dino_journey');
  for (const old of ['WASTELAND', 'DUNGEON', 'MAGIC_TOWER', 'wasteland_survival', 'dungeon_labyrinth', 'magic_tower', ...replaced]) {
    assert.equal(isGameMode(old), false, old);
    assert.equal(old in GameMode, false, old);
  }
  for (const id of GAME_MODE_IDS) assert.equal(GameMode[GAME_MODES[id].key], id);
});

test('Kayak Rush is the Boat Race world; Câu cá, Leo núi, Kéo co and Đại chiến Boss run at home and in class', () => {
  assert.deepEqual(modesForScenario('boat_race'), [GameMode.KAYAK_RUSH_3D]);
  assert.deepEqual(modesForScenario('homework'), [GameMode.RIVER_FISHING, GameMode.MOUNTAIN_CLIMB, GameMode.TUG_OF_WAR, GameMode.BOSS_RAID, GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM, GameMode.CHESS]);
  assert.deepEqual(modesForScenario('in_class'), [GameMode.RIVER_FISHING, GameMode.MOUNTAIN_CLIMB, GameMode.TUG_OF_WAR, GameMode.BOSS_RAID, GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM, GameMode.CHESS]);
  assert.equal(normalizeGameMode('river_fishing', 'boat_race'), GameMode.KAYAK_RUSH_3D);
  assert.equal(normalizeGameMode('kayak_rush', 'homework'), undefined, 'kayak needs the race engine');
  assert.equal(normalizeGameMode('river_fishing', 'in_class'), GameMode.RIVER_FISHING);
  assert.equal(normalizeGameMode('nope', 'homework'), undefined);
  assert.equal(normalizeGameMode('summer_camp', 'in_class'), undefined, 'deleted 06/12/2026');
  // Battles saved with a replaced world fall back to the classic 2D canvas.
  assert.equal(normalizeGameMode('cosmic_card', 'in_class'), undefined);
});

test('normalizeConfig keeps a valid world and drops anything else (visual only)', () => {
  assert.equal(normalizeConfig({ scenario: 'homework', gameMode: 'river_fishing' }).gameMode, 'river_fishing');
  // An old coop_raid battle reads as in_class (05/12/2026), its world kept when in_class runs it.
  assert.equal(normalizeConfig({ scenario: 'coop_raid', gameMode: 'river_fishing' }).gameMode, 'river_fishing');
  assert.equal(normalizeConfig({ scenario: 'homework', gameMode: 'ai_agent_world' }).gameMode, undefined);
  assert.equal(normalizeConfig({ scenario: 'homework', gameMode: '<script>' }).gameMode, undefined);
  assert.equal(normalizeConfig({ scenario: 'boat_race' }).gameMode, 'kayak_rush');
  // Battles saved before game worlds keep the classic 2D canvas.
  assert.equal(resolveGameMode(normalizeConfig({ scenario: 'coop_raid' })), null);
  // A world never changes scoring: same scaling inputs with or without it.
  const a = normalizeConfig({ scenario: 'in_class', durationMinutes: 12, gameMode: 'river_fishing' });
  const b = normalizeConfig({ scenario: 'in_class', durationMinutes: 12 });
  assert.deepEqual({ ...a, gameMode: undefined }, b);
});

test('every world has Vietnamese copy, a HUD and either a screenshot or a pending flag', () => {
  for (const id of GAME_MODE_IDS) {
    const m = GAME_MODES[id];
    assert.ok(m.nameVi && m.blurb && m.hud.boss && m.hud.hero && m.promptHint, id);
    assert.ok(m.preview === null || m.preview.startsWith('/modes/'), id);
  }
  assert.equal(GAME_MODES.river_fishing.name, 'River Fishing Challenge');
});
