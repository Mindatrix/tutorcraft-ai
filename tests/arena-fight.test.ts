import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arenaRng } from '../src/engine/arena';
import { countdownMs } from '../src/engine/gameKit';
import {
  ARENA_KO_WORD,
  ARENA_LEVELS,
  ROUND_BANNER_MS,
  arenaAct,
  arenaEnd,
  arenaFlowReduce,
  arenaFlowStart,
  arenaHitWord,
  autoPick,
  bannerAt,
  nextQuestionAt,
  questionIndex,
  roundDots,
  roundsLine,
  shownHp,
  type ArenaFlow,
} from '../src/components/games/arena/arenaFlow';
import { ARENA_THEME } from '../src/components/games/arena/arenaMusic';
import { ARENA_GROUND, arenaLayers } from '../src/components/games/arena/arenaScene';
import { HEROES } from '../src/components/games/kit/fight/heroes/heroData';

// Võ Đài Từ Vựng PR 2: the screen's logic (arenaFlow.ts), and checks on the sources for what a
// static test cannot see (G15, Q7, Q10, the demo page's one button).

const R = true;
const W = false;

/** Lobby → play (the flow's own events, at fake times). */
function playing(level = 3): ArenaFlow {
  let s = arenaFlowStart(level, 'kiem-cham');
  s = arenaFlowReduce(s, { type: 'start', at: 0 });
  s = arenaFlowReduce(s, { type: 'matched', at: 2000 });
  return arenaFlowReduce(s, { type: 'countdown-done', at: 2000 + countdownMs() });
}

function answerAll(s: ArenaFlow, list: boolean[], from = 10_000): ArenaFlow {
  list.forEach((right, i) => (s = arenaFlowReduce(s, { type: 'answer', right, at: from + i * 3000 })));
  return s;
}

test('arena flow: lobby → matching → countdown → play; events out of place change nothing', () => {
  let s = arenaFlowStart(3, 'kiem-cham');
  assert.equal(arenaFlowReduce(s, { type: 'answer', right: true, at: 1 }), s);
  s = arenaFlowReduce(s, { type: 'pick-level', level: 5 });
  s = arenaFlowReduce(s, { type: 'pick-hero', hero: 'cung-xanh' });
  assert.deepEqual([s.level, s.hero], [5, 'cung-xanh']);
  s = arenaFlowReduce(s, { type: 'start', at: 10 });
  assert.equal(s.screen, 'matching');
  assert.equal(arenaFlowReduce(s, { type: 'countdown-done', at: 11 }), s);
  s = arenaFlowReduce(s, { type: 'matched', at: 20 });
  assert.equal(s.screen, 'countdown');
  assert.equal(s.match?.total, 20);
  s = arenaFlowReduce(s, { type: 'countdown-done', at: 30 });
  assert.deepEqual([s.screen, s.startedAt], ['play', 30]);
});

test('arena flow: a perfect match: 3 rounds, "HIỆP 2" and "HIỆP 3", K.O. at 16, then the result', () => {
  let s = playing();
  const seen: number[] = [];
  for (let i = 0; i < 16; i++) {
    s = arenaFlowReduce(s, { type: 'answer', right: true, at: 10_000 + i * 3000 });
    if (s.screen === 'play' && s.banner && s.banner.at === 10_000 + i * 3000) seen.push(s.banner.round);
  }
  assert.deepEqual(seen, [2, 3]);
  assert.equal(s.screen, 'ko');
  assert.deepEqual(s.rounds, ['me', 'me', 'me']);
  assert.deepEqual(arenaEnd(s), { result: 'won', stars: 3, ending: 'ko' });
  assert.equal(s.endedAt, 10_000 + 15 * 3000);
  s = arenaFlowReduce(s, { type: 'ko-done', at: 99_000 });
  assert.equal(s.screen, 'result');
  assert.equal(roundsLine(s.match!), 'Hiệp thắng: em 3 – 0 máy');
});

test('arena flow: "Máy chơi thử" plays whole matches to the end for any seed and cấp độ (never stuck)', () => {
  for (let k = 0; k < 60; k++) {
    const rng = arenaRng(`auto-${k}`);
    let s = playing(k % 6);
    let n = 0;
    while (s.screen === 'play' && n < 40) {
      const right = 1 + (n % 3);
      const chosen = autoPick(right, 4, rng, [0.3, 0.8, 1][k % 3]);
      s = arenaFlowReduce(s, k % 7 === 0 && n % 5 === 4 ? { type: 'timeout', at: n * 1000 } : { type: 'answer', right: chosen === right, at: n * 1000 });
      n++;
    }
    assert.equal(s.screen, 'ko', `seed ${k}`);
    assert.ok(n <= 20 && s.match!.answered === n, 'at most 20 questions');
    assert.ok(arenaEnd(s), 'a result and stars');
    assert.ok(s.rounds.length <= 3);
  }
});

test('arena flow: the banner holds the next question; it shows for 1.7 s', () => {
  const s = answerAll(playing(), [R, R, R, R, R, R, R]);
  const at = 10_000 + 6 * 3000;
  assert.deepEqual(s.banner, { round: 2, at });
  assert.equal(bannerAt(s, at + 100), 2);
  assert.equal(bannerAt(s, at + ROUND_BANNER_MS), null);
  assert.equal(nextQuestionAt(s, at, 1400), at + ROUND_BANNER_MS, 'waits for the banner');
  const t = arenaFlowReduce(s, { type: 'answer', right: true, at: at + 5000 });
  assert.equal(nextQuestionAt(t, at + 5000, 1100), at + 6100, 'no new banner: the reveal only');
});

test('arena flow: during the banner the round\'s loser shows 0 and the winner as it was; then both are full', () => {
  const s = answerAll(playing(), [W, R, R, R, R, R, R, R]);
  assert.equal(s.match!.roundWinner, 'me');
  assert.deepEqual(shownHp(s, true), { me: 88, foe: 0 });
  assert.deepEqual(shownHp(s, false), { me: 100, foe: 100 });
  const lost = answerAll(playing(), Array.from({ length: 9 }, () => W));
  assert.deepEqual(shownHp(lost, true), { me: 0, foe: 100 });
  assert.deepEqual(shownHp(arenaFlowStart(), false), { me: 100, foe: 100 });
});

test('arena flow: the round dots: won rounds, the one being played, the ones to come', () => {
  let s = playing();
  assert.deepEqual(roundDots(s), ['now', 'next', 'next']);
  s = answerAll(s, [R, R, R, R, R, R, R]);
  assert.deepEqual(roundDots(s), ['me', 'now', 'next']);
  s = answerAll(s, Array.from({ length: 9 }, () => W), 50_000);
  assert.deepEqual(roundDots(s), ['me', 'foe', 'now']);
});

test('arena flow: the blow for the stage, and its word: the hitter\'s own, "RẦM!" for every K.O. (Q7)', () => {
  const one = answerAll(playing(), [R]);
  assert.deepEqual(arenaAct(one.match), { n: 1, target: 'foe', amount: 12, strong: false, ko: false });
  assert.equal(arenaAct(null), null);
  const ko = answerAll(playing(), [R, R, R, R, R, R, R]);
  assert.equal(arenaAct(ko.match)?.ko, true);
  assert.equal(ARENA_KO_WORD, 'RẦM!');
  for (const h of HEROES) {
    assert.equal(arenaHitWord(h.id, { n: 3, ko: true }), 'RẦM!', h.id);
    assert.ok(h.hitWords.includes(arenaHitWord(h.id, { n: 3, ko: false })), `${h.id}: its own word`);
    assert.ok(!h.hitWords.includes('RẦM!'), 'no fighter has RẦM! of its own');
  }
});

test('arena flow: leave from anywhere goes back to the lobby; again starts a new match; change-level keeps the cấp độ', () => {
  const mid = answerAll(playing(4), [R, W, R]);
  const left = arenaFlowReduce(mid, { type: 'leave', at: 5 });
  assert.deepEqual([left.screen, left.match, left.level, left.hero], ['lobby', null, 4, 'kiem-cham']);
  let done = answerAll(playing(4), Array.from({ length: 20 }, () => W));
  done = arenaFlowReduce(done, { type: 'ko-done', at: 1 });
  const again = arenaFlowReduce(done, { type: 'again', at: 2 });
  assert.deepEqual([again.screen, again.match, again.rounds.length, again.banner], ['matching', null, 0, null]);
  const back = arenaFlowReduce(done, { type: 'change-level', at: 3 });
  assert.deepEqual([back.screen, back.level], ['lobby', 4]);
});

test('arena flow: cấp độ 0–5 in the lobby with the seconds of Q5; questions in turn; the computer\'s pick', () => {
  assert.deepEqual(ARENA_LEVELS.map((l) => [l.id, l.note]), [[0, '8 giây/câu'], [1, '8 giây/câu'], [2, '8 giây/câu'], [3, '6 giây/câu'], [4, '6 giây/câu'], [5, '5 giây/câu']]);
  assert.ok(ARENA_LEVELS.every((l) => /^Cấp \d$/.test(l.label)), 'cấp độ, never "lớp"');
  assert.equal(questionIndex(0, 0, 12), 0);
  assert.equal(questionIndex(13, 0, 12), 1);
  assert.equal(questionIndex(0, 1, 12), 7);
  assert.equal(questionIndex(5, 0, 0), 0);
  const a = arenaRng('p');
  const b = arenaRng('p');
  const picks = Array.from({ length: 50 }, () => autoPick(2, 4, a, 0.5));
  assert.deepEqual(picks, Array.from({ length: 50 }, () => autoPick(2, 4, b, 0.5)), 'same seed, same picks');
  assert.ok(picks.every((p) => p >= 0 && p < 4));
  assert.ok(picks.some((p) => p !== 2) && picks.some((p) => p === 2));
  assert.ok(Array.from({ length: 30 }, () => autoPick(1, 4, a, 1)).every((p) => p === 1));
  assert.ok(Array.from({ length: 30 }, () => autoPick(1, 4, a, 0)).every((p) => p !== 1));
});

test('arena scene and tune: our own art and a tune made in code (Q10, Q11)', () => {
  const layers = arenaLayers();
  assert.deepEqual(layers.map((l) => l.id), ['clouds', 'mountains', 'festival', 'stage']);
  assert.equal(layers[layers.length - 1].depth, 1, 'the stage is where the fighters stand');
  assert.ok(ARENA_GROUND > 0.6 && ARENA_GROUND < 0.75);
  assert.ok(ARENA_THEME.lead.length > 0 && ARENA_THEME.bass.length > 0);
  assert.ok(ARENA_THEME.bpm >= 110);
  for (const f of ['ArenaFight.tsx', 'arenaScene.tsx', 'arenaMusic.ts', 'arenaFlow.ts', 'arenaWords.ts']) {
    const src = readFileSync(`src/components/games/arena/${f}`, 'utf8');
    assert.doesNotMatch(src, /https?:\/\/|\.(mp3|ogg|wav|png|jpe?g|webp|gif)\b/i, `${f}: no file or link from outside`);
    assert.doesNotMatch(src, /Quizlet|Blooket|Mochi|ThocodeTV|Kanji/i, f);
  }
});

test('arena screen (G15): no theme tokens, 44 px buttons, focus rings, the K.O. word swapped only on a K.O.', () => {
  const src = readFileSync('src/components/games/arena/ArenaFight.tsx', 'utf8');
  assert.doesNotMatch(src, /\b(bg-background|text-background|text-foreground)\b/);
  const buttons = src.match(/<button[\s\S]*?<\/button>/g) ?? [];
  assert.ok(buttons.length >= 2);
  for (const b of buttons) {
    assert.match(b, /min-h-11/, 'at least 44 px');
    assert.match(b, /focus-visible:ring/, 'a focus ring');
  }
  assert.match(src, /\[data-arena-ko="1"\] \[data-hit-word\]\{visibility:hidden\}/);
  assert.match(src, /data-arena-ko=\{koWord \? '1' : '0'\}/);
  assert.match(src, /useFxLevel\(/, 'the kit\'s step-down under 45 fps');
  assert.match(src, /still=\{fx\.level === 'still'\}/, 'reduced motion');
  assert.doesNotMatch(src, /Math\.random|Date\.now/, 'times by performance.now, the RNG seeded');
});

test('kit demo: one button opens Võ Đài, loaded only then; no new route', () => {
  const src = readFileSync('src/components/games/kit/fight/KitDemo.tsx', 'utf8');
  assert.equal((src.match(/data-try-arena/g) ?? []).length, 1, 'one button');
  assert.match(src, /dynamic\(\(\) => import\('\.\.\/\.\.\/arena\/ArenaFight'\), \{ ssr: false \}\)/);
  assert.doesNotMatch(src, /^import[^;]*ArenaFight/m, 'not loaded up front');
});
