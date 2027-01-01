import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as E from '../src/engine';
import { CHESS_TRY_PARAM, GAME_FLAGS, chessTryAsked, isGameOn } from '../src/config/gameFlags';
import { PLAY_CHOICES, choiceOf, playChoicesOn, settingsFor } from '../src/config/playChoices';
import { createSessionService, type SessionView } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { legalMoves, moveToUci, toFen } from '../src/engine/chess';
import { chessBotAnswersCorrectly } from '../src/engine/chessBot';
import { CHESS_TRY_BOT_LEVEL, type ChessPlayed } from '../src/server/chessSession';
import { sessionApi } from '../src/client/sessionApi';
import { BOT_THINK_MS, VERDICT_MS } from '../src/components/games/chess/chessPlay';
import {
  CHESS_SEND_AFTER_MS,
  chessResultCard,
  chessStars,
  chessStep,
  extendTimeline,
  moveDueMs,
  moveLeftMs,
  onMoveError,
  questionLeftMs,
  revealStep,
  silentTimeout,
} from '../src/components/games/chess/chessServerPlay';

// Cờ vua PR 4c (20/12/2026): the device's side of a game kept by the server (`?thu-co-vua=1`).
// The client's driver is pure (chessServerPlay.ts); here it runs against the real session service.

const nodeCrypto = createRequire(__filename)('node:crypto') as { randomUUID: () => string };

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

function battle(id = 'cv-connect'): LoadedBattle {
  const questions = E.fallbackPayload(12, 'covua-connect').questions.map((q, i) => ({ ...q, id: i + 1 }));
  return { id, code: 'CVCON', topic: 'Cờ', config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: 'homework', level: 3, classCode: 'L5A' }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô', tutorId: 't' };
}

function service(b: LoadedBattle) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const svc = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => store, persistResult: async () => true, now: () => clock.t });
  return { svc, clock, store };
}

// Cờ vua on since 01/01/2027: the try (?thu-co-vua=1) only starts while the flag is off, so the start
// turns it off for its call and puts it back.
const start = async (s: ReturnType<typeof service>, b: LoadedBattle, sid: string) => {
  const was = GAME_FLAGS.chess;
  GAME_FLAGS.chess = false;
  try {
    return await withIds([sid], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k', castFlow: true, ...{ tryChess: true } }));
  } finally {
    GAME_FLAGS.chess = was;
  }
};

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

/** A session id whose bot answers its first turns as `want` says (level 2, the try's). */
function sidWhere(b: LoadedBattle, want: boolean[]): string {
  for (let i = 0; i < 20_000; i++) {
    const sid = `cc-${i}`;
    if (want.every((w, k) => chessBotAnswersCorrectly(CHESS_TRY_BOT_LEVEL, `${b.id}:0:${sid}`, k) === w)) return sid;
  }
  throw new Error('no session id');
}

describe('Cờ vua PR 4c: tryChess reaches the server', () => {
  it('the route and sessionApi.start pass tryChess on; the start opens a tried game', async () => {
    const route = readFileSync('app/api/session/route.ts', 'utf8');
    assert.match(route, /\.\.\.\{ tryChess: body\.tryChess \}/);
    const sent: unknown[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ token: 't', view: {} }), { status: 200 });
    }) as unknown as typeof fetch;
    try {
      await sessionApi.start({ battleId: 'demo', variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k', castFlow: true, tryChess: true });
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal((sent[0] as { tryChess?: boolean }).tryChess, true);
    const b = battle();
    const s = service(b);
    const { view } = await start(s, b, 'cc-start');
    assert.ok(view.chess, 'a Cờ vua view');
    assert.equal(view.chess!.minutes, 10);
    assert.equal(view.chess!.level, 2);
    assert.equal(chessStep(view, 0), 'serve', 'the first question is asked for');
  });
});

describe('Cờ vua PR 4c: the device plays a game with the server', () => {
  it('serve → answer right → move → the bot; wrong = the turn passes; the boards match the server', async () => {
    const b = battle();
    const sid = sidWhere(b, [true, false]);
    const s = service(b);
    const { token } = await start(s, b, sid);
    let v: SessionView = await s.svc.current(token);
    let shown = 0;
    let t = extendTimeline(null, v.chess!.played);

    // Turn 1: right, then a move; the bot answers right and moves.
    assert.equal(chessStep(v, shown), 'serve');
    v = await s.svc.ready(token, v.state.idx);
    assert.equal(chessStep(v, shown), 'ask');
    s.clock.t += 1500;
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) })) as { view: SessionView }).view;
    assert.equal(chessStep(v, shown), 'move');
    const uci = moveToUci(legalMoves(t.states[0])[0]);
    const moved = await s.svc.chessMove(token, { ply: v.chess!.ply, uci });
    assert.equal(moved.applied, true);
    v = moved.view;
    t = extendTimeline(t, v.chess!.played);
    assert.equal(chessStep(v, shown), 'animate', 'the bot\'s turn is shown first');
    // The bot's turn at its pace: thinking, then its verdict, then the move.
    let r = revealStep(v.chess!.played, shown, null, 0);
    assert.equal(r.shown, 1, 'the student\'s move at once');
    assert.equal(r.stage?.kind, 'think');
    r = revealStep(v.chess!.played, r.shown, r.stage, BOT_THINK_MS - 1);
    assert.equal(r.stage?.kind, 'think');
    r = revealStep(v.chess!.played, r.shown, r.stage, BOT_THINK_MS);
    assert.deepEqual(r.stage, { kind: 'verdict', at: BOT_THINK_MS, right: true });
    r = revealStep(v.chess!.played, r.shown, r.stage, BOT_THINK_MS + VERDICT_MS);
    assert.equal(r.shown, 2);
    shown = r.shown;
    assert.equal(toFen(t.states[shown]), v.chess!.fen, 'the board rebuilt here = the server\'s');
    assert.equal(t.log.length, 2);
    assert.ok(t.log.every((e) => e.san.length >= 2), 'the moves come with their SAN');

    // Turn 2: wrong: the turn passes, the bot (wrong too) passes back.
    assert.equal(chessStep(v, shown), 'serve');
    v = await s.svc.ready(token, v.state.idx);
    const n = v.question!.options!.length;
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: (rightOf(b, v.question!) + 1) % n })) as { view: SessionView }).view;
    t = extendTimeline(t, v.chess!.played);
    assert.deepEqual(v.chess!.played.slice(2).map((p) => [p.by, p.uci]), [['w', null], ['b', null]]);
    shown = revealStep(v.chess!.played, shown, { kind: 'verdict', at: 0, right: false }, VERDICT_MS).shown;
    assert.equal(shown, 4);
    assert.equal(toFen(t.states[4]), v.chess!.fen);
  });

  it('a reload rebuilds the same boards from the server, all at once', async () => {
    const b = battle();
    const s = service(b);
    const { token } = await start(s, b, sidWhere(b, [true]));
    let v = await s.svc.ready(token, (await s.svc.current(token)).state.idx);
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) })) as { view: SessionView }).view;
    const live = extendTimeline(null, v.chess!.played);
    v = (await s.svc.chessMove(token, { ply: v.chess!.ply, uci: moveToUci(legalMoves(live.states[0])[0]) })).view;
    const stepByStep = extendTimeline(live, v.chess!.played);
    // The page reloaded: one read, the whole game.
    const again = await s.svc.current(token);
    const fresh = extendTimeline(null, again.chess!.played);
    assert.deepEqual(fresh.states.map(toFen), stepByStep.states.map(toFen));
    assert.equal(toFen(fresh.states.at(-1)!), again.chess!.fen);
    // A list that is not the start of the same game is rebuilt from the start.
    const other: ChessPlayed[] = [{ by: 'w', uci: null, san: null }];
    assert.equal(extendTimeline(stepByStep, other).states.length, 2);
  });

  it('the same move twice (two tabs) answers the current board; a wrong ply = 409 = read again, no red error', async () => {
    const b = battle();
    const s = service(b);
    const { token } = await start(s, b, sidWhere(b, [true]));
    let v = await s.svc.ready(token, (await s.svc.current(token)).state.idx);
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) })) as { view: SessionView }).view;
    const ply = v.chess!.ply;
    const uci = moveToUci(legalMoves(extendTimeline(null, v.chess!.played).states.at(-1)!)[0]);
    const first = await s.svc.chessMove(token, { ply, uci });
    assert.equal(first.applied, true);
    const second = await s.svc.chessMove(token, { ply, uci });
    assert.equal(second.applied, false);
    assert.equal(second.repeat, true);
    assert.equal(second.view.chess!.fen, first.view.chess!.fen);
    await assert.rejects(s.svc.chessMove(token, { ply: first.view.chess!.ply + 5, uci }), (e: { status?: number }) => onMoveError(e.status ?? 0) === 'reload');
    assert.equal(onMoveError(500), 'error');
  });

  it('a silent clock is sent: the question as an answer -1, the move past the server\'s allowance, a promotion as a Queen', async () => {
    assert.equal(silentTimeout('question', 1, null), null);
    assert.equal(silentTimeout('question', 0, null), 'answer');
    assert.equal(silentTimeout('move', 0, null), null, 'not before the server takes it as late');
    assert.equal(silentTimeout('move', -CHESS_SEND_AFTER_MS, null), 'pass');
    assert.equal(silentTimeout('move', 0, 'e7e8'), 'promote', 'the promotion waiting goes as it is: the server makes it a Queen');
    assert.ok(CHESS_SEND_AFTER_MS > E.TIMEOUT_GRACE_MS);

    // The move's 60 s run out with nothing sent: `ready` passes the turn and serves the next question.
    const b = battle();
    const s = service(b);
    const { token } = await start(s, b, sidWhere(b, [false]));
    let v = await s.svc.ready(token, (await s.svc.current(token)).state.idx);
    assert.ok(questionLeftMs(v, 0, 0) > 0);
    assert.equal(moveLeftMs(v, 0, 0), 60_000, 'no move clock before a right answer: the full 60 s');
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) })) as { view: SessionView }).view;
    assert.equal(chessStep(v, v.chess!.played.length), 'move');
    s.clock.t += 60_000 + CHESS_SEND_AFTER_MS;
    assert.equal(silentTimeout('move', moveDueMs(v, 0, 60_000 + CHESS_SEND_AFTER_MS), null), 'pass');
    v = await s.svc.ready(token, v.state.idx);
    assert.deepEqual(v.chess!.played.map((p) => [p.by, p.uci]), [['w', null], ['b', null]]);
    assert.ok(v.question, 'and the next question is served');
  });
});

describe('Cờ vua PR 4c: the result card', () => {
  it('stars as starsFor: won ≥ 80 % = 3; won < 80 %, or not won ≥ 60 % = 2; else 1; a draw is not a win', () => {
    assert.equal(chessStars({ result: 'won', correct: 8, answered: 10 }), 3);
    assert.equal(chessStars({ result: 'won', correct: 7, answered: 10 }), 2);
    assert.equal(chessStars({ result: 'lost', correct: 6, answered: 10 }), 2);
    assert.equal(chessStars({ result: 'draw', correct: 6, answered: 10 }), 2);
    assert.equal(chessStars({ result: 'draw', correct: 10, answered: 10 }), 2, 'a draw never gets 3');
    assert.equal(chessStars({ result: 'lost', correct: 5, answered: 10 }), 1);
    assert.equal(chessStars({ result: 'won', correct: 0, answered: 0 }), 2);
  });

  it('a resigned game: the server\'s outcome, the same stars on the card', async () => {
    const b = battle();
    const s = service(b);
    const { token } = await start(s, b, sidWhere(b, [true]));
    let v = await s.svc.ready(token, (await s.svc.current(token)).state.idx);
    v = ((await s.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) })) as { view: SessionView }).view;
    v = (await s.svc.chessOffer(token, 'resign')).view;
    assert.equal(chessStep(v, v.chess!.played.length), 'finalize');
    const fin = await s.svc.finalize(token);
    assert.ok(fin.chess);
    const card = chessResultCard(fin.chess!);
    assert.equal(card.result, 'lost');
    assert.equal(card.stars, chessStars(fin.chess!));
    assert.equal(card.stars, 2, '1 of 1 right (100 %), lost = 2');
    assert.match(card.lines[0], /1\/1/);
  });
});

describe('Cờ vua PR 4c: the try card and the flag', () => {
  it('the flag stays off: no Cờ vua in Giao bài nor in the games list; the card only with ?thu-co-vua=1', () => {
    assert.equal(GAME_FLAGS.chess, true, 'on since 01/01/2027');
    assert.equal(isGameOn(E.GameMode.CHESS), true, 'on since 01/01/2027');
    assert.ok(PLAY_CHOICES.some((c) => c.id === 'covua'), 'listed, for when the flag is on');
    assert.ok(playChoicesOn().some((c) => c.id === 'covua'), 'pickable: on since 01/01/2027');
    assert.deepEqual(settingsFor('covua', 'homework'), { scenario: 'homework', mode: 'gamified', gameMode: E.GameMode.CHESS });
    assert.equal(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: E.GameMode.CHESS }).choice, 'covua', 'on since 01/01/2027: shown as Cờ vua');

    assert.equal(CHESS_TRY_PARAM, 'thu-co-vua');
    assert.equal(chessTryAsked('1', false), true);
    assert.equal(chessTryAsked(null, false), false);
    assert.equal(chessTryAsked('1', true), false, 'once on, no try card');
    const landing = readFileSync('src/components/home/HomePage.tsx', 'utf8');
    assert.match(landing, /\{!isGameOn\('chess'\) && <CoVuaTryCard /);
    const card = readFileSync('src/components/games/chess/CoVuaTryCard.tsx', 'utf8');
    assert.match(card, /chessTryAsked\(new URLSearchParams\(window\.location\.search\)\.get\(CHESS_TRY_PARAM\)\)/);
    assert.match(card, /if \(!asked\) return null;/);
    assert.match(card, /\/student\/demo\?\$\{CHESS_TRY_PARAM\}=1/);
    const arena = readFileSync('src/components/BattleArena.tsx', 'utf8');
    assert.match(arena, /if \(chessGame\) return <ChessServerMatch /);
    assert.match(arena, /const chessGame = \(world === ChessGameMode\.CHESS && gamified\) \|\| chessTry;/);
  });

  it('G15 on the new screens: buttons ≥ 44 px, the name field 16 px, no banned colour classes', () => {
    for (const f of ['src/components/games/chess/ChessServerMatch.tsx', 'src/components/games/chess/CoVuaTryCard.tsx']) {
      const src = readFileSync(f, 'utf8');
      assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
      for (const m of src.matchAll(/<(button|Link)\b[\s\S]*?className="([^"]*)"/g)) assert.match(m[2], /min-h-1[1-9]|min-h-12/, `${f}: ${m[0].slice(0, 60)}`);
    }
    const match = readFileSync('src/components/games/chess/ChessServerMatch.tsx', 'utf8');
    assert.match(match, /<input[\s\S]*?className="[^"]*text-base/);
  });
});
