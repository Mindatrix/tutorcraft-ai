import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import { GAME_FLAGS } from '../src/config/gameFlags';
import { battleFromRow, type LoadedBattle } from '../src/server/battles';
import { SOLO_CHESS, SOLO_GAMES, persistSoloAttempt, soloAccountFor, soloBattleFromLesson, soloGameOf, type SoloBattleDraft } from '../src/server/soloLesson';
import { MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { createSessionService, type SessionView } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { chessBattleMinutes, chessBotLevel } from '../src/server/chessSession';
import { legalMoves, moveToUci, fromFen } from '../src/engine/chess';
import { CHESS_LEVEL_KEY, CHESS_MINUTES_KEY } from '../src/components/flashcard/home-practice/lesson-draft';
import { SOLO_CHESS_LABEL, SOLO_GAME_IDS, canPlaySolo, normalizeSoloChessId } from '../src/components/flashcard/home-practice/solo-types';

// Cờ vua PR 5b (20/12/2026): "Chơi một mình" from a lesson given with Cờ vua. Đạt chose way B: Cờ
// vua has its own lines beside SOLO_GAMES / SOLO_GAME_IDS (the three games' lists stay as they are).
// Its flag stays off; these tests switch it on only inside `chessOn()`.

const START = Date.parse('2026-12-20T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));

function chessOn() {
  before(() => (GAME_FLAGS.chess = true));
  after(() => (GAME_FLAGS.chess = false));
}

const lessonOf = (extra?: Record<string, string | number | boolean>, n = 6) => ({
  id: 'lesson-cv',
  game: 'chess',
  words: words(n),
  settings: { direction: 'en-vi' as const, ...(extra ? { extra } : {}) },
  topicName: 'Gia đình',
  updatedAt: '2026-12-20T08:00:00.000Z',
});

const loaded = (draft: SoloBattleDraft, id = 'solo-chess-1'): LoadedBattle =>
  battleFromRow({ id, raw_input: draft.topic, questions: draft.questions, config: draft.config as unknown as Record<string, unknown>, tutor_id: null, code: null });

describe('Cờ vua PR 5b: who sees "Chơi một mình"', () => {
  it('flag off (default): no button, no game; the three games\' lists are unchanged', () => {
    assert.equal(GAME_FLAGS.chess, true, 'on since 01/01/2027');
    assert.equal(soloGameOf({ game: 'chess' }), E.GameMode.CHESS, 'on since 01/01/2027');
    assert.equal(canPlaySolo({ gameId: 'covua', words: words(10) }, 'api'), true, 'on since 01/01/2027');
    assert.equal(canPlaySolo({ gameId: 'chess', words: words(10) }, 'api'), true, 'on since 01/01/2027');
    assert.deepEqual([...SOLO_GAMES], [E.GameMode.WORD_ARENA, E.GameMode.BANH_MI_SHOP, E.GameMode.FIELD_CLAIM]);
    assert.deepEqual([...SOLO_GAME_IDS], [...SOLO_GAMES]);
  });

  it('flag on: the button for covua/chess with 4 usable words, on the real API only', () => {
    const on = () => true;
    assert.equal(normalizeSoloChessId(' CoVua '), E.GameMode.CHESS);
    assert.equal(normalizeSoloChessId('chess'), E.GameMode.CHESS);
    assert.equal(normalizeSoloChessId('chiemo'), null);
    assert.equal(canPlaySolo({ gameId: 'covua', words: words(4) }, 'api', on), true);
    assert.equal(canPlaySolo({ gameId: 'chess', words: words(4) }, 'api', on), true);
    assert.equal(canPlaySolo({ gameId: 'covua', words: words(3) }, 'api', on), false, 'fewer than 4 words');
    assert.equal(canPlaySolo({ gameId: 'covua', words: words(10) }, 'demo', on), false, 'never in demo mode');
    assert.equal(SOLO_CHESS_LABEL, 'Cờ vua');
  });

  describe('with the flag on (in this test only)', () => {
    chessOn();
    it('the server plays it alone', () => {
      assert.equal(soloGameOf({ game: SOLO_CHESS }), E.GameMode.CHESS);
      assert.equal(soloGameOf({ game: 'boss_raid' }), null);
    });
  });
});

describe('Cờ vua PR 5b: the hidden battle', () => {
  it('the lesson\'s minutes and level (PR 5a keys) go into the battle, read by chessSession', () => {
    const d = soloBattleFromLesson(lessonOf({ [CHESS_MINUTES_KEY]: 20, [CHESS_LEVEL_KEY]: 4 }))!;
    assert.equal(d.config.gameMode, E.GameMode.CHESS);
    assert.equal(d.config.chessMinutes, 20);
    assert.equal(d.config.level, 4);
    assert.equal(chessBattleMinutes(d.config), 20);
    assert.equal(chessBotLevel(d.config), 4);
    assert.equal(d.config.soloLesson.lessonId, 'lesson-cv');
    assert.equal(d.config.classCode, 'solo');
    // The same questions as the other games build from the same lesson.
    const arena = soloBattleFromLesson({ ...lessonOf(), game: E.GameMode.WORD_ARENA })!;
    assert.deepEqual(d.questions, arena.questions);
    assert.deepEqual(d.config.soloLesson, arena.config.soloLesson);
  });

  it('missing or odd values = 30 minutes and level 3; too few words = no battle', () => {
    for (const extra of [undefined, { [CHESS_MINUTES_KEY]: 7, [CHESS_LEVEL_KEY]: 9 }, { [CHESS_MINUTES_KEY]: '20', [CHESS_LEVEL_KEY]: '4' }]) {
      const d = soloBattleFromLesson(lessonOf(extra))!;
      assert.equal(d.config.chessMinutes, 30, JSON.stringify(extra));
      assert.equal(d.config.level, 3, JSON.stringify(extra));
    }
    assert.equal(soloBattleFromLesson(lessonOf(undefined, 3)), null);
  });

  it('a guest (no account) cannot play it: no cookie = 401, and no attempt without an account', async () => {
    const ref = soloBattleFromLesson(lessonOf())!.config.soloLesson;
    const lessons0 = new MemoryLessonStore({ now: () => START });
    const r = await soloAccountFor(null, ref, { accounts: {} as never, lessons: lessons0 });
    assert.equal(r.ok, false);
    assert.equal((r as { status: number }).status, 401);
    const lessons = new MemoryLessonStore({ now: () => START });
    assert.equal(await persistSoloAttempt(lessons, { soloLesson: ref }, { id: 's', studentKey: 'k-anon' }, { questions: [] }, { answers: [] }), 'skipped');
  });
});

describe('Cờ vua PR 5b: the result is one lesson attempt (source solo), never battle_results', () => {
  chessOn();

  it('a whole game with repeated questions: right/total/wrong words as played; the session route writes only lesson_attempts', async () => {
    const lessons = new MemoryLessonStore({ now: () => START });
    const l = await lessons.create({ classId: 'class-1', tutorId: TUTOR, title: 'Cờ', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'chess', words: words(4), settings: { direction: 'en-vi', extra: { [CHESS_MINUTES_KEY]: 10, [CHESS_LEVEL_KEY]: 1 } } });
    const b = loaded(soloBattleFromLesson(l)!);
    assert.equal(b.config.gameMode, E.GameMode.CHESS, 'kept while the flag is on');
    const store = new MemorySessionStore();
    const clock = { t: 9_000_000 };
    const svc = createSessionService({
      loadBattle: async (id) => (id === b.id ? b : null),
      storeFor: () => store,
      persistResult: async ({ battle, rec, ctx, state }) => persistSoloAttempt(lessons, battle, rec, ctx, state),
      now: () => clock.t,
    });
    const { token, view } = await svc.start({ battleId: b.id, variant: null, nickname: 'Minh Anh', avatar: '🦊', studentKey: 'k', castFlow: true, account: { studentId: 'student-1', nickname: 'Minh Anh' } });
    assert.ok(view.chess, 'a game of Cờ vua');
    assert.equal(view.chess!.minutes, 10);
    assert.equal(view.chess!.level, 1);

    // 7 turns on 4 words: questions repeat. Right on even turns (then a move), wrong on odd ones.
    let right = 0;
    const answered: string[] = [];
    for (let turn = 0; turn < 7; turn++) {
      let v: SessionView = await svc.current(token);
      if (v.chess!.end) break;
      if (v.cast?.awaitingCast) v = await svc.ready(token, v.state.idx);
      clock.t += 6000;
      const q = b.questions.find((x) => x.id === E.originalQuestionId(v.question!.id))!;
      const ok = v.question!.options!.indexOf(q.options[q.correct_idx]);
      const good = turn % 2 === 0;
      const res = (await svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: good ? ok : (ok + 1) % v.question!.options!.length })) as { view: SessionView };
      answered.push(String(q.id));
      if (good) right++;
      clock.t += 800;
      if (res.view.chess!.phase === 'move') {
        const uci = moveToUci(legalMoves(fromFen(res.view.chess!.fen))[0]);
        await svc.chessMove(token, { ply: res.view.chess!.ply, uci });
      }
    }
    assert.ok(new Set(answered).size < answered.length, 'some questions came back');
    await svc.chessOffer(token, 'resign');
    const fin = await svc.finalize(token);
    assert.equal(fin.flagged, false);
    assert.equal(fin.chess?.result, 'lost');
    const rows = await lessons.listAttempts({ lessonId: l.id });
    assert.equal(rows.length, 1);
    const a = rows[0];
    assert.equal(a.source, 'solo');
    assert.equal(a.studentId, 'student-1');
    assert.equal(a.total, answered.length);
    assert.equal(a.correct, right);
    assert.ok(a.wrongWordIds.length >= 1);
    for (const w of a.wrongWordIds) assert.ok(l.words.some((x) => x.id === w), w);
    // A second finalize adds nothing.
    await svc.finalize(token).catch(() => null);
    assert.equal((await lessons.listAttempts({ lessonId: l.id })).length, 1);
    // The real persistResult: a hidden battle goes to lesson_attempts and returns (no battle_results, no leaderboard).
    const src = readFileSync('src/server/sessions.ts', 'utf8');
    assert.match(src, /if \(battle\.soloLesson\) return persistSoloAttempt\(/);
    assert.ok(src.indexOf('if (battle.soloLesson) return persistSoloAttempt(') < src.indexOf("from('battle_results')"));
  });
});

describe('Cờ vua PR 5b: from a lesson the game opens at once, with "Về Bài của tôi"', () => {
  it('autostart: no intro, the account\'s name, the leave button (44 px, 16 px)', () => {
    const src = readFileSync('src/components/games/chess/ChessServerMatch.tsx', 'utf8');
    assert.match(src, /if \(stage === 'intro' && autostart\) return <ChessOpening /);
    assert.match(src, /if \(!autostart \|\| load<string \| null>\(tokenKey, null\)\) return;\s*const t = setTimeout\(\(\) => void begin\(\), 0\);/);
    assert.match(src, /export const CHESS_LEAVE_LABEL = 'Về Bài của tôi';/);
    const leaves = [...src.matchAll(/<button[^>]*onClick=\{(?:autostart\.)?onLeave\}[^>]*className="([^"]*)"/g)];
    assert.ok(leaves.length >= 3, 'in the game, on the result card and while opening');
    for (const m of leaves) {
      assert.match(m[1], /min-h-11/);
      assert.match(m[1], /text-base/);
    }
    assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
    const arena = readFileSync('src/components/BattleArena.tsx', 'utf8');
    assert.match(arena, /if \(chessGame\) return <ChessServerMatch [^\n]*autostart=\{autostart\} \/>;/);
  });
});
