import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from '../src/engine';
import { banhMiStars } from '../src/engine/banhmi';
import { BANH_MI_TRY_PARAM, GAME_FLAGS, banhMiTryAsked, gamesOn, isGameOn, withPlayableGame } from '../src/config/gameFlags';
import { PLAY_CHOICES, choiceOf, playChoicesOn } from '../src/config/playChoices';
import { lessonGames, normalizeLessonGame } from '../src/server/lessons';
import { banhMiQuestionSeconds, banhMiQuestionSet, banhMiTryAllowed, banhMiTryBattle, contextFor, createSessionService, type FinalizeResult } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { readFileSync } from 'node:fs';

// Quán Bánh Mì Từ Vựng, PR 3 (18/12/2026): the game registered behind its flag (off by default).
// (a) a whole shift through the session service, (b) anti-cheat as the other games, (c) nothing
// offered while the flag is off, "?thu-banh-mi=1" plays one session as the shop, (d) the 12 items
// and the time per item, (e) side by side with the 5 old games and Võ Đài: the same as alone.

const nodeCrypto = createRequire(__filename)('node:crypto') as { randomUUID: () => string };

/** Session ids in a given order (the session's seed is its id): the same run gives the same result. */
async function withIds<T>(ids: string[], run: () => Promise<T>): Promise<T> {
  const real = nodeCrypto.randomUUID;
  const queue = [...ids];
  nodeCrypto.randomUUID = () => queue.shift() ?? real();
  try {
    return await run();
  } finally {
    nodeCrypto.randomUUID = real;
  }
}

type Scenario = 'homework' | 'boat_race';

function battle(gameMode: E.GameMode, opts: { n?: number; level?: E.DifficultyLevel; scenario?: Scenario; id?: string } = {}): LoadedBattle {
  const n = opts.n ?? 20;
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'banhmi').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: opts.id ?? `bm-${gameMode}`,
    code: 'BANHMI1',
    topic: 'Quán bánh mì',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: opts.scenario ?? 'homework', gameMode, level: opts.level ?? 1, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-banhmi',
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

function serviceWithStore(b: LoadedBattle) {
  const store = new MemorySessionStore();
  const clock = { t: 7_000_000 };
  const saved: { bossDefeated: boolean }[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async ({ score }) => {
      saved.push({ bossDefeated: score.bossDefeated });
      return true;
    },
    now: () => clock.t,
  });
  return { svc, clock, saved };
}
type Svc = ReturnType<typeof serviceWithStore>;

/** One question: `right(i)` decides, each answer `wait` ms after it shows. false = the game is over. */
async function step(s: Svc, b: LoadedBattle, token: string, i: number, right: (i: number) => boolean, wait = 6500): Promise<E.BattleState | false> {
  const v0 = await s.svc.current(token);
  if (v0.state.phase === 'result') return false;
  if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
  const v = await s.svc.current(token);
  if (!v.question) return false;
  s.clock.t += wait;
  const r = rightOf(b, v.question);
  const n = v.question.options?.length ?? 1;
  const res = (await s.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: right(i) ? r : (r + 1) % n })) as { afterAnswer?: E.BattleState };
  s.clock.t += 1000;
  return res.afterAnswer ?? v.state;
}

async function playShift(b: LoadedBattle, right: (i: number) => boolean, opts: { tryBanhMi?: boolean; wait?: number; id?: string } = {}) {
  const s = serviceWithStore(b);
  const started = await withIds([opts.id ?? 'sess-bm'], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryBanhMi: opts.tryBanhMi } }));
  let last: E.BattleState | null = null;
  let asked = 0;
  for (let i = 0; i < 40; i++) {
    const st = await step(s, b, started.token, i, right, opts.wait);
    if (!st) break;
    last = st;
    asked++;
  }
  const fin = await s.svc.finalize(started.token);
  return { started, fin, last, asked, saved: s.saved };
}

const right = (k: number) => (i: number) => i < k;

describe('Quán Bánh Mì (a): a whole shift through the session service', () => {
  it('all right: 12 items, won, 3 stars, stored once like the other games', async () => {
    const { started, fin, asked, saved } = await playShift(battle(E.GameMode.BANH_MI_SHOP), () => true);
    assert.equal(started.view.state.banhMi?.items.length, 0, 'an empty shift at the start');
    assert.equal(started.view.totalQuestions, 12);
    assert.equal(asked, 12, 'exactly 12 items');
    assert.equal(fin.flagged, false);
    assert.deepEqual(fin.banhMi, { won: true, stars: 3, correct: 12, answered: 12, bestStreak: 12 });
    assert.equal(fin.score?.bossDefeated, true, 'a won shift counts as the Boss defeated');
    assert.equal(saved.length, 1);
  });

  it('the line: 7 right → "Hết ca", 1 star; 8 → won, 2 stars; 9 → 2 stars; 10 → 3 stars', async () => {
    const want: Record<number, { won: boolean; stars: number }> = { 7: { won: false, stars: 1 }, 8: { won: true, stars: 2 }, 9: { won: true, stars: 2 }, 10: { won: true, stars: 3 } };
    for (const k of [7, 8, 9, 10]) {
      const { fin, last } = await playShift(battle(E.GameMode.BANH_MI_SHOP), right(k));
      assert.equal(fin.banhMi?.correct, k);
      assert.equal(fin.banhMi?.won, want[k].won, `${k} right`);
      assert.equal(fin.banhMi?.stars, want[k].stars, `${k} right`);
      assert.equal(fin.banhMi?.stars, banhMiStars(last!.banhMi!), "the engine's own stars");
      assert.equal(fin.score?.bossDefeated, want[k].won);
      assert.equal(last!.hp, 100, 'a wrong item costs nothing');
    }
  });

  it('a second finalize answers the same (the stored shift part is kept)', async () => {
    const b = battle(E.GameMode.BANH_MI_SHOP);
    const s = serviceWithStore(b);
    const { token } = await withIds(['sess-twice'], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true }));
    for (let i = 0; i < 40 && (await step(s, b, token, i, right(9))); i++);
    const first = await s.svc.finalize(token);
    const again = await s.svc.finalize(token);
    assert.deepEqual(again.banhMi, first.banhMi);
    assert.equal(s.saved.length, 1, 'never paid twice');
  });
});

describe('Quán Bánh Mì (b): anti-cheat as the other games', () => {
  it('answers faster than a person can read: flagged, nothing stored', async () => {
    const { fin, saved } = await playShift(battle(E.GameMode.BANH_MI_SHOP), () => true, { wait: 150 });
    assert.equal(fin.flagged, true);
    assert.equal(fin.score, null);
    assert.equal(saved.length, 0);
  });

  it('the same answers on Kéo co are flagged the same way', async () => {
    const shop = await playShift(battle(E.GameMode.BANH_MI_SHOP), () => true, { wait: 150 });
    const tug = await playShift(battle(E.GameMode.TUG_OF_WAR), () => true, { wait: 150 });
    assert.equal(shop.fin.flagged, tug.fin.flagged);
  });
});

describe('Quán Bánh Mì (c): switched on since 01/01/2027; "?thu-banh-mi=1" tried one session while off', () => {
  it('the flag is on; a game on, a play choice, a lesson game', () => {
    assert.equal(GAME_FLAGS.banh_mi_shop, true);
    assert.equal(isGameOn(E.GameMode.BANH_MI_SHOP), true);
    assert.ok(gamesOn().includes(E.GameMode.BANH_MI_SHOP));
    assert.ok(PLAY_CHOICES.some((c) => c.game === E.GameMode.BANH_MI_SHOP), 'registered…');
    assert.ok(playChoicesOn().some((c) => c.game === E.GameMode.BANH_MI_SHOP), '…and offered');
    assert.ok(lessonGames().includes('banh_mi_shop'));
    assert.equal(normalizeLessonGame('banh_mi_shop'), 'banh_mi_shop');
    assert.equal(normalizeLessonGame('banhmi'), 'banh_mi_shop');
    assert.equal(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: E.GameMode.BANH_MI_SHOP }).choice, 'banhmi', 'shown as the shop now');
    const cfg = withPlayableGame({ gameMode: E.GameMode.BANH_MI_SHOP as E.GameMode | null, scenarioKey: null as string | null });
    assert.equal(cfg.gameMode, E.GameMode.BANH_MI_SHOP);
  });

  it('the name, the guide and the switch', () => {
    assert.equal(E.GAME_MODES[E.GameMode.BANH_MI_SHOP].nameVi, 'Quán Bánh Mì Từ Vựng');
    assert.equal(E.isBanhMiGame('banh_mi_shop'), true);
    assert.equal(E.isBanhMiGame('word_arena'), false);
    const g = (JSON.parse(readFileSync('content/game_guides.json', 'utf8')) as { games: Record<string, { goal: string; controls: string[]; skills: string[]; tips: string[] }> }).games.banh_mi_shop;
    assert.ok(g && g.goal.includes('12 món'));
    for (const list of [g.controls, g.skills, g.tips]) assert.ok(list.length > 0 && list.length <= 6);
    assert.equal(BANH_MI_TRY_PARAM, 'thu-banh-mi');
    assert.equal(banhMiTryAsked('1'), false, 'the flag is on: nothing to try');
    assert.equal(banhMiTryAsked('1', false), true, 'it only worked while the flag was off');
    assert.equal(banhMiTryAsked(null), false);
    assert.equal(banhMiTryAsked('0'), false);
  });

  it('a classic battle tried as the shop: its rules for that session only', async () => {
    const b = battle(E.GameMode.BOSS_RAID, { level: 3 });
    GAME_FLAGS.banh_mi_shop = false; // the switch only worked while the flag was off
    const tried = await playShift(b, () => true, { tryBanhMi: true }).finally(() => (GAME_FLAGS.banh_mi_shop = true));
    assert.equal(tried.started.view.state.banhMi?.items.length, 0);
    assert.equal(tried.started.view.state.questionTime, 6, 'cấp độ 3: 6 s an item');
    assert.equal(tried.asked, 12);
    assert.equal(tried.fin.banhMi?.won, true);
    const plain = await playShift(b, () => true);
    assert.equal(plain.started.view.state.banhMi, undefined, 'without the switch: the battle as before');
    assert.equal(plain.fin.banhMi, undefined);
  });

  it('never for Boat Race, Đua thuyền or Câu cá', async () => {
    assert.equal(banhMiTryAllowed(battle(E.GameMode.KAYAK_RUSH_3D)), false);
    assert.equal(banhMiTryAllowed(battle(E.GameMode.RIVER_FISHING)), false);
    assert.equal(banhMiTryAllowed(battle(E.GameMode.TUG_OF_WAR, { scenario: 'boat_race' })), false);
    assert.equal(banhMiTryAllowed(battle(E.GameMode.TUG_OF_WAR)), true);
    for (const game of [E.GameMode.KAYAK_RUSH_3D, E.GameMode.RIVER_FISHING]) {
      const b = battle(game);
      const s = serviceWithStore(b);
      const { view } = await s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryBanhMi: true } });
      assert.equal(view.state.banhMi, undefined, `${game} stays itself`);
    }
    const t = banhMiTryBattle(battle(E.GameMode.BOSS_RAID));
    assert.equal(t.config.gameMode, E.GameMode.BANH_MI_SHOP);
    assert.equal(t.config.mode, 'gamified');
  });

  describe('with the flag on, the switch does nothing', () => {
    before(() => {
      GAME_FLAGS.banh_mi_shop = true;
    });
    after(() => {
      GAME_FLAGS.banh_mi_shop = true; // the repo default since 01/01/2027
    });
    it('a Boss battle with tryBanhMi stays a Boss battle', async () => {
      const b = battle(E.GameMode.BOSS_RAID);
      const s = serviceWithStore(b);
      const { view } = await s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryBanhMi: true } });
      assert.equal(view.state.banhMi, undefined);
    });
  });
});

describe('Quán Bánh Mì (d): the 12 items and the time per item', () => {
  it('a big lesson: 12 different questions by the seed; same seed same 12, another seed another set', () => {
    const qs = battle(E.GameMode.BANH_MI_SHOP, { n: 30 }).questions;
    const a = banhMiQuestionSet(qs, 'b:0:s1');
    assert.equal(a.length, 12);
    assert.equal(new Set(a.map((q) => q.id)).size, 12);
    assert.ok(a.every((q) => q.id <= 30), 'no copies');
    assert.deepEqual(banhMiQuestionSet(qs, 'b:0:s1'), a);
    assert.notDeepEqual(banhMiQuestionSet(qs, 'b:0:s2').map((q) => q.id), a.map((q) => q.id));
    const firsts = Array.from({ length: 10 }, (_, i) => banhMiQuestionSet(qs, `s${i}`).map((q) => q.id));
    assert.ok(firsts.some((ids) => ids.some((id) => id > 12)), 'not always the first 12');
  });

  it('a small lesson: every question once, then copies with ids of their own, 12 in all; the shift ends', async () => {
    const b = battle(E.GameMode.BANH_MI_SHOP, { n: 5 });
    const set = banhMiQuestionSet(b.questions, 'b:0:small');
    assert.equal(set.length, 12);
    assert.equal(new Set(set.map((q) => q.id)).size, 12, 'each item its own id');
    assert.deepEqual([...new Set(set.map((q) => E.originalQuestionId(q.id)))].sort((x, y) => x - y), [1, 2, 3, 4, 5]);
    for (let i = 1; i < 12; i++) assert.notEqual(E.originalQuestionId(set[i].id), E.originalQuestionId(set[i - 1].id), 'never the same word twice in a row');
    const { fin, asked } = await playShift(b, () => true);
    assert.equal(asked, 12);
    assert.equal(fin.banhMi?.answered, 12);
    assert.equal(fin.banhMi?.won, true);
  });

  it('seconds by cấp độ: 0–2 → 8, 3–4 → 6, 5 → 5; the tutor’s own time wins, never under 5', () => {
    assert.deepEqual(([0, 1, 2, 3, 4, 5] as E.DifficultyLevel[]).map((level) => banhMiQuestionSeconds({ level })), [8, 8, 8, 6, 6, 5]);
    assert.equal(banhMiQuestionSeconds({ level: 1, secondsPerQuestion: 12 }), 12);
    assert.equal(banhMiQuestionSeconds({ level: 1, secondsPerQuestion: 3 }), 5);
  });

  it('only the shop gets them: the context, its 12 questions, the first question time', () => {
    const ctx = contextFor(battle(E.GameMode.BANH_MI_SHOP, { level: 4 }), null, 's');
    assert.equal(ctx.banhMiSeconds, 6);
    assert.equal(ctx.questions.length, 12);
    assert.equal(E.initialBattleState(ctx).questionTime, 6);
    const other = contextFor(battle(E.GameMode.BOSS_RAID, { level: 4 }), null, 's');
    assert.equal(other.banhMiSeconds, undefined);
    assert.equal(other.questions.length, 20, 'the other games keep all their questions');
    assert.equal(E.initialBattleState(other).banhMi, undefined);
  });
});

describe('Quán Bánh Mì (e): no clash with the other games', () => {
  const OTHERS: { game: E.GameMode; scenario: Scenario }[] = [
    { game: E.GameMode.KAYAK_RUSH_3D, scenario: 'boat_race' },
    { game: E.GameMode.RIVER_FISHING, scenario: 'homework' },
    { game: E.GameMode.MOUNTAIN_CLIMB, scenario: 'homework' },
    { game: E.GameMode.TUG_OF_WAR, scenario: 'homework' },
    { game: E.GameMode.BOSS_RAID, scenario: 'homework' },
    { game: E.GameMode.WORD_ARENA, scenario: 'homework' },
  ];
  const SHOP = { game: E.GameMode.BANH_MI_SHOP, scenario: 'homework' as Scenario };

  /** Plays the sessions given, all at once (one question each per turn), and returns their results. */
  async function play(games: { game: E.GameMode; scenario: Scenario }[]): Promise<FinalizeResult[]> {
    const lanes = [];
    for (const g of games) {
      const b = battle(g.game, { scenario: g.scenario });
      const s = serviceWithStore(b);
      const { token } = await withIds([`sess-${g.game}`], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: `k-${g.game}`, castFlow: true }));
      lanes.push({ b, s, token, live: true });
    }
    const pick = (i: number) => i % 4 !== 3;
    for (let i = 0; i < 60 && lanes.some((l) => l.live); i++) {
      await Promise.all(lanes.filter((l) => l.live).map(async (l) => (l.live = (await step(l.s, l.b, l.token, i, pick)) !== false)));
    }
    return Promise.all(lanes.map((l) => l.s.svc.finalize(l.token)));
  }

  for (const other of OTHERS) {
    it(`${other.game} and the shop side by side: each result the same as alone`, async () => {
      const [otherAlone] = await play([other]);
      const [shopAlone] = await play([SHOP]);
      const [otherTogether, shopTogether] = await play([other, SHOP]);
      assert.deepEqual(otherTogether, otherAlone);
      assert.deepEqual(shopTogether, shopAlone);
      assert.equal(otherTogether.banhMi, undefined, 'no shop part in the other game');
      assert.ok(shopTogether.banhMi, 'the shop keeps its own');
    });
  }

  it('the 5 old games, Võ Đài and the shop at once: the same results as one by one', async () => {
    const all = [...OTHERS, SHOP];
    const alone: FinalizeResult[] = [];
    for (const g of all) alone.push((await play([g]))[0]);
    assert.deepEqual(await play(all), alone);
  });
});
