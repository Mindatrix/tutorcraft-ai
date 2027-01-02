import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import { arenaResult, arenaStars } from '../src/engine/arena';
import { ARENA_TRY_PARAM, GAME_FLAGS, arenaTryAsked, gamesOn, isGameOn, withPlayableGame } from '../src/config/gameFlags';
import { PLAY_CHOICES, playChoicesOn } from '../src/config/playChoices';
import { lessonGames, normalizeLessonGame } from '../src/server/lessons';
import { LESSON_GAME_OPTIONS } from '../src/components/flashcard/home-practice/lesson-draft';
import { arenaQuestionSeconds, arenaTryBattle, contextFor, createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Võ Đài Từ Vựng, PR 3 (18/12/2026): the game registered behind its flag (off by default).
// (a) a whole match through the session service, (b) nothing offered while the flag is off,
// (c) "?thu-vo-dai=1" plays one session as Võ Đài, (d) seconds per question by cấp độ.

function battle(n = 20, level: E.DifficultyLevel = 1, gameMode: E.GameMode = E.GameMode.WORD_ARENA, scenario: 'homework' | 'boat_race' = 'homework'): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'arena').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: 'arena-1',
    code: 'ARENA1',
    topic: 'Võ Đài',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario, gameMode, level, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-arena',
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

type Pick = 'right' | 'wrong';

/** Plays a whole match: each answer 6.5 s after the question shows (cấp độ 1: 8 s a question). */
async function playMatch(b: LoadedBattle, pick: (i: number) => Pick, opts: { tryArena?: boolean } = {}) {
  let clock = 2_000_000;
  const store = new MemorySessionStore();
  const saved: { stars: number | undefined; bossDefeated: boolean }[] = [];
  const svc = createSessionService({
    loadBattle: async () => b,
    storeFor: () => store,
    persistResult: async ({ score }) => {
      saved.push({ stars: (score as { stars?: number }).stars, bossDefeated: score.bossDefeated });
      return true;
    },
    now: () => clock,
  });
  const started = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryArena: opts.tryArena } });
  const token = started.token;
  const rounds: number[] = [];
  for (let i = 0; i < 40; i++) {
    const v0 = await svc.current(token);
    if (v0.state.phase === 'result') break;
    if (v0.cast?.awaitingCast) await svc.ready(token, v0.state.idx);
    const v = await svc.current(token);
    if (!v.question) break;
    clock += 6500;
    const right = rightOf(b, v.question);
    const choose = pick(i) === 'right' ? right : (right + 1) % v.question.options!.length;
    const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose })) as { afterAnswer?: E.BattleState };
    rounds.push(res.afterAnswer!.arena!.round);
    clock += 1000;
  }
  const fin = await svc.finalize(token);
  return { started, fin, rounds, saved };
}

describe('Võ Đài (a): a whole match through the session service', () => {
  it('all right: 3 rounds won by K.O., victory, 3 stars, stored like the other games', async () => {
    const b = battle();
    const { started, fin, rounds, saved } = await playMatch(b, () => 'right');
    assert.equal(started.view.state.arena?.round, 1, 'the match starts in round 1');
    assert.deepEqual([...new Set(rounds)], [1, 2, 3], 'the three rounds are played');
    assert.equal(fin.flagged, false);
    assert.equal(fin.arena?.result, 'won');
    assert.equal(fin.arena?.roundsWon.me, 3);
    assert.equal(fin.arena?.stars, 3);
    assert.equal(fin.score?.bossDefeated, true, 'a won match counts as the Boss defeated');
    assert.equal(saved.length, 1, 'stored once (lesson_attempts and stars, as the other games)');
    assert.equal(saved[0].bossDefeated, true);
  });

  it('a won match with a few misses: 2 stars', async () => {
    const { fin } = await playMatch(battle(), (i) => (i % 3 === 2 ? 'wrong' : 'right'));
    assert.equal(fin.arena?.result, 'won');
    assert.equal(fin.arena?.stars, 2);
    assert.ok(fin.arena!.correct / fin.arena!.answered < 0.8);
  });

  it('all wrong: lost, 1 star, not defeated', async () => {
    const { fin, rounds } = await playMatch(battle(), () => 'wrong');
    assert.equal(fin.arena?.result, 'lost');
    assert.equal(fin.arena?.stars, 1);
    assert.equal(fin.arena?.correct, 0);
    assert.equal(fin.score?.bossDefeated, false);
    assert.ok(rounds.length <= 20, 'never more than 20 questions');
  });

  it("the outcome is the engine's own (arenaResult / arenaStars on the final state)", async () => {
    const b = battle();
    const store = new MemorySessionStore();
    let clock = 3_000_000;
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, now: () => clock });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    let last: E.BattleState | null = null;
    for (let i = 0; i < 40; i++) {
      const v0 = await svc.current(token);
      if (v0.state.phase === 'result') break;
      if (v0.cast?.awaitingCast) await svc.ready(token, v0.state.idx);
      const v = await svc.current(token);
      if (!v.question) break;
      clock += 6500;
      const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: rightOf(b, v.question) })) as { afterAnswer?: E.BattleState };
      last = res.afterAnswer!;
      clock += 1000;
    }
    const fin = await svc.finalize(token);
    assert.equal(fin.arena?.result, arenaResult(last!.arena!));
    assert.equal(fin.arena?.stars, arenaStars(last!.arena!));
  });
});

describe('Võ Đài (b): switched off, nothing is offered', () => {
  it('the flag is on (Đạt, 01/01/2027)', () => {
    assert.equal(GAME_FLAGS.word_arena, true);
    assert.equal(isGameOn(E.GameMode.WORD_ARENA), true);
  });

  it('in the games on, a play choice, a lesson game (Giao bài)', () => {
    assert.ok(gamesOn().includes(E.GameMode.WORD_ARENA));
    assert.ok(PLAY_CHOICES.some((c) => c.game === E.GameMode.WORD_ARENA), 'registered…');
    assert.ok(playChoicesOn().some((c) => c.game === E.GameMode.WORD_ARENA), '…and offered');
    assert.ok(lessonGames().includes('word_arena'));
    assert.equal(normalizeLessonGame('word_arena'), 'word_arena');
    assert.equal(normalizeLessonGame('arena'), 'word_arena');
    assert.ok(!LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'word_arena'));
  });

  it('a battle saved as Võ Đài plays as Võ Đài now; the home page marks the games off "Sắp có"', () => {
    const cfg = withPlayableGame({ gameMode: E.GameMode.WORD_ARENA as E.GameMode | null, scenarioKey: null as string | null });
    assert.equal(cfg.gameMode, E.GameMode.WORD_ARENA);
    assert.match(readFileSync('src/components/home/homeData.ts', 'utf8'), /PLAY_CHOICES\.filter\(\(c\) => c\.game\)\.map[\s\S]*on: open\.has\(c\.id\)/);
  });

  it('the name is "Võ Đài Từ Vựng", last in the list after Đại chiến Boss', () => {
    assert.equal(E.GAME_MODES[E.GameMode.WORD_ARENA].nameVi, 'Võ Đài Từ Vựng');
    const ids = Object.values(E.GameMode);
    assert.equal(ids[ids.length - 4], 'word_arena');
    assert.equal(ids[ids.length - 5], 'boss_raid');
  });
});

describe('Võ Đài (c): "?thu-vo-dai=1" while the flag is off', () => {
  it('the switch reads the page address', () => {
    assert.equal(ARENA_TRY_PARAM, 'thu-vo-dai');
    assert.equal(arenaTryAsked('1'), false, 'the flag is on: nothing to try');
    assert.equal(arenaTryAsked('1', false), true);
    assert.equal(arenaTryAsked('1', true), false, 'once the game is on, nothing to try');
    assert.equal(arenaTryAsked(null), false);
    assert.equal(arenaTryAsked('0'), false);
  });

  it('flag on: the try switch is ignored on a classic battle; a Võ Đài battle plays by arena rules', async () => {
    const b = battle(20, 3, E.GameMode.BOSS_RAID);
    const trySvc = createSessionService({ loadBattle: async () => b, storeFor: () => new MemorySessionStore(), persistResult: async () => true, now: () => 1 });
    const ignored = await trySvc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryArena: true } });
    assert.equal(ignored.view.state.arena, undefined, 'flag on: ?thu-vo-dai=1 is ignored');
    const tried = await playMatch(battle(20, 3), () => 'right');
    assert.equal(tried.started.view.state.arena?.round, 1);
    assert.equal(tried.started.view.state.questionTime, 6, 'cấp độ 3: 6 s');
    assert.equal(tried.fin.arena?.result, 'won');

    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => new MemorySessionStore(), persistResult: async () => true, now: () => 1 });
    const plain = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    assert.equal(plain.view.state.arena, undefined, 'without the switch: the battle as before');
  });

  it('never for Boat Race; the tried battle keeps its questions', () => {
    const b = battle(10, 2, E.GameMode.KAYAK_RUSH_3D);
    const t = arenaTryBattle(b);
    assert.equal(t.config.gameMode, E.GameMode.WORD_ARENA);
    assert.equal(t.config.mode, 'gamified');
    assert.equal(t.questions, b.questions);
    assert.equal(b.config.gameMode, E.GameMode.KAYAK_RUSH_3D, 'the battle itself is not changed');
  });
});

describe('Võ Đài (d): seconds per question', () => {
  it('by cấp độ: 0–2 → 8 s, 3–4 → 6 s, 5 → 5 s', () => {
    const got = ([0, 1, 2, 3, 4, 5] as E.DifficultyLevel[]).map((level) => arenaQuestionSeconds({ level }));
    assert.deepEqual(got, [8, 8, 8, 6, 6, 5]);
  });

  it("the tutor's own time wins, never under 5 s", () => {
    assert.equal(arenaQuestionSeconds({ level: 1, secondsPerQuestion: 12 }), 12);
    assert.equal(arenaQuestionSeconds({ level: 5, secondsPerQuestion: 9 }), 9);
    assert.equal(arenaQuestionSeconds({ level: 1, secondsPerQuestion: 3 }), 5);
    assert.ok(arenaQuestionSeconds({ level: 5 }) >= 5);
  });

  it('only Võ Đài gets them: the context and the first question', async () => {
    assert.equal(contextFor(battle(20, 3), null, 's').arenaSeconds, 6);
    assert.equal(contextFor(battle(20, 3, E.GameMode.BOSS_RAID), null, 's').arenaSeconds, undefined);
    const b = battle(20, 5);
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => new MemorySessionStore(), persistResult: async () => true, now: () => 1 });
    const { view } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    assert.equal(view.state.questionTime, 5);
  });
});
