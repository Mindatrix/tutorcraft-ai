import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_MODE_IDS, GameMode, REMOVED_GAMES, demoBattleId, demoGameOf, demoModeOf, fallbackPayload, isDemoBattleId, isGameMode, isRemovedGame, normalizeConfig, resolveGameMode } from '../src/engine';
import { GAME_FLAGS, gamesOn, isGameOn, playableMatchGame, withPlayableGame } from '../src/config/gameFlags';
import { choiceOf } from '../src/config/playChoices';
import { battleFromRow, demoLoadedBattle, type LoadedBattle } from '../src/server/battles';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';

// Owner, 04/12/2026: Hành trình khủng long, Phiêu lưu cổng không gian, Sinh Tồn Sông Nước and Nhiệm
// vụ Trại Hè were dropped (switched off). Owner, 06/12/2026: their code is deleted. A battle, a demo
// link, a Studio draft or a class room that still names one must open, without an error, as
// "Làm bài thường" (a class room: a room without a game). Questions and scoring are untouched.

const REMOVED = ['dino_journey', 'multiverse_portal', 'river_survival', 'summer_camp'];
// Leo núi was added on 07/12/2026 (owner), Kéo co and Đại chiến Boss on 09/12/2026.
const ON: GameMode[] = [GameMode.KAYAK_RUSH_3D, GameMode.RIVER_FISHING, GameMode.MOUNTAIN_CLIMB, GameMode.TUG_OF_WAR, GameMode.BOSS_RAID];

test('only Đua thuyền, Câu cá, Leo núi, Kéo co and Đại chiến Boss are games now; the 4 deleted names are known, not games', () => {
  assert.deepEqual([...REMOVED_GAMES].sort(), REMOVED);
  assert.deepEqual([...GAME_MODE_IDS].sort(), [...ON, GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM, GameMode.CHESS].sort());
  assert.deepEqual(Object.keys(GAME_FLAGS).sort(), [...ON, GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM, GameMode.CHESS].sort());
  assert.deepEqual(gamesOn().sort(), [...ON, GameMode.WORD_ARENA, GameMode.BANH_MI_SHOP, GameMode.FIELD_CLAIM, GameMode.CHESS].sort(), 'Võ Đài, Bánh Mì, Chiếm Ô and Cờ vua on since 01/01/2027');
  for (const g of REMOVED) {
    assert.equal(isRemovedGame(g), true, g);
    assert.equal(isGameMode(g), false, g);
    assert.equal(isGameOn(g as GameMode), false, g);
    assert.equal(playableMatchGame(g), null, g);
  }
  for (const g of ON) assert.equal(isRemovedGame(g), false, g);
  // Names from storage are read as data, never as keys of an object's prototype.
  for (const odd of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '', null, undefined, 7]) {
    assert.equal(isGameMode(odd), false, String(odd));
    assert.equal(isRemovedGame(odd), false, String(odd));
    assert.equal(playableMatchGame(odd as string), null, String(odd));
  }
});

test('normalizeConfig: a deleted game becomes "Làm bài thường", without its world and story', () => {
  for (const g of REMOVED) {
    for (const scenario of ['homework', 'in_class']) {
      const c = normalizeConfig({ scenario, mode: 'gamified', gameMode: g, scenarioKey: 'old-01', level: 4, durationMinutes: 15 });
      assert.equal(c.mode, 'standard', `${g} ${scenario}`);
      assert.equal(c.gameMode, undefined);
      assert.equal(c.scenarioKey, undefined);
      assert.equal(c.scenario, scenario, 'Ở nhà / Trên lớp is kept');
      assert.equal(c.level, 4, 'the rest of the settings is kept');
      assert.equal(c.durationMinutes, 15);
      assert.equal(resolveGameMode(c), null);
    }
  }
  // Boat Race always plays Đua thuyền, whatever an old gameMode said.
  const boat = normalizeConfig({ scenario: 'boat_race', mode: 'gamified', gameMode: 'river_survival' });
  assert.equal(boat.mode, 'gamified');
  assert.equal(boat.gameMode, GameMode.KAYAK_RUSH_3D);
  // The games that are on, the Boss battle and "Làm bài thường" are untouched.
  const fishing = normalizeConfig({ scenario: 'homework', mode: 'gamified', gameMode: 'river_fishing', scenarioKey: 'fish-01' });
  assert.deepEqual([fishing.mode, fishing.gameMode, fishing.scenarioKey], ['gamified', GameMode.RIVER_FISHING, 'fish-01']);
  const boss = normalizeConfig({ scenario: 'in_class', mode: 'gamified' });
  assert.deepEqual([boss.mode, boss.gameMode], ['gamified', undefined]);
  assert.equal(normalizeConfig({ scenario: 'homework', mode: 'standard' }).mode, 'standard');
  // An unknown game (not one of the 4) is not a game either: the Boss battle, as before.
  const unknown = normalizeConfig({ scenario: 'homework', mode: 'gamified', gameMode: 'checkers' });
  assert.deepEqual([unknown.mode, unknown.gameMode], ['gamified', undefined]);
});

const oldRow = (g: string, scenario = 'homework') => ({
  id: '11111111-1111-4111-8111-111111111111',
  raw_input: 'Thì hiện tại đơn',
  questions: fallbackPayload(4, 'old').questions,
  tutor_id: 't1',
  config: { scenario, mode: 'gamified', gameMode: g, scenarioKey: 'old-01', classCode: 'LOP5A', themes: ['minecraft'], level: 3 },
});

test('a saved battle of a deleted game loads as "Làm bài thường", questions untouched', () => {
  for (const g of REMOVED) {
    const b = battleFromRow(oldRow(g, g === 'river_survival' ? 'in_class' : 'homework'));
    assert.equal(b.config.mode, 'standard', g);
    assert.equal(b.config.gameMode, undefined, g);
    assert.equal(b.config.scenarioKey, undefined, `${g}: its story goes with it`);
    assert.equal(b.questions.length, 4);
    assert.equal(b.config.classCode, 'LOP5A');
    assert.equal(b.tutorId, 't1');
    assert.deepEqual(choiceOf(b.config), { choice: 'standard', place: b.config.scenario === 'in_class' ? 'in_class' : 'homework' }, 'the Studio shows it as Làm bài thường');
  }
  const fishing = battleFromRow({ id: 'x', questions: fallbackPayload(2, 'f').questions, config: { scenario: 'homework', gameMode: 'river_fishing', scenarioKey: 'fish-01' } });
  assert.equal(fishing.config.mode, 'gamified');
  assert.equal(fishing.config.gameMode, GameMode.RIVER_FISHING);
  assert.equal(fishing.config.scenarioKey, 'fish-01');
});

test('a student opens an old battle of a deleted game: a session starts and is scored, no crash', async () => {
  for (const g of REMOVED) {
    const b = battleFromRow(oldRow(g));
    const store = new MemorySessionStore();
    const svc = createSessionService({
      loadBattle: async (id) => (id === b.id ? b : null),
      storeFor: () => store,
      persistResult: async () => true,
      classSchedule: async () => null,
      now: () => 60_000_000,
    });
    // The page asks for the cast flow when it thinks a game is on: a battle without a game ignores it.
    const { token, view } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: `k-${g}`, castFlow: true });
    assert.ok(view.question, `${g}: a question is served at once`);
    assert.equal(view.cast, undefined);
    const r = await svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: 0 });
    assert.ok(r.view, `${g}: the answer is scored`);
  }
});

test('demo links: "demo-<deleted game>" still opens, as "Làm bài thường"; plain "demo" is the Boss battle', () => {
  for (const g of REMOVED) {
    const id = `demo-${g}`;
    assert.equal(isDemoBattleId(id), true, id);
    assert.equal(demoGameOf(id), null, id);
    assert.equal(demoModeOf(id), 'standard', id);
    const d = demoLoadedBattle(id);
    assert.equal(d.id, id);
    assert.equal(d.config.mode, 'standard', id);
    assert.equal(d.config.gameMode, undefined, id);
    assert.equal(d.config.scenarioKey, undefined, id);
    assert.ok(d.questions.length >= 2);
  }
  const plain = demoLoadedBattle('demo');
  assert.equal(plain.config.mode, 'gamified');
  assert.equal(plain.config.gameMode, undefined, 'plain "demo" is the classic Boss battle');
  for (const g of ON) {
    const d = demoLoadedBattle(demoBattleId(g));
    assert.equal(d.config.gameMode, g);
    assert.equal(d.config.mode, 'gamified');
  }
  for (const bad of ['demo-checkers', 'demo-constructor', 'demo-__proto__']) assert.equal(isDemoBattleId(bad), false, bad);
});

test('withPlayableGame: the same object when there is nothing to take out', () => {
  const on = { gameMode: GameMode.RIVER_FISHING, scenarioKey: 'fish-01', level: 3 };
  assert.equal(withPlayableGame(on), on);
  const none = { scenarioKey: 'x' };
  assert.equal(withPlayableGame(none), none);
  assert.deepEqual(withPlayableGame({ gameMode: 'dino_journey' as GameMode, scenarioKey: 'dino-01', level: 2 }), { gameMode: undefined, scenarioKey: undefined, level: 2 });
});

function room(store: MemoryMatchStore, battle: LoadedBattle) {
  const sessions = new Map<string, StudentSession>();
  const svc = createMatchService({
    store,
    broadcaster: new MemoryBroadcaster(),
    now: () => 10_000_000,
    loadBattle: async (id) => (id === battle.id ? battle : null),
    session: async (token) => {
      const s = sessions.get(String(token));
      if (!s) throw new MatchError(401, 'bad token');
      return s;
    },
    scenario: async () => ({ tags: [], species: [] }),
  });
  const student = (i: number) => {
    const token = `tok-${i}`;
    sessions.set(token, { id: `sess-${i}`, battleId: battle.id, studentKey: `dev${i}`, nickname: `Em ${i}`, avatar: '🐣' });
    return token;
  };
  return { svc, student };
}

const rawBattle = (game: string) => ({ id: 'b1', code: 'ABC123', tutorId: 't1', questions: fallbackPayload(4, 'r').questions, config: { scenario: 'in_class', gameMode: game, scenarioKey: 'old-01', level: 3, classCode: 'LOP5A' } }) as unknown as LoadedBattle;

test('class room: a battle that still names a deleted game opens a room without a game', async () => {
  for (const g of REMOVED) {
    // Not normalized on purpose (the loader normalizes; the room must not depend on it).
    const { svc, student } = room(new MemoryMatchStore(), rawBattle(g));
    const { view } = await svc.create('t1', 'b1');
    assert.equal(view.game, null, g);
    for (let i = 0; i < 4; i++) await svc.join(student(i));
    const started = await svc.control('t1', view.id, 'start');
    assert.equal(started.view.status, 'running', g);
    assert.ok((await svc.state('tok-0')).view, `${g}: a student sees the room`);
  }
});

test('class room saved with a deleted game (before 06/12): it opens, joins, runs and ends without that game', async () => {
  for (const g of REMOVED) {
    const store = new MemoryMatchStore();
    const { svc, student } = room(store, rawBattle('river_fishing'));
    const { view } = await svc.create('t1', 'b1');
    // The database row still says the old game.
    const row = store.matches.get(view.id)!;
    row.game = g as GameMode;
    const again = await svc.create('t1', 'b1');
    assert.equal(again.view.id, view.id, 'the same room');
    assert.equal(again.view.game, null, g);
    for (let i = 0; i < 4; i++) await svc.join(student(i));
    const started = await svc.control('t1', view.id, 'start');
    assert.equal(started.view.status, 'running');
    assert.equal(started.view.game, null);
    // Answers still count for the room (the scoring itself is not touched).
    assert.notEqual(await svc.onAnswer('sess-1', { correct: true, stars: 3 }), undefined);
    const ended = await svc.control('t1', view.id, 'end');
    assert.equal(ended.view.status, 'ended', g);
    assert.equal(ended.view.result?.kind, 'class');
  }
});
