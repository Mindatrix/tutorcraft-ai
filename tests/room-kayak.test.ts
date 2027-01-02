import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { roomGameSceneOn } from '../src/config/gameFlags';
import { roomQuestions as serverQuestions } from '../src/server/roomQuestions';
import RoomKayakHost from '../src/components/flashcard/home-practice/RoomKayakHost';
import {
  answerRoomKayak,
  castRoomKayak,
  continueRoomKayak,
  roomKayakGame,
  roomKayakProgress,
  roomKayakResult,
  roomKayakTeams,
  startRoomKayak,
  tickRoomKayak,
  type RoomKayakGame,
} from '../src/components/flashcard/home-practice/room-kayak';
import { roomTugGame } from '../src/components/flashcard/home-practice/room-tug';
import type { RoomPlayer, RoomState } from '../src/components/flashcard/home-practice/room-types';
import type { RoomTugPlay } from '../src/components/flashcard/home-practice/room-tug';

// S2-D PR 3: Đua thuyền in a 1-1 room behind ROOM_FLAGS.roomGameScene (on by default since PR 4b): the pure
// part (room-kayak.ts) question by question, and the host rendered statically.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const T0 = Date.parse('2026-12-17T09:00:00.000Z');

function game(n = 10, seed = 'kayak-seed'): RoomKayakGame {
  const g = roomKayakGame(words(n), seed);
  assert.ok(g);
  return g;
}
function playOne(g: RoomKayakGame, p: RoomTugPlay, right: boolean): RoomTugPlay {
  let s = castRoomKayak(g, p);
  assert.ok(s.question);
  const q = g.set.questions[s.question.index];
  s = answerRoomKayak(g, s, right ? q.correct_idx : (q.correct_idx + 1) % q.options.length);
  assert.ok(s.feedback);
  return continueRoomKayak(g, s);
}
function player(seat: 1 | 2, over: Partial<RoomPlayer> = {}): RoomPlayer {
  return { seat, studentId: `s${seat}`, nickname: seat === 1 ? 'Minh Anh' : 'Bống', isBot: false, isMe: seat === 1, ready: true, answered: 0, correct: 0, finished: false, ...over };
}
function room(over: Partial<RoomState> = {}): RoomState {
  return {
    id: 'room-k',
    classId: 'c',
    lessonId: 'l',
    lessonTitle: 'Gia đình',
    topicName: 'Gia đình',
    game: 'kayak_rush',
    status: 'playing',
    hasBot: false,
    questionCount: 10,
    seed: 'kayak-seed',
    words: words(12),
    players: [player(1), player(2)],
    startsAt: new Date(T0).toISOString(),
    endsAt: new Date(T0 + 150_000).toISOString(),
    serverNow: new Date(T0).toISOString(),
    ...over,
  };
}
const host = (r: RoomState) =>
  renderToStaticMarkup(createElement(RoomKayakHost, { room: r, dataSource: () => null, onFinished: () => {}, onCancelled: () => {}, onError: () => {}, onLeave: () => {} }));

test('kayak room: the shared questions, a Boat Race class-style ctx (no computer, no HP end), one leg a question', () => {
  const g = game(12);
  assert.deepEqual(g.set, serverQuestions(words(12), 'kayak-seed'), 'the server builds the same set');
  assert.deepEqual(g.set, roomTugGame(words(12), 'kayak-seed')?.set, 'the same set as Kéo co for the same room');
  assert.equal(g.ctx.config.gameMode, 'kayak_rush');
  assert.equal(g.ctx.config.scenario, 'boat_race');
  assert.equal(g.ctx.keepPlaying, true);
  assert.equal(g.ctx.tugBot, undefined);
  assert.equal(g.line, 10);
  assert.equal(roomKayakGame([], 's'), null);
});

test('kayak room: each right answer is one leg (state.correct), a wrong one or a time-out is none', () => {
  const g = game();
  let p = startRoomKayak(g);
  assert.deepEqual([p.state.phase, p.state.timeLeft, p.question], ['playing', 15, null]);
  p = playOne(g, p, true);
  assert.equal(p.state.correct, 1);
  p = playOne(g, p, false);
  assert.equal(p.state.correct, 1);
  p = castRoomKayak(g, p);
  for (let i = 0; i < 15; i++) p = tickRoomKayak(g, p);
  assert.ok(p.feedback, 'time ran out');
  assert.equal(p.feedback.state.correct, 1);
  assert.deepEqual(p.answers.slice(-1), [-1]);
  assert.deepEqual(roomKayakProgress(g, p), { answered: 3, correct: 1 });
  assert.deepEqual(roomKayakResult(g, p).wrongWordIds, [g.set.wordIds[1], g.set.wordIds[2]]);
});

test('kayak room: no early end: the whole course is played, then done; the result is complete', () => {
  const g = game(6);
  let p = startRoomKayak(g);
  const plan = [true, true, false, true, true, true];
  for (const right of plan) {
    assert.equal(p.done, false);
    p = playOne(g, p, right);
  }
  assert.equal(p.done, true);
  assert.equal(castRoomKayak(g, p), p);
  assert.deepEqual(roomKayakResult(g, p), { correct: 5, total: 6, wrongWordIds: [g.set.wordIds[2]], completed: true });
});

test('kayak room: the boats: Đội Xanh = me, Đội Đỏ = the opponent, whole legs, never below 0', () => {
  assert.deepEqual(roomKayakTeams(4, 7), { A: { legs: 4, members: 1 }, B: { legs: 7, members: 1 } });
  assert.deepEqual(roomKayakTeams(-1, 2.9), { A: { legs: 0, members: 1 }, B: { legs: 2, members: 1 } });
});

test('kayak host: the class-look race straight away (no "looking for an opponent"), both names, 10 legs', () => {
  const html = host(room());
  assert.match(html, /data-kayak-race/);
  assert.match(html, /data-kit-screen="scene"/);
  assert.doesNotMatch(html, /data-kit-screen="matching"/);
  assert.match(html, /Minh Anh \(em\)/);
  assert.match(html, /Đội Đỏ: Bống/);
  assert.match(html, /câu 1 trên 10/);
  assert.doesNotMatch(html, /data-bot-legs/, 'no computer boat');
});

test('kayak host: the bot shows as 🤖 Bạn Máy; a Kéo co room is not played by it', () => {
  assert.match(host(room({ hasBot: true, players: [player(1), player(2, { isBot: true, nickname: 'Bạn Máy', studentId: null })] })), /🤖 Bạn Máy/);
  const tug = host(room({ game: 'tug_of_war' }));
  assert.doesNotMatch(tug, /data-kayak-race/);
  assert.match(tug, /chưa chơi được bằng cảnh game/);
});

test('flag: both room games on by default (PR 4b); off, neither; other games never', () => {
  for (const g of ['tug_of_war', 'kayak_rush']) {
    assert.equal(roomGameSceneOn(g), true, `${g} on`);
    assert.equal(roomGameSceneOn(g, false), false, `${g} off`);
  }
  for (const g of ['boss_raid', 'river_fishing', 'mountain_climb', 'tug', 'kayak', '']) assert.equal(roomGameSceneOn(g), false, g);
});
