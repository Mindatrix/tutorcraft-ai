import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import { BANH_MI_TRY_PARAM, GAME_FLAGS, banhMiTryAsked, isGameOn } from '../src/config/gameFlags';
import { LESSON_GAME_OPTIONS, banhMiLessonOption } from '../src/components/flashcard/home-practice/lesson-draft';
import { lessonGames, validateLessonInput, validateLessonPatch } from '../src/server/lessons';
import { arenaTried, banhMiTried, createSessionService, type FinalizeResult, type SessionDeps } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { ARENA_NO_CLASS, BANH_MI_NO_CLASS, MatchError, createMatchService } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import type { LoadedBattle } from '../src/server/battles';
import { isTrayQuestion } from '../src/components/games/banhmi/banhMiFlow';
import { BANH_MI_QUESTIONS } from '../src/engine/banhmi';

// Quán Bánh Mì Từ Vựng, PR 3b (18/12/2026): finished before its flag is switched on.
//  1. No class match: the server refuses to open one (409 banh-mi-no-class) and refuses a tried session in one.
//  2. The mark in the session log: a second finalize and the retry sweep keep the shop's rules, never pay twice.
//  3. "Giao bài": the choice is listed only with the flag on; the server refuses it while off.
//  4. Flag off: the game shows nowhere (home, Giao bài, class match); the home card only with ?thu-banh-mi=1.
//  5. The game order: Quán Bánh Mì after Võ Đài.
//  6. G15 in the real game: multiple choice on the shop's own 4 trays.
//  7. No clash with the other games.

function battle(gameMode: E.GameMode, opts: { id?: string; n?: number; scenario?: 'homework' | 'boat_race' } = {}): LoadedBattle {
  const n = opts.n ?? 20;
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'pr3b-bm').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: opts.id ?? `b-${gameMode}`,
    code: 'BM3B01',
    topic: 'Một bài chung',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: opts.scenario ?? 'homework', gameMode, level: 1, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-bm3b',
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

type Persist = SessionDeps['persistResult'];

function service(b: LoadedBattle, persist: Persist = async () => true, store = new MemorySessionStore()) {
  const clock = { t: 5_000_000 };
  const svc = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => store, persistResult: persist, now: () => clock.t });
  return { svc, clock, store };
}

/** One item: the cast when waited for, then an answer 4 s after it shows. false: the shift is over. */
async function step(s: ReturnType<typeof service>, b: LoadedBattle, token: string, i: number, wrongEvery = 4): Promise<boolean> {
  const v0 = await s.svc.current(token);
  if (v0.state.phase === 'result') return false;
  if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
  const v = await s.svc.current(token);
  if (!v.question) return false;
  s.clock.t += 4000;
  const right = rightOf(b, v.question);
  const n = v.question.options?.length ?? 1;
  const choose = wrongEvery && i % wrongEvery === wrongEvery - 1 ? (right + 1) % n : right;
  await s.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose });
  s.clock.t += 1000;
  return true;
}

async function playAll(s: ReturnType<typeof service>, b: LoadedBattle, token: string, wrongEvery = 4) {
  for (let i = 0; i < 60 && (await step(s, b, token, i, wrongEvery)); i++);
}

// ?thu-banh-mi=1 only works while the flag is off; the flag is on since 01/01/2027, so it is off just for the start.
const startTried = async (s: ReturnType<typeof service>, b: LoadedBattle, key = 'k-an') => {
  GAME_FLAGS.banh_mi_shop = false;
  try {
    return await s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: key, castFlow: true, ...{ tryBanhMi: true } });
  } finally {
    GAME_FLAGS.banh_mi_shop = true;
  }
};
const startPlain = (s: ReturnType<typeof service>, b: LoadedBattle, key = 'k-bong') =>
  s.svc.start({ battleId: b.id, variant: null, nickname: 'Bống', avatar: '🐰', studentKey: key, castFlow: true });

describe('PR 3b (1): no class match for Quán Bánh Mì', () => {
  function classSetup(b: LoadedBattle) {
    const sess = service(b);
    const match = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => sess.clock.t,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: (token) => sess.svc.student(token),
    });
    return { sess, match };
  }
  const refused = (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === 'banh-mi-no-class' && e.message === BANH_MI_NO_CLASS.message;

  it('the code and a friendly line, like Võ Đài', () => {
    assert.equal(BANH_MI_NO_CLASS.code, 'banh-mi-no-class');
    assert.notEqual(BANH_MI_NO_CLASS.code, ARENA_NO_CLASS.code);
    assert.match(BANH_MI_NO_CLASS.message, /Quán Bánh Mì Từ Vựng/);
  });

  it('the tutor cannot open a class match for a Quán Bánh Mì battle (409 banh-mi-no-class)', async () => {
    const b = battle(E.GameMode.BANH_MI_SHOP);
    await assert.rejects(classSetup(b).match.create(b.tutorId!, b.id), refused);
  });

  it('a session tried as Quán Bánh Mì cannot join the class match; a plain session still can', async () => {
    const b = battle(E.GameMode.TUG_OF_WAR);
    const { sess, match } = classSetup(b);
    await match.create(b.tutorId!, b.id);
    const tried = await startTried(sess, b);
    await assert.rejects(match.join(tried.token), refused);
    const joined = await match.join((await startPlain(sess, b)).token);
    assert.ok(joined, 'the class match goes on as before for the other games');
  });
});

describe('PR 3b (2): the mark in the session log', () => {
  it('a tried session carries the mark; a plain one does not', async () => {
    const b = battle(E.GameMode.BOSS_RAID);
    const s = service(b);
    const { token } = await startTried(s, b);
    assert.ok((await s.svc.current(token)).state.banhMi, 'the shop rules');
    const plain = await startPlain(s, b);
    assert.equal((await s.svc.current(plain.token)).state.banhMi, undefined);
    assert.equal(banhMiTried({ log: [{ t: 'flow', flow: 'cast', at: 1, banhMi: 1 }] }), true);
    assert.equal(banhMiTried({ log: [{ t: 'flow', flow: 'cast', at: 1 }] }), false);
    assert.equal(banhMiTried({ log: [{ t: 'flow', flow: 'cast', at: 1, arena: 1 }] }), false, 'Võ Đài has its own mark');
    assert.equal(arenaTried({ log: [{ t: 'flow', flow: 'cast', at: 1, banhMi: 1 }] }), false);
  });

  it('a result sent again is scored by the shop, the same each time, and never written twice', async () => {
    const b = battle(E.GameMode.BOSS_RAID);
    let fail = true;
    const sent: { game: unknown; defeated: boolean }[] = [];
    const s = service(b, async ({ ctx, score }) => {
      sent.push({ game: ctx.config.gameMode, defeated: score.bossDefeated });
      return fail ? false : true;
    });
    const { token } = await startTried(s, b);
    await playAll(s, b, token);
    const first = await s.svc.finalize(token);
    assert.equal(first.pending, true, 'not written yet: queued');
    assert.equal(first.banhMi?.answered, BANH_MI_QUESTIONS);
    assert.equal(first.banhMi?.won, true);
    fail = false;
    assert.equal((await s.svc.retryPending(10, 0)).saved, 1, 'the sweep writes it (no token there)');
    assert.deepEqual(sent.map((x) => x.game), [E.GameMode.BANH_MI_SHOP, E.GameMode.BANH_MI_SHOP], 'both writes by the shop rules');
    assert.deepEqual(sent[0], sent[1]);
    const again: FinalizeResult[] = [await s.svc.finalize(token), await s.svc.finalize(token), await s.svc.finalize(token)];
    for (const r of again) {
      assert.deepEqual(r.banhMi, first.banhMi, 'a second finalize keeps the shift part');
      assert.equal(r.saved, true);
    }
    assert.equal(sent.length, 2, 'finalized again: no third write');
  });

  it('a finished shift finalized twice writes once', async () => {
    const b = battle(E.GameMode.TUG_OF_WAR);
    let writes = 0;
    const s = service(b, async () => {
      writes += 1;
      return true;
    });
    const { token } = await startTried(s, b);
    await playAll(s, b, token, 0);
    const a = await s.svc.finalize(token);
    const c = await s.svc.finalize(token);
    assert.equal(writes, 1);
    assert.deepEqual(c.banhMi, a.banhMi);
    assert.equal(a.banhMi?.correct, BANH_MI_QUESTIONS);
    assert.equal(a.banhMi?.stars, 3);
  });

  it('never submitted: the sweep finalizes it by the shop rules', async () => {
    const b = battle(E.GameMode.MOUNTAIN_CLIMB);
    const games: unknown[] = [];
    const s = service(b, async ({ ctx }) => {
      games.push(ctx.config.gameMode);
      return true;
    });
    const { token } = await startTried(s, b);
    await playAll(s, b, token);
    assert.equal((await s.svc.retryPending(10, 0)).saved, 1);
    assert.deepEqual(games, [E.GameMode.BANH_MI_SHOP]);
    const after = await s.svc.finalize(token);
    assert.equal(after.banhMi?.answered, BANH_MI_QUESTIONS);
    assert.deepEqual(games, [E.GameMode.BANH_MI_SHOP], 'the student submits later: no second write');
  });
});

describe('PR 3b (3): Giao bài', () => {
  const body = { title: 'Bài 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'banhmi', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], settings: { roundSize: 10, direction: 'en-vi' } };

  it('flag off: not listed, and the server refuses a lesson with it (on since 01/01/2027: listed)', () => {
    assert.equal(GAME_FLAGS.banh_mi_shop, true);
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'banhmi'));
    const off = lessonGames().filter((g) => g !== 'banh_mi_shop');
    assert.deepEqual(LESSON_GAME_OPTIONS.slice(0, 6).map((g) => g.id), ['practice', 'fishing', 'tug', 'climb', 'boss', 'kayak'], 'the old choices unchanged');
    assert.deepEqual(banhMiLessonOption(false), []);
    for (const game of ['banhmi', 'banh_mi_shop']) {
      const made = validateLessonInput({ ...body, game }, off);
      assert.equal(made.ok, false);
      assert.deepEqual(made.ok ? [] : made.issues.map((i) => i.field), ['game']);
      assert.equal(validateLessonPatch({ game }, off).ok, false);
    }
  });

  it('flag on: listed, and the server accepts it (stored as banh_mi_shop)', () => {
    assert.deepEqual(banhMiLessonOption(true), [{ id: 'banhmi', label: 'Quán Bánh Mì Từ Vựng' }]);
    const on = [...lessonGames(), 'banh_mi_shop'];
    const made = validateLessonInput(body, on);
    assert.equal(made.ok, true);
    assert.equal(made.ok && made.value.game, 'banh_mi_shop');
    const patched = validateLessonPatch({ game: 'banh_mi_shop' }, on);
    assert.equal(patched.ok && patched.value.game, 'banh_mi_shop');
  });
});

describe('PR 3b (4): flag off, the game shows nowhere', () => {
  const landing = readFileSync('src/components/home/HomePage.tsx', 'utf8');
  const tryCard = readFileSync('src/components/games/banhmi/BanhMiTryCard.tsx', 'utf8');
  const art = readFileSync('src/components/games/banhmi/BanhMiCardArt.tsx', 'utf8');

  it('home (trang bìa, 23/12/2026): a "Sắp có" card while the flag is off, never a link', () => {
    assert.equal(isGameOn('banh_mi_shop'), true, 'on since 01/01/2027: a link, no "Sắp có"');
    assert.match(readFileSync('src/components/home/homeData.ts', 'utf8'), /PLAY_CHOICES\.filter\(\(c\) => c\.game\)\.map[\s\S]*on: open\.has\(c\.id\)/);
    assert.match(landing, /banh_mi_shop: \(\) => <BanhMiCardArt \/>/);
  });

  it('home: the try card only while the flag is off, and only with ?thu-banh-mi=1', () => {
    assert.match(landing, /\{!isGameOn\('banh_mi_shop'\) && <BanhMiTryCard /);
    assert.equal(BANH_MI_TRY_PARAM, 'thu-banh-mi');
    assert.match(tryCard, /banhMiTryAsked\(new URLSearchParams\(window\.location\.search\)\.get\(BANH_MI_TRY_PARAM\)\)/);
    assert.match(tryCard, /const askedOnServer = \(\) => false;/, 'nothing in the server page');
    assert.match(tryCard, /if \(!asked\) return null;/);
    assert.equal(banhMiTryAsked(null), false);
    assert.equal(banhMiTryAsked('1'), false, 'flag on (01/01/2027): the list shows it, not the try card');
    assert.equal(banhMiTryAsked('1', false), true, 'it only worked while the flag was off');
  });

  it('the card art: its own SVG, nothing from outside, no theme colour classes (G15)', () => {
    assert.match(art, /<svg viewBox="0 0 400 300"/);
    assert.doesNotMatch(art, /https?:\/\/|<img|<image|url\((?!#)/);
    assert.doesNotMatch(art, /bg-background|text-background|text-foreground/);
    assert.match(art, /aria-hidden/);
    assert.doesNotMatch(tryCard, /bg-background|text-background|text-foreground/);
  });

  it('Giao bài and class match: covered above (a choice since 01/01/2027; 409)', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'banhmi'));
  });
});

describe('PR 3b (5): the game order', () => {
  it('Quán Bánh Mì comes after Võ Đài, at the end', () => {
    const ids = E.GAME_MODE_IDS;
    assert.equal(ids[ids.length - 3], 'banh_mi_shop');
    assert.equal(ids[ids.length - 4], 'word_arena');
    assert.equal(ids[ids.length - 5], 'boss_raid');
    const homework = E.modesForScenario('homework');
    assert.equal(homework[homework.length - 3], E.GameMode.BANH_MI_SHOP);
  });
});

describe('PR 3b (6): G15, the 4 trays in the real game', () => {
  const src = readFileSync('src/components/games/banhmi/BanhMiBattle.tsx', 'utf8');
  const trays = src.slice(src.indexOf('export function BanhMiTrays'), src.indexOf('export interface BanhMiBattleProps'));

  it('multiple choice goes on the trays; the other formats keep the kit screen', () => {
    const q = (type: E.QuestionType, options?: string[]) => ({ id: 1, index: 0, type, question: 'cat', difficulty: 'easy', topic: 't', options }) as E.PublicQuestion;
    assert.equal(isTrayQuestion(q('mcq', ['a', 'b', 'c', 'd'])), true);
    assert.equal(isTrayQuestion({ ...q('mcq', ['a', 'b']), type: undefined } as unknown as E.PublicQuestion), true, 'an old battle without a type');
    assert.equal(isTrayQuestion(q('cloze')), false);
    assert.equal(isTrayQuestion(q('matching')), false);
    assert.match(src, /isTrayQuestion\(p\.question\) \? \(\n\s+<BanhMiTrays/);
    assert.match(src, /<QuestionScreen/);
  });

  it('16px words, trays at least 44px, wrap instead of overflow, fixed colours', () => {
    assert.match(trays, /min-h-12/, '48px ≥ 44px');
    assert.match(trays, /text-base/);
    assert.match(trays, /grid-cols-2/);
    assert.match(trays, /min-w-0/);
    assert.match(trays, /break-words/);
    assert.doesNotMatch(trays, /text-(xs|sm)\b/);
    assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
    assert.match(trays, /onClick=\{\(\) => p\.onPick\(i\)\}/);
  });
});

describe('PR 3b (7): no clash with the other games', () => {
  const OLD: { game: E.GameMode; scenario: 'homework' | 'boat_race' }[] = [
    { game: E.GameMode.KAYAK_RUSH_3D, scenario: 'boat_race' },
    { game: E.GameMode.RIVER_FISHING, scenario: 'homework' },
    { game: E.GameMode.MOUNTAIN_CLIMB, scenario: 'homework' },
    { game: E.GameMode.TUG_OF_WAR, scenario: 'homework' },
    { game: E.GameMode.BOSS_RAID, scenario: 'homework' },
  ];

  it('a plain session of each game has no mark and no shop state, and finishes without a shift part', async () => {
    for (const g of OLD) {
      const b = battle(g.game, { scenario: g.scenario });
      const s = service(b);
      const { token } = await startPlain(s, b);
      assert.equal((await s.svc.current(token)).state.banhMi, undefined, g.game);
      await playAll(s, b, token);
      const r = await s.svc.finalize(token);
      assert.equal(r.banhMi ?? null, null, g.game);
    }
  });

  it('a class match of another game still opens', async () => {
    const b = battle(E.GameMode.BOSS_RAID);
    const s = service(b);
    const match = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => s.clock.t,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: (token) => s.svc.student(token),
    });
    assert.ok(await match.create(b.tutorId!, b.id));
  });
});
