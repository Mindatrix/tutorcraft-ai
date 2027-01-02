import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as E from '../src/engine';
import { GAME_FLAGS } from '../src/config/gameFlags';
import { LESSON_GAME_OPTIONS, arenaLessonOption } from '../src/components/flashcard/home-practice/lesson-draft';
import { lessonGames, validateLessonInput, validateLessonPatch } from '../src/server/lessons';
import { arenaTried, createSessionService, type FinalizeResult, type SessionDeps } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { ARENA_NO_CLASS, MatchError, createMatchService } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import { createRoomService, type RoomLesson, type RoomMe } from '../src/server/roomService';
import { RoomError, type RoomWord } from '../src/server/rooms';
import type { LoadedBattle } from '../src/server/battles';

// Võ Đài Từ Vựng, PR 3b (18/12/2026): finished before its flag is switched on.
//  1. No class match (Q14): the server refuses to open one and refuses a Võ Đài session in one.
//  2. The retry path and a second finalize keep Võ Đài's rules, and always give the same result.
//  3. "Giao bài": the choice is listed only with the flag on; the server refuses it while off.
//  4. The home page card: own SVG, nothing from outside, shown only with the flag on.
//  5. No clash with the other games: sessions side by side, the 1-1 rooms and their queue.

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

function battle(gameMode: E.GameMode, opts: { id?: string; n?: number; level?: E.DifficultyLevel; scenario?: 'homework' | 'boat_race' } = {}): LoadedBattle {
  const n = opts.n ?? 20;
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'pr3b').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: opts.id ?? `b-${gameMode}`,
    code: 'PR3B01',
    topic: 'Một bài chung',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: opts.scenario ?? 'homework', gameMode, level: opts.level ?? 1, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-pr3b',
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

type Persist = SessionDeps['persistResult'];

/** The score itself: a stored result also carries its outcome parts (as for every game). */
function scoreOnly(score: FinalizeResult['score']) {
  if (!score) return score;
  const { hpRemaining, race, climb, tug, raid, arena, ...rest } = score as typeof score & Record<'hpRemaining' | 'race' | 'climb' | 'tug' | 'raid' | 'arena', unknown>;
  void [hpRemaining, race, climb, tug, raid, arena];
  return rest;
}

function service(b: LoadedBattle, persist: Persist = async () => true, store = new MemorySessionStore()) {
  const clock = { t: 5_000_000 };
  const svc = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => store, persistResult: persist, now: () => clock.t });
  return { svc, clock, store };
}

/** One question: the cast when waited for, then an answer 6.5 s after it shows. false: the match is over. */
async function step(s: ReturnType<typeof service>, b: LoadedBattle, token: string, i: number, wrongEvery = 4): Promise<boolean> {
  const v0 = await s.svc.current(token);
  if (v0.state.phase === 'result') return false;
  if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
  const v = await s.svc.current(token);
  if (!v.question) return false;
  s.clock.t += 6500;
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

async function startTried(s: ReturnType<typeof service>, b: LoadedBattle) {
  return s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryArena: true } });
}

describe('PR 3b (1): no class match for Võ Đài', () => {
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
  const refused = (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === ARENA_NO_CLASS.code && e.message === ARENA_NO_CLASS.message;

  it('the tutor cannot open a class match for a Võ Đài battle (409 arena-no-class)', async () => {
    const b = battle(E.GameMode.WORD_ARENA);
    await assert.rejects(classSetup(b).match.create(b.tutorId!, b.id), refused);
  });

  it('flag on: the try switch is ignored, so that session is plain and joins the class match, like the others', async () => {
    const b = battle(E.GameMode.TUG_OF_WAR);
    const { sess, match } = classSetup(b);
    await match.create(b.tutorId!, b.id);
    const tried = await startTried(sess, b);
    assert.ok(await match.join(tried.token), 'the try switch only worked while the flag was off');
    const plain = await sess.svc.start({ battleId: b.id, variant: null, nickname: 'Bống', avatar: '🐰', studentKey: 'k-bong', castFlow: true });
    const joined = await match.join(plain.token);
    assert.ok(joined, 'the class match goes on as before for the other games');
  });

  it('the lobby says so and offers no start while the class has a match open', () => {
    const src = readFileSync('src/components/games/arena/ArenaScreens.tsx', 'utf8');
    assert.match(src, /startLabel=\{p\.classOpen \? 'Chưa có trận lớp'/);
    assert.match(src, /onStart=\{p\.classOpen \? \(\) => \{\} : p\.onStart\}/);
    assert.match(readFileSync('src/components/BattleArena.tsx', 'utf8'), /<ArenaLobby\n\s+classOpen=\{classOpen\}/);
  });
});

describe('PR 3b (2): the retry path and a second finalize keep Võ Đài', () => {
  it('the log keeps the mark: a tried session is Võ Đài whatever the token (flag on: no try any more)', async () => {
    const b = battle(E.GameMode.BOSS_RAID);
    const s = service(b);
    const { token } = await startTried(s, b);
    const v = await s.svc.current(token);
    assert.equal(v.state.arena, undefined, 'flag on: the try switch is ignored');
    const plain = await s.svc.start({ battleId: b.id, variant: null, nickname: 'B', avatar: '🐰', studentKey: 'k-b', castFlow: true });
    assert.equal((await s.svc.current(plain.token)).state.arena, undefined);
    assert.equal(arenaTried({ log: [{ t: 'flow', flow: 'cast', at: 1, arena: 1 }] }), true);
    assert.equal(arenaTried({ log: [{ t: 'flow', flow: 'cast', at: 1 }] }), false);
  });

  it('a result that must be sent again is scored as Võ Đài, and the same each time', async () => {
    const b = battle(E.GameMode.WORD_ARENA); // flag on (01/01/2027): a Võ Đài battle, not a tried one
    let fail = true;
    const sent: { game: unknown; defeated: boolean }[] = [];
    const s = service(b, async ({ ctx, score }) => {
      sent.push({ game: ctx.config.gameMode, defeated: score.bossDefeated });
      return fail ? false : true;
    });
    const { token } = await startTried(s, b);
    await playAll(s, b, token, 0);
    const first = await s.svc.finalize(token);
    assert.equal(first.pending, true, 'not written yet: queued');
    assert.equal(first.arena?.result, 'won');
    fail = false;
    const swept = await s.svc.retryPending(10, 0);
    assert.equal(swept.saved, 1, 'the sweep writes it (no token there)');
    assert.deepEqual(sent.map((x) => x.game), [E.GameMode.WORD_ARENA, E.GameMode.WORD_ARENA], 'both writes by Võ Đài rules');
    assert.deepEqual(sent[0], sent[1]);
    const again = [await s.svc.finalize(token), await s.svc.finalize(token), await s.svc.finalize(token)];
    for (const r of again) {
      assert.deepEqual(r.arena, first.arena, 'a second finalize keeps the arena part');
      assert.deepEqual(scoreOnly(r.score), scoreOnly(first.score));
      assert.equal(r.saved, true);
    }
  });

  it('never submitted: the sweep finalizes it by Võ Đài rules, as the student would have', async () => {
    const b = battle(E.GameMode.WORD_ARENA); // flag on (01/01/2027): a Võ Đài battle, not a tried one
    const direct = service(b);
    const t1 = await withIds(['sess-same'], () => startTried(direct, b));
    await playAll(direct, b, t1.token);
    const byStudent = await direct.svc.finalize(t1.token);

    const games: unknown[] = [];
    const swept = service(b, async ({ ctx }) => {
      games.push(ctx.config.gameMode);
      return true;
    });
    const t2 = await withIds(['sess-same'], () => startTried(swept, b));
    await playAll(swept, b, t2.token);
    assert.equal((await swept.svc.retryPending(10, 0)).saved, 1);
    assert.deepEqual(games, [E.GameMode.WORD_ARENA]);
    const after = await swept.svc.finalize(t2.token);
    assert.deepEqual(after.arena, byStudent.arena);
    assert.deepEqual(scoreOnly(after.score), scoreOnly(byStudent.score));
  });
});

describe('PR 3b (3): Giao bài', () => {
  it('flag off: not listed, and the server refuses a lesson with it (flag on since 01/01/2027: listed)', () => {
    assert.equal(GAME_FLAGS.word_arena, true);
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'arena'));
    assert.deepEqual(LESSON_GAME_OPTIONS.slice(0, 6).map((g) => g.id), ['practice', 'fishing', 'tug', 'climb', 'boss', 'kayak'], 'the old choices unchanged');
    assert.deepEqual(arenaLessonOption(false), []);
    const body = { title: 'Bài 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'arena', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], settings: { roundSize: 10, direction: 'en-vi' } };
    const off = lessonGames().filter((g) => g !== 'word_arena');
    for (const game of ['arena', 'word_arena']) {
      const made = validateLessonInput({ ...body, game }, off);
      assert.equal(made.ok, false);
      assert.deepEqual(made.ok ? [] : made.issues.map((i) => i.field), ['game']);
      const patched = validateLessonPatch({ game }, off);
      assert.equal(patched.ok, false);
    }
  });

  it('flag on: listed, and the server accepts it (stored as word_arena)', () => {
    assert.deepEqual(arenaLessonOption(true), [{ id: 'arena', label: 'Võ Đài Từ Vựng' }]);
    const on = [...lessonGames(), 'word_arena'];
    const body = { title: 'Bài 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'arena', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], settings: { roundSize: 10, direction: 'en-vi' } };
    const made = validateLessonInput(body, on);
    assert.equal(made.ok, true);
    assert.equal(made.ok && made.value.game, 'word_arena');
    const patched = validateLessonPatch({ game: 'word_arena' }, on);
    assert.equal(patched.ok && patched.value.game, 'word_arena');
  });
});

describe('PR 3b (4): the home page card', () => {
  const art = readFileSync('src/components/games/arena/ArenaCardArt.tsx', 'utf8');
  it('its own SVG, nothing loaded from outside, no theme colour classes (G15)', () => {
    assert.match(art, /<svg viewBox="0 0 400 300"/, 'the same size as the other cards (4:3)');
    assert.doesNotMatch(art, /https?:\/\/|<img|<image|url\((?!#)/);
    assert.doesNotMatch(art, /bg-background|text-background|text-foreground/);
    assert.match(art, /aria-hidden/, 'a picture only: the card text is below it');
  });
  it('on the home page (trang bìa, 23/12/2026): its drawing; a "Sắp có" card while the flag is off', () => {
    const landing = readFileSync('src/components/home/HomePage.tsx', 'utf8');
    assert.match(landing, /word_arena: \(\) => <ArenaCardArt \/>/);
    assert.match(readFileSync('src/components/home/homeData.ts', 'utf8'), /PLAY_CHOICES\.filter\(\(c\) => c\.game\)\.map[\s\S]*on: open\.has\(c\.id\)/);
    assert.match(landing, /\{games\.map\(/);
  });
});

describe('PR 3b (5): no clash with the other games', () => {
  const OLD: { game: E.GameMode; scenario: 'homework' | 'boat_race' }[] = [
    { game: E.GameMode.KAYAK_RUSH_3D, scenario: 'boat_race' },
    { game: E.GameMode.RIVER_FISHING, scenario: 'homework' },
    { game: E.GameMode.MOUNTAIN_CLIMB, scenario: 'homework' },
    { game: E.GameMode.TUG_OF_WAR, scenario: 'homework' },
    { game: E.GameMode.BOSS_RAID, scenario: 'homework' },
  ];

  /** Plays the sessions given, all at once (one question each per turn), and returns their results. */
  async function play(games: { game: E.GameMode; scenario: 'homework' | 'boat_race' }[]): Promise<FinalizeResult[]> {
    const lanes = [];
    for (const g of games) {
      const b = battle(g.game, { scenario: g.scenario });
      const s = service(b);
      const { token } = await withIds([`sess-${g.game}`], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: `k-${g.game}`, castFlow: true }));
      lanes.push({ b, s, token, live: true });
    }
    for (let i = 0; i < 60 && lanes.some((l) => l.live); i++) {
      await Promise.all(lanes.filter((l) => l.live).map(async (l) => (l.live = await step(l.s, l.b, l.token, i))));
    }
    return Promise.all(lanes.map((l) => l.s.svc.finalize(l.token)));
  }

  for (const old of OLD) {
    it(`${old.game} and Võ Đài side by side: each result the same as alone`, async () => {
      const arena = { game: E.GameMode.WORD_ARENA, scenario: 'homework' as const };
      const [oldAlone] = await play([old]);
      const [arenaAlone] = await play([arena]);
      const [oldTogether, arenaTogether] = await play([old, arena]);
      assert.deepEqual(oldTogether, oldAlone);
      assert.deepEqual(arenaTogether, arenaAlone);
      assert.equal(oldTogether.arena, undefined, 'no Võ Đài part in the other game');
      assert.ok(arenaTogether.arena, 'Võ Đài keeps its own');
    });
  }

  it('all five games and Võ Đài at once: the same results as one by one', async () => {
    const all = [...OLD, { game: E.GameMode.WORD_ARENA, scenario: 'homework' as const }];
    const alone: FinalizeResult[] = [];
    for (const g of all) alone.push((await play([g]))[0]);
    assert.deepEqual(await play(all), alone);
  });

  function rooms() {
    let classMatch = false;
    let n = 0;
    const svc = createRoomService({ store: new MemoryRoomStore(), classMatchOpen: async () => classMatch, now: () => Date.parse('2026-12-18T09:00:00.000Z'), newId: () => `room${++n}`, newSeed: () => `seed${n}` });
    const words = (k: number): RoomWord[] => Array.from({ length: k }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));
    const me = (i: number): RoomMe => ({ studentId: `s${i}`, nickname: `Em ${i}`, classId: 'c1' });
    const lesson: RoomLesson = { id: 'L1', classId: 'c1', words: words(10) };
    return { svc, me, lesson, setClassMatch: (v: boolean) => (classMatch = v) };
  }
  const rejectsWith = (p: Promise<unknown>, code: string, status: number) => assert.rejects(p, (e: unknown) => e instanceof RoomError && e.code === code && e.status === status);

  it('1-1 rooms: Võ Đài is refused (bad-game, 400), never put in a queue', async () => {
    const r = rooms();
    await rejectsWith(r.svc.enqueue(r.me(1), r.lesson, 'word_arena'), 'bad-game', 400);
    await rejectsWith(r.svc.enqueue(r.me(1), r.lesson, 'arena'), 'bad-game', 400);
    assert.equal(await r.svc.queueEntry(r.me(1)), null, 'no queue entry for it');
  });

  it('Kéo co and Đua thuyền still pair as before, with no Võ Đài player slipping in', async () => {
    const r = rooms();
    await rejectsWith(r.svc.enqueue(r.me(1), r.lesson, 'word_arena'), 'bad-game', 400);
    assert.equal((await r.svc.enqueue(r.me(2), r.lesson, 'tug_of_war')).state, 'waiting', 'the refused one is not waiting there');
    assert.equal((await r.svc.enqueue(r.me(3), r.lesson, 'tug_of_war')).state, 'matched');
    assert.equal((await r.svc.enqueue(r.me(4), r.lesson, 'kayak_rush')).state, 'waiting');
    assert.equal((await r.svc.enqueue(r.me(5), r.lesson, 'kayak_rush')).state, 'matched');
  });

  it('a class match open still blocks the rooms and the queue, as before', async () => {
    const r = rooms();
    r.setClassMatch(true);
    await rejectsWith(r.svc.enqueue(r.me(1), r.lesson, 'tug_of_war'), 'class-match-open', 409);
    await rejectsWith(r.svc.enqueue(r.me(2), r.lesson, 'kayak_rush'), 'class-match-open', 409);
    await rejectsWith(r.svc.enqueue(r.me(3), r.lesson, 'word_arena'), 'bad-game', 400);
  });

  it('no module-wide state in Võ Đài code: every number lives in its session', () => {
    const files = ['src/engine/arena.ts', ...readdirSync('src/components/games/arena').filter((f) => /\.tsx?$/.test(f)).map((f) => `src/components/games/arena/${f}`)];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      assert.doesNotMatch(src, /^(export )?let /m, `${f}: no module-level let`);
      assert.doesNotMatch(src, /^(export )?(const|let|var) \w+\s*(:[^=]+)?=\s*new (Map|Set|WeakMap)\b/m, `${f}: no module-level cache`);
    }
  });
});
