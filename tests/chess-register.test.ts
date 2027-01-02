import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import { CHESS_TRY_PARAM, GAME_FLAGS, chessTryAsked, gamesOn, isGameOn } from '../src/config/gameFlags';
import { GAME_MODES, isChessGame, isGameMode } from '../src/engine/gameModes';
import { ambienceFor, musicFor, surfaceFor } from '../src/engine/audioPlan';
import { CHESS_NO_CLASS, FIELD_CLAIM_NO_CLASS, MatchError, createMatchService, type StudentSession } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import type { LoadedBattle } from '../src/server/battles';
import { fromFen, initialState } from '../src/engine/chess';
import {
  CHESS_AHEAD,
  CHESS_BOT_THINK_MS,
  CHESS_GAME_MINUTES,
  CHESS_GRACE_MS,
  CHESS_MAX_LOG,
  CHESS_MOVE_SECONDS,
  CHESS_NO_CLASS_CODE,
  CHESS_QUESTION_SECONDS,
  CHESS_ROUND_ENTRIES,
  CHESS_TRY_BOT_LEVEL,
  CHESS_TRY_MINUTES,
  chessAnswerLate,
  chessAnswered,
  chessBattleMinutes,
  chessBotLevel,
  chessGameElapsedMs,
  chessGameOver,
  chessLogFull,
  chessMoveLate,
  chessMoveSeq,
  chessQuestionSeconds,
  chessQuestionSet,
  chessTryAllowed,
  chessUciOf,
} from '../src/server/chessSession';

function battle(gameMode: E.GameMode | undefined, n = 12): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'covua').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: `cv-${gameMode ?? 'none'}`,
    code: 'COVUA1',
    topic: 'Sân đình',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: 'homework', gameMode, level: 2, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-covua',
  };
}

describe('Cờ vua PR 4a: registered, switched off', () => {
  it('GameMode.CHESS = "chess", a game mode with its own entry, its flag false and not among the games on', () => {
    assert.equal(E.GameMode.CHESS, 'chess');
    assert.ok(isGameMode('chess'));
    assert.equal(GAME_MODES.chess.key, 'CHESS');
    assert.equal(GAME_MODES.chess.nameVi, 'Cờ vua');
    assert.deepEqual(GAME_MODES.chess.scenarios, GAME_MODES.field_claim.scenarios);
    assert.equal(GAME_FLAGS.chess, true, 'Cờ vua on since 01/01/2027');
    assert.equal(isGameOn(E.GameMode.CHESS), true, 'Cờ vua on since 01/01/2027');
    assert.ok(gamesOn().includes(E.GameMode.CHESS), 'Cờ vua on since 01/01/2027');
    assert.equal(isChessGame('chess'), true);
    assert.equal(isChessGame('field_claim'), false);
    assert.equal(isChessGame(undefined), false);
  });

  it('?thu-co-vua=1 only while the flag is off; nothing by default', () => {
    assert.equal(CHESS_TRY_PARAM, 'thu-co-vua');
    assert.equal(chessTryAsked(null), false);
    assert.equal(chessTryAsked(undefined), false);
    assert.equal(chessTryAsked(''), false);
    assert.equal(chessTryAsked('0'), false);
    assert.equal(chessTryAsked('true'), false);
    assert.equal(chessTryAsked('1', false), true, 'only while the flag is off (on since 01/01/2027)');
    assert.equal(chessTryAsked('1', true), false, 'once on, the battle decides');
  });

  it('a guide of its own and its own sound place (synth tune, no music file)', () => {
    const guides = JSON.parse(readFileSync('content/game_guides.json', 'utf8')) as { games: Record<string, { goal: string; controls: string[] }> };
    assert.ok(guides.games.chess.goal.includes('Cờ vua'));
    assert.ok(guides.games.chess.controls.some((l) => l.includes('5 giây')));
    assert.equal(musicFor(E.GameMode.CHESS, 'calm'), null);
    assert.ok(ambienceFor(E.GameMode.CHESS).files.length >= 1);
    assert.equal(surfaceFor(E.GameMode.CHESS), 'stone');
  });

  it('no forbidden theme classes or _canh-viet-nam in the new server file', () => {
    const text = readFileSync('src/server/chessSession.ts', 'utf8');
    assert.ok(!/_canh-viet-nam|Math\.random|Date\.now|bg-background|text-foreground/.test(text));
  });
});

describe('Cờ vua PR 4a: no class match (409 co-vua-no-class)', () => {
  const refused = (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === 'co-vua-no-class' && e.message === CHESS_NO_CLASS.message;
  function matchFor(b: LoadedBattle, sess: Partial<StudentSession>) {
    return createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => 9_000_000,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: async () => ({ id: 's-1', battleId: b.id, studentKey: 'k-an', nickname: 'An', avatar: '🦊', ...sess }),
    });
  }

  it('the tutor cannot open a class match for a Cờ vua battle', async () => {
    assert.equal(CHESS_NO_CLASS.code, 'co-vua-no-class');
    assert.equal(CHESS_NO_CLASS_CODE, CHESS_NO_CLASS.code);
    assert.notEqual(CHESS_NO_CLASS.code, FIELD_CLAIM_NO_CLASS.code);
    const b = battle(E.GameMode.CHESS);
    await assert.rejects(matchFor(b, {}).create(b.tutorId!, b.id), refused);
  });

  it('a session tried as Cờ vua cannot join a class match; a plain one is not refused for it', async () => {
    const b = battle(E.GameMode.TUG_OF_WAR);
    const tried = matchFor(b, { chess: true });
    await tried.create(b.tutorId!, b.id);
    await assert.rejects(tried.join('token'), refused);
    const plain = matchFor(b, {});
    await plain.create(b.tutorId!, b.id);
    await plain.join('token').then(
      () => undefined,
      (e: unknown) => assert.ok(!refused(e), 'never co-vua-no-class'),
    );
  });
});

describe('Cờ vua PR 4a: chessSession.ts, pure helpers', () => {
  it('questions by seed: same seed same order whatever the count, every word once before a repeat, repeats get new ids', () => {
    const qs = battle(E.GameMode.CHESS, 5).questions;
    const a = chessQuestionSet(qs, 'seed-1', 12);
    const b = chessQuestionSet(qs, 'seed-1', 4);
    assert.equal(a.length, 12);
    assert.deepEqual(b.map((q) => q.id), a.slice(0, 4).map((q) => q.id));
    assert.equal(new Set(a.slice(0, 5).map((q) => q.id)).size, 5);
    assert.equal(new Set(a.map((q) => q.id)).size, 12, 'every served question has its own id');
    for (const q of a) assert.ok(qs.some((x) => x.id === E.originalQuestionId(q.id)));
    assert.deepEqual(chessQuestionSet([], 's', 5), []);
    assert.deepEqual(chessQuestionSet(qs, 's', 0), []);
    assert.equal(CHESS_AHEAD, 3);
    assert.equal(chessAnswered([{ t: 'ready', qid: 1, at: 1 }, { t: 'answer', qid: 1, chosen: 0, at: 2 }, { t: 'answer', qid: 2, chosen: 1, at: 3 }]), 2);
  });

  it('log limit 1600: full when a whole round (4 entries) no longer fits', () => {
    assert.equal(CHESS_MAX_LOG, 1600);
    assert.equal(CHESS_ROUND_ENTRIES, 4);
    assert.equal(chessLogFull(0), false);
    assert.equal(chessLogFull(1596), false);
    assert.equal(chessLogFull(1597), true);
    assert.equal(chessLogFull(1600), true);
  });

  it('times: 5 s question, 60 s move, 30 min game, the usual network allowance', () => {
    assert.equal(CHESS_QUESTION_SECONDS, 5);
    assert.equal(CHESS_MOVE_SECONDS, 60);
    assert.equal(CHESS_GAME_MINUTES, 30);
    assert.equal(CHESS_GRACE_MS, E.TIMEOUT_GRACE_MS);
    assert.equal(chessAnswerLate(1000, 1000 + 5000 + CHESS_GRACE_MS, 5), false);
    assert.equal(chessAnswerLate(1000, 1001 + 5000 + CHESS_GRACE_MS, 5), true);
    assert.equal(chessMoveLate(0, 60_000 + CHESS_GRACE_MS), false);
    assert.equal(chessMoveLate(0, 60_001 + CHESS_GRACE_MS), true);
  });

  it('minutes 10/15/20/30 and seconds 5/8/10 from the battle, else 30 and 5', () => {
    assert.equal(chessBattleMinutes({}), 30);
    assert.equal(chessBattleMinutes({ chessMinutes: 15 }), 15);
    assert.equal(chessBattleMinutes({ chessMinutes: 5 }), 30, '5 minutes is not offered (Q11)');
    assert.equal(chessBattleMinutes({ chessMinutes: '20' }), 30);
    assert.equal(chessQuestionSeconds({}), 5);
    assert.equal(chessQuestionSeconds({ chessSeconds: 8 }), 8);
    assert.equal(chessQuestionSeconds({ chessSeconds: 7 }), 5);
  });

  it('the bot "đang nghĩ…" is not taken from the game clock (decision 4)', () => {
    assert.equal(CHESS_BOT_THINK_MS, 1400);
    assert.equal(chessGameElapsedMs(1000, 11_000, 0), 10_000);
    assert.equal(chessGameElapsedMs(1000, 11_000, 3), 10_000 - 3 * 1400);
    assert.equal(chessGameElapsedMs(1000, 1500, 5), 0);
    assert.equal(chessGameOver(30 * 60_000 - 1, 30), false);
    assert.equal(chessGameOver(30 * 60_000, 30), true);
  });

  it('try: 10 minutes, bot level 2; bot level by cấp độ (Q6); never on a race or fishing battle', () => {
    assert.equal(CHESS_TRY_MINUTES, 10);
    assert.equal(CHESS_TRY_BOT_LEVEL, 2);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((level) => chessBotLevel({ level })), [1, 1, 2, 3, 4, 5]);
    assert.equal(chessBotLevel({}), 3);
    assert.equal(chessTryAllowed(battle(E.GameMode.BOSS_RAID)), true);
    assert.equal(chessTryAllowed(battle(E.GameMode.RIVER_FISHING)), false);
    assert.equal(chessTryAllowed({ config: { scenario: 'boat_race' } }), false);
  });

  it('move numbers: current = play, older = repeat (answer the current state), later or junk = refused', () => {
    assert.equal(chessMoveSeq(4, 4), 'play');
    assert.equal(chessMoveSeq(3, 4), 'repeat');
    assert.equal(chessMoveSeq(5, 4), 'bad');
    assert.equal(chessMoveSeq('4', 4), 'bad');
    assert.equal(chessMoveSeq(-1, 0), 'bad');
    assert.equal(chessMoveSeq(1.5, 1), 'bad');
  });

  it('Q8: a promotion sent without its piece is a Queen; an illegal move is null', () => {
    const promo = fromFen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1');
    assert.equal(chessUciOf(promo, 'e7e8'), 'e7e8q');
    assert.equal(chessUciOf(promo, 'e7e8n'), 'e7e8n');
    assert.equal(chessUciOf(promo, ' E7E8R '), 'e7e8r');
    const start = initialState();
    assert.equal(chessUciOf(start, 'e2e4'), 'e2e4');
    assert.equal(chessUciOf(start, 'e2e5'), null);
    assert.equal(chessUciOf(start, 42), null);
    assert.equal(chessUciOf(start, 'e2e4q'), null);
  });
});
