import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEAT_MS,
  COUNTDOWN_BEATS,
  DEFAULT_SECONDS,
  answerStep,
  countdownBeat,
  countdownMs,
  fightResult,
  formatClock,
  fxBudget,
  fxFromFps,
  hitDamage,
  hitWord,
  kitDemoEnabled,
  kitReduce,
  kitStart,
  loserOf,
  newFight,
  secondsLeft,
  starsFor,
  streakLook,
  streakMarkReached,
  streakTier,
  type KitConfig,
  type KitEvent,
  type KitState,
} from '../src/engine/gameKit';

const CFG: KitConfig = { total: 10 };
const run = (s: KitState, events: KitEvent[], cfg = CFG) => events.reduce((acc, e) => kitReduce(acc, e, cfg), s);
/** Lobby → play, at t = 0, 1000, 2000, 5200. */
const toPlay = (cfg = CFG) =>
  run(kitStart(), [{ type: 'start', at: 1000 }, { type: 'matched', at: 2000 }, { type: 'countdown-done', at: 2000 + countdownMs() }], cfg);
const answers = (rights: boolean[], from = 10_000) => rights.map((right, i): KitEvent => ({ type: 'answer', right, at: from + i * 3000 }));

describe('game kit: the screens in order', () => {
  it('lobby → matching → countdown → play', () => {
    let s = kitStart();
    assert.equal(s.screen, 'lobby');
    s = run(s, [{ type: 'pick-level', level: 3 }, { type: 'pick-hero', hero: 'char_ranger_boy' }]);
    assert.equal(s.level, 3);
    assert.equal(s.hero, 'char_ranger_boy');
    s = kitReduce(s, { type: 'start', at: 1000 }, CFG);
    assert.equal(s.screen, 'matching');
    s = kitReduce(s, { type: 'matched', at: 2000 }, CFG);
    assert.equal(s.screen, 'countdown');
    assert.equal(s.screenAt, 2000);
    assert.deepEqual(s.fight?.hp, { me: 100, foe: 100 });
    s = kitReduce(s, { type: 'countdown-done', at: 5200 }, CFG);
    assert.equal(s.screen, 'play');
    assert.equal(s.fight?.startedAt, 5200);
  });

  it('events that do not fit the screen change nothing', () => {
    const lobby = kitStart();
    assert.equal(kitReduce(lobby, { type: 'answer', right: true, at: 1 }, CFG), lobby);
    assert.equal(kitReduce(lobby, { type: 'matched', at: 1 }, CFG), lobby);
    const play = toPlay();
    assert.equal(kitReduce(play, { type: 'start', at: 1 }, CFG), play);
    assert.equal(kitReduce(play, { type: 'pick-level', level: 2 }, CFG), play);
  });

  it('the last question ends the play: ko screen with "out", then the result', () => {
    let s = run(toPlay(), answers([true, false, true, false, true, false, true, false, true, false]));
    assert.equal(s.screen, 'ko');
    assert.equal(s.ending, 'out');
    assert.equal(s.fight?.answered, 10);
    assert.equal(s.fight?.correct, 5);
    assert.equal(s.result, 'won');
    s = kitReduce(s, { type: 'ko-done', at: 50_000 }, CFG);
    assert.equal(s.screen, 'result');
  });

  it('a K.O. ends the play before the last question', () => {
    // 12+12+16+16+20+... : the foe's 100 is gone on the 7th right answer in a row.
    const s = run(toPlay(), answers(Array(7).fill(true)));
    assert.equal(s.screen, 'ko');
    assert.equal(s.ending, 'ko');
    assert.equal(s.fight?.hp.foe, 0);
    assert.equal(s.fight?.answered, 7);
    assert.equal(s.result, 'won');
    assert.equal(loserOf(s), 'foe');
    assert.equal(s.fight?.lastHit?.ko, true);
    assert.equal(s.fight?.lastHit?.strong, true);
  });

  it('"Chơi tiếp" finds a new opponent at the same level; "Đổi cấp độ" goes back to the lobby', () => {
    const done = run(kitReduce(toPlay(), { type: 'pick-level', level: 2 }, CFG), [...answers(Array(7).fill(true)), { type: 'ko-done', at: 90_000 }]);
    const again = kitReduce(done, { type: 'again', at: 91_000 }, CFG);
    assert.equal(again.screen, 'matching');
    assert.equal(again.fight, null);
    assert.equal(again.result, null);
    const lobby = kitReduce(done, { type: 'change-level', at: 91_000 }, CFG);
    assert.equal(lobby.screen, 'lobby');
    assert.equal(lobby.fight, null);
  });

  it('leave goes back to the lobby from anywhere, keeping the level and the character', () => {
    const s = run(kitStart(), [{ type: 'pick-level', level: 2 }, { type: 'pick-hero', hero: 'x' }, { type: 'start', at: 1 }, { type: 'matched', at: 2 }]);
    const out = kitReduce(s, { type: 'leave', at: 3 }, CFG);
    assert.equal(out.screen, 'lobby');
    assert.equal(out.level, 2);
    assert.equal(out.hero, 'x');
    assert.equal(out.fight, null);
  });

  it('a timeout counts as a wrong answer', () => {
    const s = run(toPlay(), [...answers([true, true]), { type: 'timeout', at: 20_000 }]);
    assert.equal(s.fight?.streak, 0);
    assert.equal(s.fight?.answered, 3);
    assert.equal(s.fight?.correct, 2);
    assert.equal(s.fight?.lastRight, false);
  });
});

describe('game kit: the countdown and the clock', () => {
  it('"Chuẩn bị", 3, 2, 1, one beat each, then over', () => {
    assert.deepEqual(COUNTDOWN_BEATS, ['Chuẩn bị', '3', '2', '1']);
    assert.equal(countdownBeat(0)?.label, 'Chuẩn bị');
    assert.equal(countdownBeat(BEAT_MS - 1)?.label, 'Chuẩn bị');
    assert.equal(countdownBeat(BEAT_MS)?.label, '3');
    assert.equal(countdownBeat(BEAT_MS * 3 + 10)?.label, '1');
    assert.equal(countdownBeat(countdownMs()), null);
    assert.equal(countdownBeat(-50)?.label, 'Chuẩn bị');
  });

  it('5 seconds a question by default, counted down in whole seconds', () => {
    assert.equal(DEFAULT_SECONDS, 5);
    assert.equal(secondsLeft(5, 0), 5);
    assert.equal(secondsLeft(5, 1), 5);
    assert.equal(secondsLeft(5, 1000), 4);
    assert.equal(secondsLeft(5, 4999), 1);
    assert.equal(secondsLeft(5, 5000), 0);
    assert.equal(secondsLeft(5, 9000), 0);
    assert.equal(secondsLeft(8, 2500), 6);
  });

  it('m:ss', () => {
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(42_400), '0:42');
    assert.equal(formatClock(61_000), '1:01');
    assert.equal(formatClock(-5), '0:00');
  });
});

describe('game kit: the streak marks 3, 5, 8, 15', () => {
  it('tiers', () => {
    assert.deepEqual([0, 2, 3, 4, 5, 7, 8, 14, 15, 30].map(streakTier), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('a mark is reached only by the answer that lands on it', () => {
    assert.equal(streakMarkReached(2, 3), 3);
    assert.equal(streakMarkReached(4, 5), 5);
    assert.equal(streakMarkReached(7, 8), 8);
    assert.equal(streakMarkReached(14, 15), 15);
    assert.equal(streakMarkReached(3, 4), null);
    assert.equal(streakMarkReached(15, 16), null);
    assert.equal(streakMarkReached(5, 0), null);
  });

  it('what each tier shows: badge from 3, gems from 5, a ring from 8, more from 15', () => {
    assert.deepEqual(streakLook(2), { badge: false, gems: 0, ring: 0 });
    assert.deepEqual(streakLook(3), { badge: true, gems: 0, ring: 0 });
    assert.deepEqual(streakLook(5), { badge: true, gems: 3, ring: 0 });
    assert.deepEqual(streakLook(8), { badge: true, gems: 3, ring: 1 });
    assert.deepEqual(streakLook(15), { badge: true, gems: 5, ring: 2 });
  });

  it('hits grow at each mark; a strong hit at a mark, not between', () => {
    assert.deepEqual([1, 3, 5, 8, 15].map(hitDamage), [12, 16, 20, 24, 28]);
    let f = newFight({ total: 30, hp: 1000 }, 0);
    const strong: number[] = [];
    for (let i = 1; i <= 16; i++) {
      f = answerStep(f, true, { total: 30, hp: 1000 }, i);
      if (f.lastHit?.strong) strong.push(i);
    }
    assert.deepEqual(strong, [3, 5, 8, 15]);
    assert.equal(f.best, 16);
  });

  it('a wrong answer breaks the streak and keeps the best', () => {
    let f = newFight(CFG, 0);
    for (const r of [true, true, true, true, false, true]) f = answerStep(f, r, CFG, 1);
    assert.equal(f.streak, 1);
    assert.equal(f.best, 4);
  });
});

describe('game kit: a wrong answer', () => {
  it('costs nothing by default (TutorCraft: a wrong answer loses nothing)', () => {
    const f = answerStep(newFight(CFG, 0), false, CFG, 1);
    assert.equal(f.hp.me, 100);
    assert.equal(f.lastHit, null);
  });

  it('with a cost, the other side hits back and can knock the student out', () => {
    const cfg: KitConfig = { total: 20, wrongCost: 25 };
    const s = run(toPlay(cfg), answers([false, false, false, false]), cfg);
    assert.equal(s.screen, 'ko');
    assert.equal(s.ending, 'ko');
    assert.equal(s.result, 'lost');
    assert.equal(loserOf(s), 'me');
    assert.deepEqual(s.fight?.lastHit, { target: 'me', amount: 25, strong: true, mark: null, ko: true });
  });

  it('out of questions: the fuller bar wins, level is a draw (nobody falls)', () => {
    const f = newFight(CFG, 0);
    assert.equal(fightResult({ ...f, hp: { me: 40, foe: 60 } }), 'lost');
    assert.equal(fightResult({ ...f, hp: { me: 70, foe: 60 } }), 'won');
    assert.equal(fightResult(f), 'draw');
    assert.equal(loserOf({ result: 'draw' }), null);
  });
});

describe('game kit: stars', () => {
  it('3 = won with 80 % right, 2 = won or 60 %, 1 = finished', () => {
    assert.equal(starsFor({ correct: 8, answered: 10, won: true }), 3);
    assert.equal(starsFor({ correct: 7, answered: 7, won: true }), 3);
    assert.equal(starsFor({ correct: 7, answered: 10, won: true }), 2);
    assert.equal(starsFor({ correct: 6, answered: 10, won: false }), 2);
    assert.equal(starsFor({ correct: 9, answered: 10, won: false }), 2);
    assert.equal(starsFor({ correct: 5, answered: 10, won: false }), 1);
    assert.equal(starsFor({ correct: 0, answered: 0, won: false }), 1);
  });

  it('the K.O. screen carries the stars', () => {
    const s = run(toPlay(), answers(Array(7).fill(true)));
    assert.equal(s.stars, 3);
  });
});

describe('game kit: effects level', () => {
  it('steps down to lite under 45 fps, never back up, and still stays still', () => {
    assert.equal(fxFromFps(58, 'full'), 'full');
    assert.equal(fxFromFps(44, 'full'), 'lite');
    assert.equal(fxFromFps(0, 'full'), 'full');
    assert.equal(fxFromFps(60, 'lite'), 'lite');
    assert.equal(fxFromFps(20, 'still'), 'still');
  });

  it('particle budget: full, a third when lite, none when still', () => {
    assert.equal(fxBudget('full', 12), 12);
    assert.equal(fxBudget('lite', 12), 4);
    assert.equal(fxBudget('still', 12), 0);
  });

  it('hit words cycle and stay in Vietnamese', () => {
    assert.equal(hitWord(0), 'BỐP!');
    assert.equal(hitWord(5), 'BỐP!');
    assert.equal(hitWord(-1), 'RẦM!');
  });
});

describe('game kit: the test page', () => {
  it('opens in development or with TC_GAME_KIT_DEMO=1 only', () => {
    assert.equal(kitDemoEnabled({ NODE_ENV: 'development' }), true);
    assert.equal(kitDemoEnabled({ NODE_ENV: 'production' }), false);
    assert.equal(kitDemoEnabled({ NODE_ENV: 'production', TC_GAME_KIT_DEMO: '1' }), true);
  });
});
