import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BOSS_MODE, GAME_MODE_IDS, GameMode, SCENARIO_IDS, demoBattleId, fallbackPayload } from '../src/engine';
import { GAME_FLAGS, gamesOn, gamesOnFor, isGameOn, playableGame, playableMatchGame, withPlayableGame } from '../src/config/gameFlags';
import { battleFromRow, demoLoadedBattle, type LoadedBattle } from '../src/server/battles';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';

// Plan change (owner, 04/12/2026): Hành trình khủng long, Phiêu lưu cổng không gian, Sinh Tồn Sông
// Nước and Nhiệm vụ Trại Hè are dropped. They are switched off by flag (their code stays) and nothing
// leads to them; a battle, a demo link or a class room that still names one plays as the classic
// Boss battle, without an error.

const DROPPED: GameMode[] = [GameMode.DINO_JOURNEY, GameMode.MULTIVERSE_PORTAL_RPG, GameMode.RIVER_SURVIVAL, GameMode.SUMMER_CAMP_QUESTS];
const ON: GameMode[] = [GameMode.KAYAK_RUSH_3D, GameMode.RIVER_FISHING];

test('the four dropped games are off; Đua thuyền and Câu cá stay on', () => {
  for (const g of DROPPED) assert.equal(isGameOn(g), false, g);
  for (const g of ON) assert.equal(isGameOn(g), true, g);
  assert.equal(Object.keys(GAME_FLAGS).length, GAME_MODE_IDS.length, 'every game has a flag');
});

test('no entry: the student page, the home page and the Game Studio only offer games that are on', () => {
  // StudentHome and Landing list gamesOn() / isGameOn; the Studio's world picker lists gamesOnFor().
  assert.deepEqual(gamesOn().sort(), [...ON].sort());
  for (const sc of SCENARIO_IDS) for (const g of gamesOnFor(sc)) assert.ok(!DROPPED.includes(g), `${sc}: ${g}`);
  // The Studio's default world (DEFAULT_BOSS_MODE is the portal game) falls back to the classic Boss battle.
  assert.equal(playableGame(DEFAULT_BOSS_MODE), null);
  // Story scenarios and class rooms read the game as text.
  for (const g of DROPPED) assert.equal(playableMatchGame(g), null);
  for (const g of ON) assert.equal(playableMatchGame(g), g);
  assert.equal(playableMatchGame('nonsense'), null);
  assert.equal(playableMatchGame(null), null);
});

test('a saved battle of a dropped game loads as the classic Boss battle, questions untouched', () => {
  for (const g of DROPPED) {
    const row = {
      id: '11111111-1111-4111-8111-111111111111',
      raw_input: 'Thì hiện tại đơn',
      questions: fallbackPayload(2, 'old').questions,
      config: { scenario: g === GameMode.RIVER_SURVIVAL ? 'in_class' : 'homework', gameMode: g, scenarioKey: 'old-01', classCode: 'LOP5A', themes: ['minecraft'] },
    };
    const b = battleFromRow(row);
    assert.equal(b.config.gameMode, undefined, g);
    assert.equal(b.config.scenarioKey, undefined, `${g}: its story goes with it`);
    assert.equal(b.questions.length, 2);
    assert.equal(b.config.classCode, 'LOP5A');
  }
  // A game that is on keeps its world and story.
  const fishing = battleFromRow({ id: 'x', questions: fallbackPayload(2, 'f').questions, config: { scenario: 'homework', gameMode: 'river_fishing', scenarioKey: 'fish-01' } });
  assert.equal(fishing.config.gameMode, GameMode.RIVER_FISHING);
  assert.equal(fishing.config.scenarioKey, 'fish-01');
});

test('demo links: a dropped game\'s demo and the old plain "demo" open the classic Boss battle', () => {
  for (const g of DROPPED) {
    const d = demoLoadedBattle(demoBattleId(g));
    assert.equal(d.config.gameMode, undefined, g);
    assert.equal(d.config.scenarioKey, undefined);
    assert.ok(d.questions.length >= 2);
  }
  assert.equal(demoLoadedBattle('demo').config.gameMode, undefined, 'plain "demo" defaulted to the portal game');
  assert.equal(demoLoadedBattle(demoBattleId(GameMode.RIVER_FISHING)).config.gameMode, GameMode.RIVER_FISHING);
  assert.equal(demoLoadedBattle(demoBattleId(GameMode.KAYAK_RUSH_3D)).config.gameMode, GameMode.KAYAK_RUSH_3D);
});

test('withPlayableGame: same object when nothing to take out', () => {
  const on = { gameMode: GameMode.RIVER_FISHING, scenarioKey: 'fish-01', level: 3 };
  assert.equal(withPlayableGame(on), on);
  const none = { scenarioKey: 'x' };
  assert.equal(withPlayableGame(none), none);
  assert.deepEqual(withPlayableGame({ gameMode: GameMode.DINO_JOURNEY, scenarioKey: 'dino-01', level: 2 }), { gameMode: undefined, scenarioKey: undefined, level: 2 });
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

const survivalBattle = { id: 'b1', code: 'ABC123', tutorId: 't1', config: { scenario: 'in_class', gameMode: GameMode.RIVER_SURVIVAL, scenarioKey: 'surv-01', level: 3, classCode: 'LOP5A' } } as unknown as LoadedBattle;

test('class room: opening one for a battle that still names a dropped game gives a classic Boss room', async () => {
  const { svc, student } = room(new MemoryMatchStore(), survivalBattle);
  const { view } = await svc.create('t1', 'b1');
  assert.equal(view.game, null);
  for (let i = 0; i < 8; i++) await svc.join(student(i));
  const started = await svc.control('t1', view.id, 'start');
  assert.equal(started.view.status, 'running');
  assert.equal(started.view.survival ?? null, null, 'no chase rules');
  const me = await svc.state('tok-0');
  assert.ok(me.view, 'a student sees the room');
});

test('class room opened before the drop: it still opens, joins and runs, as a classic Boss room', async () => {
  const store = new MemoryMatchStore();
  // The room was opened while the game was on…
  GAME_FLAGS.river_survival = true;
  try {
    const before = room(store, survivalBattle);
    const { view } = await before.svc.create('t1', 'b1');
    assert.equal(view.game, GameMode.RIVER_SURVIVAL);
  } finally {
    GAME_FLAGS.river_survival = false;
  }
  // …and is used after: same room, no Sinh Tồn rules (no escaper / pursuer teams, no chase state).
  const after = room(store, survivalBattle);
  const again = await after.svc.create('t1', 'b1');
  assert.equal(again.view.game, null);
  for (let i = 0; i < 8; i++) await after.svc.join(after.student(i));
  const started = await after.svc.control('t1', again.view.id, 'start');
  assert.equal(started.view.status, 'running');
  assert.equal(started.view.survival ?? null, null);
  const teams = new Set((await store.players(again.view.id)).map((p) => p.team));
  assert.ok(!teams.has('escapers') && !teams.has('pursuers'), JSON.stringify([...teams]));
  // Answers still count for the room (the scoring itself is not touched).
  const tick = await after.svc.onAnswer('sess-1', { correct: true, stars: 3 });
  assert.notEqual(tick, undefined);
});
