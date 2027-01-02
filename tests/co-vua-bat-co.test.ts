import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { GAME_FLAGS, chessTryAsked, isGameOn } from '../src/config/gameFlags';
import { ARENA_ROOM_FLAGS, arenaRoomOn } from '../src/config/arenaRoom';
import { LESSON_GAME_OPTIONS } from '../src/components/flashcard/home-practice/lesson-draft';
import { SOLO_LEAVE_LABEL, SOLO_MIN_WORDS, canPlaySolo } from '../src/components/flashcard/home-practice/solo-types';
import { lessonGames, normalizeLessonGame } from '../src/server/lessons';
import { soloGameOf } from '../src/server/soloLesson';
import { homeGames, homeGamesAnswer } from '../src/components/home/homeData';
import { studentGames, studentGamesLine } from '../src/components/student/studentHomeData';
import { CHESS_LEAVE_LABEL, CHESS_SOLO_TALL } from '../src/components/games/chess/ChessServerMatch';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ChessQuestionPanel from '../src/components/games/chess/ChessQuestionPanel';
import { CHESS_SFX } from '../src/components/games/chess/chessSound';
import { extendTimeline, ghostShown, moveGhost, sendShownMove, shownPastOwn, type ChessTimeline, type MoveGhost } from '../src/components/games/chess/chessServerPlay';
import { fromFen, gameStatus, initialState, parseSquare, toFen } from '../src/engine/chess';

// Bật cờ Cờ vua (Đạt, 01/01/2027: played to checkmate on the try page, "Bạn thắng!"), the last of the
// nine games, as Võ Đài (#208), Bánh Mì (#209) and Chiếm Ô (#212): Giao bài and "Chơi một mình" from
// a lesson. No 1-1 room (none of the rooms is on).

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));
const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const MATCH = src('src/components/games/chess/ChessServerMatch.tsx');
const SIDE = src('src/components/games/chess/ChessSidePanel.tsx');
const BATTLE = src('src/components/BattleArena.tsx');
const LOADER = src('src/components/BattleLoader.tsx');
const HOME = src('src/components/home/HomePage.tsx');
const STUDENT = src('src/components/student/StudentHome.tsx');
const PICKER = src('src/components/studio/PlayPicker.tsx');

describe('Cờ vua: flag on', () => {
  it('chess is on, with Võ Đài, Bánh Mì and Chiếm Ô; every 1-1 room stays off', () => {
    assert.equal(GAME_FLAGS.chess, true);
    assert.equal(isGameOn(E.GameMode.CHESS), true);
    for (const g of ['word_arena', 'banh_mi_shop', 'field_claim'] as const) assert.equal(GAME_FLAGS[g], true, g);
    for (const [k, v] of Object.entries(ARENA_ROOM_FLAGS)) assert.equal(v, false, k);
    assert.equal(arenaRoomOn(), false);
  });

  it('the ?thu-co-vua=1 try switch no longer does anything', () => {
    assert.equal(chessTryAsked('1'), false);
    assert.equal(chessTryAsked('1', false), true, 'it only worked while the flag was off');
  });

  it('Giao bài lists Cờ vua ("covua"), and the server accepts it (stored as chess)', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'covua' && g.label === 'Cờ vua'));
    assert.ok(lessonGames().includes('chess'));
    assert.equal(normalizeLessonGame('covua'), 'chess');
    assert.equal(normalizeLessonGame('checkers'), null, 'a game that does not exist is still refused');
  });

  it(`"Chơi một mình": a Cờ vua lesson with ${SOLO_MIN_WORDS}+ usable words (real API only); the server agrees`, () => {
    assert.equal(soloGameOf({ game: 'chess' }), E.GameMode.CHESS);
    for (const gameId of ['covua', 'chess']) {
      assert.equal(canPlaySolo({ gameId, words: words(4) }, 'api'), true, gameId);
      assert.equal(canPlaySolo({ gameId, words: words(3) }, 'api'), false, `${gameId} 3 words`);
      assert.equal(canPlaySolo({ gameId, words: words(10) }, 'demo'), false, `${gameId} demo`);
    }
    assert.equal(canPlaySolo({ gameId: 'covua', words: words(10) }, 'api', (g) => g !== E.GameMode.CHESS), false, 'flag off: no');
  });
});

describe('Cờ vua: 9 playable, 0 coming, no empty "Sắp có"', () => {
  it('the cover, Góc học sinh and the FAQ: 9 / 0, no "0 sắp có"', () => {
    const home = homeGames();
    assert.equal(home.length, 9);
    assert.equal(home.filter((g) => g.on).length, 9);
    assert.equal(home.filter((g) => !g.on).length, 0);
    const student = studentGames();
    assert.equal(student.filter((g) => !g.on).length, 0);
    assert.equal(studentGamesLine(student), '9 trò chơi, 9 chơi thử được ngay');
    assert.equal(homeGamesAnswer(), '9 trò: 9 trò chơi được ngay.');
    assert.doesNotMatch(homeGamesAnswer(), /sắp có/);
    // With one off, the count comes back (the rule, not the words).
    assert.equal(homeGamesAnswer([{ on: true }, { on: false }]), '2 trò: 1 trò chơi được ngay, 1 trò sắp có.');
  });

  it('the "Sắp có" chip, list and count only show when a game is off', () => {
    assert.match(HOME, /\{!g\.on && <span[^>]*>Sắp có<\/span>\}/);
    assert.match(STUDENT, /\{soon\.length > 0 && \(/);
    assert.match(PICKER, /\{games\.length > gamesOpen \? ` · \$\{games\.length - gamesOpen\} sắp có` : ''\}/);
  });
});

describe('Cờ vua alone: a way back on every screen, every button ≥ 48 px', () => {
  it('BattleArena hands the whole autostart (onLeave, leaveLabel) to the chess game', () => {
    assert.match(BATTLE, /if \(chessGame\) return <ChessServerMatch [^>]*autostart=\{autostart\} \/>;/);
    assert.equal(SOLO_LEAVE_LABEL, 'Về Bài của em');
  });

  it('the result: X "Đóng" (44 px) by the sound button, "Ván mới" and "Về Bài của em", ≥ 48 px', () => {
    assert.match(MATCH, /\{\.\.\.\(autostart\?\.onLeave \? \{ solo: \{ leaveLabel: autostart\.leaveLabel \?\? CHESS_LEAVE_LABEL, muted, onToggleMute: toggleMute \} \} : \{\}\)\}/);
    assert.match(MATCH, /\{solo && onLeave \? \(\s*<div className="absolute inset-x-0 top-0 flex justify-end gap-2 px-2 py-2" data-chess-result-corner>/);
    assert.match(MATCH, /onClick=\{onLeave\}\s+aria-label="Đóng"\s+className="flex h-11 min-h-11 w-11 min-w-11 /);
    assert.match(MATCH, /onClick=\{solo\.onToggleMute\}\s+aria-pressed=\{solo\.muted\}\s+className="min-h-11 group-data-\[solo\]\/cv:min-h-12 /);
    assert.match(MATCH, /onClick=\{onAgain\} className="min-h-11 group-data-\[solo\]\/cv:min-h-12 rounded-2xl bg-lime-200[^"]*">\s*Ván mới/);
    assert.match(MATCH, /\{solo\?\.leaveLabel \?\? CHESS_LEAVE_LABEL\}/);
    assert.equal(CHESS_SOLO_TALL, 'group-data-[solo]/cv:min-h-12');
    assert.equal(CHESS_LEAVE_LABEL, 'Về Bài của tôi', 'only when no label is given');
  });

  it('48 px only alone: the root carries data-solo when autostart is given, the try page keeps 44 px', () => {
    assert.match(MATCH, /className="cv-root group\/cv [^"]*" data-chess-server data-solo=\{autostart \? '' : undefined\}>/);
    assert.match(MATCH, /className="cv-root group\/cv [^"]*" data-chess-opening data-solo="">/);
    const tall = (MATCH.match(/className="(?:mt-2 )?min-h-11 group-data-\[solo\]\/cv:min-h-12 /g) ?? []).length;
    assert.equal(tall, 6, 'mute, leave while playing, leave at the opening, result mute, Ván mới, Về Bài của em');
  });

  it('while playing and at the opening: the way back reads "Về Bài của em"; the side panel 48 px', () => {
    assert.match(MATCH, /className="min-h-11 group-data-\[solo\]\/cv:min-h-12 rounded-2xl bg-slate-950\/85[^"]*"\s+data-chess-leave\s*>\s*\{autostart\.leaveLabel \?\? CHESS_LEAVE_LABEL\}/);
    assert.match(MATCH, /onLeave=\{autostart\.onLeave\} leaveLabel=\{autostart\.leaveLabel\} \/>/);
    assert.equal((SIDE.match(/className="(?:flex )?min-h-11 group-data-\[solo\]\/cv:min-h-12 /g) ?? []).length, 4, 'the moves toggle, Xin hoà, Xin thua, Lật bàn');
  });

  it('an error or no network before the game: a link back (BattleLoader, shared)', () => {
    assert.match(LOADER, /<Link href=\{leaveHref\} className="[^"]*min-h-12[^"]*" data-loader-back>\s*\{autostart\?\.leaveLabel \?\? 'Quay lại'\}/);
  });

  it('the Cờ vua screens never say Boss, HP or "hạ Boss"', () => {
    for (const f of ['ChessServerMatch', 'ChessSidePanel', 'ChessQuestionPanel', 'ChessPlayerBar', 'chessServerPlay', 'chessPlay']) {
      const p = `src/components/games/chess/${f}.${f.startsWith('chess') ? 'ts' : 'tsx'}`;
      assert.doesNotMatch(src(p), /boss|\bHP\b/i, p);
    }
  });
});

// Đạt (01/01/2027, the report's item 6): the Cờ vua question answers at once when tapped, as the other
// games after #211: "Đã chọn" and a tick, a short tick sound, every answer locked, a second tap sends
// nothing; right or wrong only once the server answers.
describe('Cờ vua: an answer tapped shows at once, right or wrong waits for the server', () => {
  const question = { kind: 'Câu hỏi', word: 'cat', options: ['mèo', 'chó', 'gà', 'vịt'], right: -1 };
  const panel = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(createElement(ChessQuestionPanel, { question, number: 3, chosen: null, graded: false, leftMs: 8000, totalMs: 10000, onPick: () => {}, ...over }));
  const options = (html: string) => [...html.matchAll(/<button[^>]*data-chess-option="(\d)"[^>]*>/g)].map((m) => m[0]);

  it('before a tap: 4 open answers, the seconds, nothing picked', () => {
    const html = panel();
    assert.equal(options(html).length, 4);
    for (const b of options(html)) assert.doesNotMatch(b, /disabled|data-picked/);
    assert.match(html, /8 giây/);
    assert.doesNotMatch(html, /Đã chọn|data-verdict/);
  });

  it('tapped, server not back: that answer picked (tick, "Đã chọn"), all four locked, no right or wrong', () => {
    const html = panel({ picked: 1 });
    const bs = options(html);
    assert.equal(bs.length, 4);
    for (const b of bs) assert.match(b, /disabled=""/, 'every answer locked');
    assert.match(bs[1], /data-picked="true"/);
    assert.match(bs[1], /aria-pressed="true"/);
    assert.match(bs[1], /bg-sky-800 ring-sky-300/, 'the kit QuestionPanel\'s picked colour');
    for (const i of [0, 2, 3]) assert.doesNotMatch(bs[i], /data-picked|bg-emerald|bg-rose/);
    assert.equal((html.match(/data-tick/g) ?? []).length, 1);
    assert.match(html, /data-chess-picked-chip[^>]*>\s*Đã chọn/);
    assert.doesNotMatch(html, /data-verdict|Đúng|Sai|mất lượt|bg-emerald|bg-rose/, 'nothing of the verdict yet');
  });

  it('graded (the server answered): the verdict shows, the picked look is gone', () => {
    const html = panel({ question: { ...question, right: 0 }, chosen: 1, graded: true, picked: 1 });
    assert.match(html, /data-verdict="wrong"/);
    assert.doesNotMatch(html, /data-picked|data-chess-picked-chip/);
    for (const b of options(html)) assert.match(b, /disabled=""/);
  });

  it('keys 1–4 are locked too while waiting', () => {
    const P = src('src/components/games/chess/ChessQuestionPanel.tsx');
    assert.match(P, /const locked = graded \|\| waiting;/);
    assert.match(P, /if \(k\.locked \|\| e\.repeat/);
  });

  it('the match: a second tap sends nothing; the tick at once; the verdict only from the server\'s reply', () => {
    const body = MATCH.slice(MATCH.indexOf('const answer = async (chosen: number) => {'), MATCH.indexOf('const sendMove = async'));
    assert.match(body, /if \(!q \|\| !token \|\| busy\.current \|\| graded\) return;/, 'while a call runs (busy) or once graded: no request');
    // The pick and the tick come before the call; right/wrong sound and setGraded only after it.
    const iPick = body.indexOf('setPicked(chosen);');
    const iTick = body.indexOf('playSfx(CHESS_SFX.tick);');
    const iCall = body.indexOf('await sessionApi.answer(');
    const iVerdict = body.indexOf('playSfx(chosen >= 0 && chosen === right');
    const iGraded = body.indexOf('setGraded(');
    assert.ok(iPick > 0 && iTick > iPick && iCall > iTick && iVerdict > iCall && iGraded > iVerdict);
    assert.match(body, /\} finally \{\s*setPicked\(null\);/, 'an error unlocks the answers again');
    assert.equal(CHESS_SFX.tick, 'tick', 'the app\'s own tick, no new sound');
    // run() sets busy before its first await: a second tap in the same moment finds it set.
    assert.match(MATCH, /const run = async \(fn: \(\) => Promise<void>\) => \{\s*if \(busy\.current \|\| !token\) return;\s*busy\.current = true;/);
    assert.match(MATCH, /onPick=\{\(i\) => void answer\(i\)\}\s*picked=\{picked\}/);
  });
});

// Đạt (01/01/2027, the report's item 3): a legal move is drawn at once on the device (chess.ts, the
// rules the server replays with), the board stays locked, the server has the last word.
describe('Cờ vua: the student\'s move drawn at once, the server has the last word', () => {
  const at = (fen: string): ChessTimeline => ({ played: [], states: [fromFen(fen)], logAt: [0], log: [], lastAt: [null], inkAt: [null] });
  const sq = (g: MoveGhost, name: string) => g.state.board[parseSquare(name)];
  const deferred = () => {
    let resolve!: () => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<void>((a, b) => ((resolve = a), (reject = b)));
    return { promise, resolve, reject };
  };
  const refused = (status: number) => Object.assign(new Error(status === 0 ? 'Mất kết nối' : 'Hết 60 giây: mất lượt.'), { status });
  const io = (send: () => Promise<void>) => {
    const shown: (MoveGhost | null)[] = [];
    let reloads = 0;
    return { shown, reloads: () => reloads, io: { show: (g: MoveGhost | null) => void shown.push(g), send, reload: async () => void (reloads += 1), statusOf: (e: unknown) => (e as { status?: number }).status ?? 0 } };
  };

  it('(a) a legal move: the board after it is drawn before the server answers', async () => {
    const t = extendTimeline(null, []);
    const g = moveGhost(t, 0, 'e2e4')!;
    assert.equal(sq(g, 'e4'), 'P');
    assert.equal(sq(g, 'e2'), null);
    assert.deepEqual(g.last, { from: parseSquare('e2'), to: parseSquare('e4') });
    assert.equal(moveGhost(t, 0, 'e2e5'), null, 'not legal: nothing drawn');
    assert.equal(moveGhost(t, 1, 'e2e4'), null, 'a board behind the game: nothing drawn');
    const d = deferred();
    const x = io(() => d.promise);
    const done = sendShownMove(x.io, g);
    assert.deepEqual(x.shown, [g], 'shown at once, the server not back yet');
    assert.equal(ghostShown(g, 0), g);
    d.resolve();
    await done;
  });

  it('(b) accepted: the server\'s board replaces it (the same board), the ghost goes', async () => {
    const t = extendTimeline(null, []);
    const g = moveGhost(t, 0, 'g1f3')!;
    let server: ChessTimeline = t;
    const x = io(async () => void (server = extendTimeline(t, [{ by: 'w', uci: 'g1f3', san: 'Nf3' }, { by: 'b', uci: 'e7e5', san: 'e5' }])));
    await sendShownMove(x.io, g);
    assert.deepEqual(x.shown, [g, null]);
    assert.equal(toFen(server.states[1]), toFen(g.state), 'the same board as drawn');
    assert.equal(shownPastOwn(server.played, 0), 1, 'the student\'s half-turn shows at once; the bot\'s waits its turn');
    assert.equal(ghostShown(g, 1), null, 'once the board moves on, the ghost is not drawn');
    assert.equal(x.reloads(), 0);
  });

  it('(c) refused (late, wrong turn…): the ghost goes, the game is read again, the error goes on to the notice', async () => {
    const g = moveGhost(extendTimeline(null, []), 0, 'e2e4')!;
    const x = io(async () => {
      throw refused(400);
    });
    await assert.rejects(sendShownMove(x.io, g), /Hết 60 giây/);
    assert.deepEqual(x.shown, [g, null]);
    assert.equal(x.reloads(), 1, 'the server\'s board read again');
    const y = io(async () => {
      throw refused(409);
    });
    await assert.rejects(sendShownMove(y.io, g));
    assert.equal(y.reloads(), 0, '409: run() reads the game again itself, as before');
  });

  it('(d) no network: the ghost goes at once (the server\'s last board), the error goes on; run() unlocks', async () => {
    const g = moveGhost(extendTimeline(null, []), 0, 'e2e4')!;
    const x = io(async () => {
      throw refused(0);
    });
    await assert.rejects(sendShownMove(x.io, g), /Mất kết nối/);
    assert.deepEqual(x.shown, [g, null]);
    assert.equal(x.reloads(), 0, 'nothing to read without a network');
    assert.match(MATCH, /\} finally \{\s*busy\.current = false;\s*setPending\(false\);/);
    assert.match(MATCH, /setNotice\('Mất kết nối, đang thử lại…'\)/);
  });

  it('(e) promotion: the piece picked shows at once', () => {
    const t = at('7k/P7/8/8/8/8/8/K7 w - - 0 1');
    assert.equal(sq(moveGhost(t, 0, 'a7a8q')!, 'a8'), 'Q');
    assert.equal(sq(moveGhost(t, 0, 'a7a8n')!, 'a8'), 'N');
    assert.equal(moveGhost(t, 0, 'a7a8'), null, 'a promotion needs its piece');
  });

  it('(f) castling moves the rook too; en passant takes the pawn; check, mate and stalemate follow', () => {
    const c = at('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    const short = moveGhost(c, 0, 'e1g1')!;
    assert.deepEqual([sq(short, 'g1'), sq(short, 'f1'), sq(short, 'h1'), sq(short, 'e1')], ['K', 'R', null, null]);
    const long = moveGhost(c, 0, 'e1c1')!;
    assert.deepEqual([sq(long, 'c1'), sq(long, 'd1'), sq(long, 'a1')], ['K', 'R', null]);
    const ep = moveGhost(at('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), 0, 'e5d6')!;
    assert.deepEqual([sq(ep, 'd6'), sq(ep, 'd5'), sq(ep, 'e5')], ['P', null, null]);
    assert.deepEqual(ep.ink, { sq: parseSquare('d5'), key: 1 }, 'the ink on the pawn taken');
    assert.deepEqual(gameStatus(moveGhost(at('4k3/8/8/8/8/8/8/4K2R w K - 0 1'), 0, 'h1h8')!.state), { kind: 'ongoing', inCheck: true });
    assert.deepEqual(gameStatus(moveGhost(at('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1'), 0, 'a1a8')!.state), { kind: 'checkmate', winner: 'w' });
    assert.deepEqual(gameStatus(moveGhost(at('7k/8/4Q3/8/8/8/8/K7 w - - 0 1'), 0, 'e6g6')!.state), { kind: 'draw', reason: 'stalemate' });
    assert.equal(toFen(initialState()), toFen(extendTimeline(null, []).states[0]));
  });

  it('the match: the board draws the ghost, stays locked while waiting; the bot, draw and resign unchanged', () => {
    assert.match(MATCH, /const drawn = ghostShown\(ghost, at\);\s*const state = drawn \? drawn\.state : timeline\.states\[at\];/);
    assert.match(MATCH, /lastMove=\{drawn \? drawn\.last : timeline\.lastAt\[at\]\}/);
    assert.match(MATCH, /ink=\{drawn \? drawn\.ink : timeline\.inkAt\[at\]\}/);
    assert.match(MATCH, /interactive=\{step === 'move' && !pending\}/, 'locked while the server answers');
    const move = MATCH.slice(MATCH.indexOf('const sendMove = async'), MATCH.indexOf('const offer = async'));
    assert.match(move, /await run\(\(\) =>\s*sendShownMove\(/);
    assert.match(move, /await sessionApi\.move\(token, c\.ply, uci\)/);
    assert.match(move, /reload: async \(\) => adopt\(\(await sessionApi\.current\(token\)\)\.view, performance\.now\(\), true\)/);
    const offer = MATCH.slice(MATCH.indexOf('const offer = async'), MATCH.indexOf('const toggleMute'));
    assert.doesNotMatch(offer, /ghost|sendShownMove/, 'draw and resign as before');
    assert.match(MATCH, /const r = revealStep\(played, shown, botStage, t\);/, 'the bot\'s turn as before');
  });
});
