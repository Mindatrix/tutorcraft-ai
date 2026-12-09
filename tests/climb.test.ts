import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { GAME_FLAGS, isGameOn } from '../src/config/gameFlags';
import { choiceOf, placeOpen, playChoicesOn, settingsFor } from '../src/config/playChoices';
import { climbLine } from '../src/components/games/climb/climbWords';

// Leo núi, round 1 (owner, 07/12/2026): a right answer climbs 1 step, from the 3rd right answer in a
// row 2 steps; a wrong answer or a timeout never drops the climber (no step, the run back to 0). The
// mountain is as tall as a climb with every answer right. Played alone, against the student's own
// best on this device. The rules run on the server with the score.

const Q = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, correct_idx: 1 }));
const right = (id: number) => ({ questionId: id, chosenIdx: 1 });
const wrong = (id: number) => ({ questionId: id, chosenIdx: 0 });
const late = (id: number) => ({ questionId: id, chosenIdx: -1 });

describe('Leo núi: the climbing rules', () => {
  it('1 step per right answer, 2 steps from the 3rd right in a row', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 9].map(E.climbGain), [0, 1, 1, 2, 2, 2]);
    const p = E.climbProgress(Q(5), [right(1), right(2), right(3), right(4), right(5)]);
    assert.equal(p.steps, 1 + 1 + 2 + 2 + 2);
    assert.equal(p.streak, 5);
    assert.equal(p.bestStreak, 5);
    assert.equal(p.lastGain, 2);
  });

  it('a wrong answer never drops the climber: no step, the run back to 0', () => {
    const before = E.climbProgress(Q(6), [right(1), right(2), right(3)]);
    assert.equal(before.steps, 4);
    const after = E.climbProgress(Q(6), [right(1), right(2), right(3), wrong(4)]);
    assert.equal(after.steps, 4, 'stays on the same step');
    assert.equal(after.streak, 0);
    assert.equal(after.lastGain, 0);
    assert.equal(after.lastTimeout, false);
    // Many wrong answers in a row: still never below the step reached.
    const many = E.climbProgress(Q(6), [right(1), right(2), wrong(3), wrong(4), wrong(5), wrong(6)]);
    assert.equal(many.steps, 2);
    // After the run is broken, a right answer climbs 1 step again (the 2-step bonus is earned again).
    const again = E.climbProgress(Q(6), [right(1), right(2), right(3), wrong(4), right(5), right(6)]);
    assert.equal(again.steps, 4 + 1 + 1);
    assert.equal(again.bestStreak, 3);
  });

  it('a timeout is a rest too, and is told apart from a wrong answer', () => {
    const p = E.climbProgress(Q(3), [right(1), late(2)]);
    assert.equal(p.steps, 1);
    assert.equal(p.streak, 0);
    assert.equal(p.lastTimeout, true);
    assert.equal(E.climbStep(p, true).lastTimeout, false);
  });

  it('each question counts once; unknown questions are ignored', () => {
    const p = E.climbProgress(Q(3), [right(1), right(1), right(1), { questionId: 99, chosenIdx: 1 }]);
    assert.equal(p.steps, 1);
    assert.equal(p.answered, 1);
  });

  it('graded formats count as right from the pass mark', () => {
    const qs = [{ id: 1, correct_idx: -1 }, { id: 2, correct_idx: -1 }];
    const p = E.climbProgress(qs, [{ questionId: 1, chosenIdx: 0, score: 0.9 }, { questionId: 2, chosenIdx: 0, score: 0.1 }]);
    assert.equal(p.steps, 1);
  });
});

describe('Leo núi: the mountain and the top', () => {
  it('the mountain is exactly as tall as a climb with every answer right', () => {
    for (let n = 0; n <= E.MAX_QUESTIONS; n += 1) {
      const all = E.climbProgress(Q(n), Q(n).map((q) => right(q.id)));
      assert.equal(E.mountainHeight(n), all.steps, `${n} questions`);
    }
    assert.deepEqual([1, 2, 3, 4, 10].map(E.mountainHeight), [1, 2, 4, 6, 18]);
  });

  it('the top only with every answer right; one miss stops short', () => {
    const n = 8;
    const all = E.climbOutcome(Q(n), Q(n).map((q) => right(q.id)));
    assert.equal(all.summit, true);
    assert.equal(all.steps, all.height);
    assert.equal(all.stationsReached, all.stations.length);
    for (let miss = 1; miss <= n; miss += 1) {
      const o = E.climbOutcome(Q(n), Q(n).map((q) => (q.id === miss ? wrong(q.id) : right(q.id))));
      assert.equal(o.summit, false, `miss at ${miss}`);
      assert.ok(o.steps < o.height);
    }
  });

  it('rest stations: a few, inside the trail, in order, for the picture only', () => {
    assert.deepEqual(E.climbStations(3), []);
    assert.equal(E.climbStations(6).length, 1);
    for (const n of [5, 10, 20, 45]) {
      const h = E.mountainHeight(n);
      const s = E.climbStations(h);
      assert.ok(s.length >= 1 && s.length <= 3, `${h}`);
      assert.ok(s.every((x, i) => x > 0 && x < h && (i === 0 || x > s[i - 1])), `${h}: ${s}`);
    }
    assert.equal(E.stationJustReached([5, 9, 14], 4, 6), 0);
    assert.equal(E.stationJustReached([5, 9, 14], 6, 7), -1);
    assert.equal(E.stationJustReached([5, 9, 14], 8, 10), 1);
  });
});

describe('Leo núi: the best climb on this device', () => {
  it('a new record only above the best so far', () => {
    assert.equal(E.isNewClimbBest(null, { steps: 0 }), false, 'no step: no record');
    assert.equal(E.isNewClimbBest(null, { steps: 3 }), true, 'first climb');
    assert.equal(E.isNewClimbBest({ steps: 5, summit: false }, { steps: 5 }), false, 'equal is not new');
    assert.equal(E.isNewClimbBest({ steps: 5, summit: false }, { steps: 6 }), true);
    assert.equal(E.isNewClimbBest({ steps: 5, summit: false }, { steps: 2 }), false);
  });

  it('the kept best never goes down, the top once reached stays reached', () => {
    assert.deepEqual(E.nextClimbBest(null, { steps: 4, summit: false }), { steps: 4, summit: false });
    assert.deepEqual(E.nextClimbBest({ steps: 9, summit: true }, { steps: 3, summit: false }), { steps: 9, summit: true });
    assert.deepEqual(E.nextClimbBest({ steps: 3, summit: false }, { steps: 7, summit: false }), { steps: 7, summit: false });
  });

  it('a stored best is read safely; one key per battle and code', () => {
    assert.deepEqual(E.readClimbBest({ steps: 7.6, summit: true }), { steps: 7, summit: true });
    for (const junk of [null, 'x', 7, {}, { steps: 'a' }, { steps: NaN }, []]) assert.equal(E.readClimbBest(junk), null, JSON.stringify(junk));
    assert.equal(E.readClimbBest({ steps: -3 })?.steps, 0);
    assert.notEqual(E.climbBestKey('b1', null), E.climbBestKey('b1', 2));
    assert.equal(E.climbBestKey('b1', null), E.climbBestKey('b1', 0));
  });

  it('the reveal line says where the climber is, never that they fell', () => {
    assert.match(climbLine('miss', 4, 10, 0), /vẫn ở bậc 4\/10, không bị rơi/);
    assert.match(climbLine('timeout', 4, 10, 0), /không bị rơi/);
    assert.match(climbLine('hit', 10, 10, 6), /đỉnh/);
    assert.match(climbLine('hit', 2, 10, 2), /leo 2 bậc/);
  });
});

describe('Leo núi: a real game, picked in the Studio', () => {
  it('is on, picked at home or in class (Trên lớp opened 09/12/2026)', () => {
    assert.equal(GAME_FLAGS.mountain_climb, true);
    assert.equal(isGameOn(E.GameMode.MOUNTAIN_CLIMB), true);
    assert.ok(playChoicesOn().some((c) => c.id === 'climb'));
    assert.equal(placeOpen('climb', 'homework'), true);
    assert.equal(placeOpen('climb', 'in_class'), true);
    assert.equal(placeOpen('fishing', 'in_class'), true);
    assert.deepEqual(settingsFor('climb', 'homework'), { scenario: 'homework', mode: 'gamified', gameMode: E.GameMode.MOUNTAIN_CLIMB });
    assert.deepEqual(settingsFor('climb', 'in_class'), { scenario: 'in_class', mode: 'gamified', gameMode: E.GameMode.MOUNTAIN_CLIMB });
    assert.deepEqual(choiceOf(E.normalizeConfig(settingsFor('climb', 'homework'))), { choice: 'climb', place: 'homework' });
    assert.deepEqual(choiceOf(E.normalizeConfig(settingsFor('climb', 'in_class'))), { choice: 'climb', place: 'in_class' });
    // A saved battle that says in_class keeps the climb now.
    assert.equal(E.normalizeConfig({ scenario: 'in_class', gameMode: 'mountain_climb' }).gameMode, E.GameMode.MOUNTAIN_CLIMB);
    assert.deepEqual(E.modesForScenario('homework').sort(), [E.GameMode.MOUNTAIN_CLIMB, E.GameMode.RIVER_FISHING].sort());
    assert.ok(E.modesForScenario('in_class').includes(E.GameMode.MOUNTAIN_CLIMB));
  });

  it('a demo of it plays at home with no story scenario', () => {
    const d = E.demoBattle(E.GameMode.MOUNTAIN_CLIMB);
    assert.equal(d.config.scenario, 'homework');
    assert.equal(d.config.gameMode, E.GameMode.MOUNTAIN_CLIMB);
    assert.equal(d.config.scenarioKey, undefined);
    assert.equal(E.demoGameOf(E.demoBattleId(E.GameMode.MOUNTAIN_CLIMB)), E.GameMode.MOUNTAIN_CLIMB);
  });
});

// ------------------------------------------------------------------- on the server, with the score
const T0 = 90_000_000;

function battle(over: Partial<LoadedBattle['config']>, n: number): LoadedBattle {
  const questions = E.fallbackPayload(n, 'climb').questions.map((q, i) => ({ ...q, id: i + 1, type: 'mcq' as const }));
  return { id: 'climb-1', code: 'CLIMB1', topic: 'Climb', config: { ...E.DEMO_CONFIG, level: 3, classCode: 'L5C', scenario: 'homework', mode: 'gamified', ...over }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Lan' };
}

function service(b: LoadedBattle) {
  let clock = T0;
  const store = new MemorySessionStore();
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => true,
    classSchedule: async () => null,
    now: () => clock,
  });
  return { svc, tick: (ms: number) => void (clock += ms) };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

type Move = 'right' | 'wrong' | 'late';

/** Tap, wait, answer; returns the states the server sent after each answer, and the final result. */
async function play(b: LoadedBattle, moves: Move[]) {
  const t = service(b);
  const tapFlow = b.config.gameMode === E.GameMode.MOUNTAIN_CLIMB || b.config.gameMode === E.GameMode.RIVER_FISHING;
  const { token, view } = await t.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: tapFlow });
  if (tapFlow) {
    assert.equal(view.cast?.awaitingCast, true, 'the question waits for the tap (the clock starts on the tap)');
    assert.equal(view.question, null);
  }
  const after: E.BattleState[] = [];
  let state = view.state;
  let cur = view;
  for (let i = 0; i < moves.length && state.phase === 'playing'; i += 1) {
    const v = tapFlow ? await t.svc.ready(token, i) : cur;
    const q = v.question!;
    t.tick(7000);
    const chosenIdx = moves[i] === 'right' ? rightOf(b, q) : moves[i] === 'late' ? -1 : (rightOf(b, q) + 1) % q.options!.length;
    const res = await t.svc.act(token, { kind: 'answer', questionId: q.id, chosenIdx });
    after.push(res.afterAnswer!);
    state = res.view.state;
    cur = res.view;
    t.tick(3000);
  }
  return { after, state, final: await t.svc.finalize(token) };
}

describe('Leo núi on the server: the climb comes with the score', () => {
  it('the steps are worked out on the server, answer by answer, and stored with the result', async () => {
    const b = battle({ gameMode: E.GameMode.MOUNTAIN_CLIMB }, 6);
    const { after, final } = await play(b, ['right', 'right', 'right', 'late', 'right', 'wrong']);
    assert.deepEqual(after.map((s) => s.climb?.steps), [1, 2, 4, 4, 5, 5]);
    assert.deepEqual(after.map((s) => s.climb?.lastGain), [1, 1, 2, 0, 1, 0]);
    assert.equal(after[3].climb?.lastTimeout, true);
    assert.equal(final.flagged, false);
    assert.deepEqual(
      { steps: final.climb?.steps, height: final.climb?.height, summit: final.climb?.summit, bestStreak: final.climb?.bestStreak },
      { steps: 5, height: E.mountainHeight(6), summit: false, bestStreak: 3 },
    );
    assert.equal(final.score?.correct, 4, 'the score is the usual one');
  });

  it('every answer right reaches the top', async () => {
    const b = battle({ gameMode: E.GameMode.MOUNTAIN_CLIMB }, 4);
    const { final } = await play(b, ['right', 'right', 'right', 'right']);
    assert.equal(final.climb?.summit, true);
    assert.equal(final.climb?.steps, E.mountainHeight(4));
  });

  it('running out of HP never ends the climb: every question is played (the Boss battle ends)', async () => {
    const scaling = E.computeScaling({ ...E.DEMO_CONFIG, level: 3 }, 10);
    const n = Math.min(E.MAX_QUESTIONS, Math.ceil(scaling.playerHp / Math.max(1, scaling.wrongPenalty)) + 3);
    const moves: Move[] = Array.from({ length: n }, () => 'wrong');
    const climb = await play(battle({ gameMode: E.GameMode.MOUNTAIN_CLIMB }, n), moves);
    assert.equal(climb.state.phase, 'result');
    assert.equal(climb.state.answers.length, n, 'all questions answered');
    assert.notEqual(climb.state.outcome, 'defeat');
    assert.equal(climb.final.climb?.steps, 0);
    // The same answers in the classic Boss battle end early (unchanged).
    const boss = await play(battle({}, n), moves);
    assert.equal(boss.state.outcome, 'defeat');
    assert.ok(boss.state.answers.length < n);
    assert.equal(boss.final.climb ?? null, null, 'no climb outside Leo núi');
  });

  it('other games do not get a climb', async () => {
    const { final } = await play(battle({ gameMode: E.GameMode.RIVER_FISHING }, 3), ['right', 'right', 'right']);
    assert.equal(final.climb ?? null, null);
  });
});
