import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as E from '../src/engine';
import { STREAK_MARKS, streakLook } from '../src/engine/gameKit';
import { cameraShift, climbEnd, climbKitResult, climbReveal, mountainLayout } from '../src/components/games/climb/climbFlow';
import { CLIMB_POSES, ClimbHero, climberId, DEFAULT_CLIMBER, stickHand } from '../src/components/games/climb/climbHero';
import { trailPoint } from '../src/components/games/climb/MountainScene';
import { climbLayers } from '../src/components/games/climb/climbScene';
import { CLIMB_THEME } from '../src/components/games/climb/climbMusic';
import { CLIMB_END, climbNextMark, climbRules } from '../src/components/games/climb/climbWords';
import { HEROES } from '../src/components/games/kit/fight/heroes/heroData';

// Leo núi on the game kit (owner, 15/12/2026). The rules stay the engine's (climb.ts): a right answer
// climbs 1 step, from the 3rd in a row 2 steps; a wrong answer or a time-out never moves the climber
// down. These tests cover what the new screen works out from them: the reveal (steps, stations, the
// summit, the best, the streak marks 3/5/8/15), the end, where the mountain goes on a phone, and the
// numbers it writes into the SVG (the same on the server and in Safari: no hydration warning).

/** A climb from a list of answers (true = right, false = wrong, null = time-out), with each reveal. */
function run(answers: (boolean | null)[], height: number, best: number | null = null) {
  const stations = E.climbStations(height);
  let p = E.NO_CLIMB;
  return answers.map((a) => {
    const before = p;
    p = E.climbStep(p, a === true, a === null);
    return climbReveal({ before, after: p, chosenIdx: a === null ? -1 : a ? 0 : 1, height, stations, best });
  });
}

describe('Leo núi on the kit: what each answer did', () => {
  it('right answers climb 1, 1, then 2 steps each; all right reaches exactly the summit', () => {
    for (const n of [1, 2, 3, 5, 10, 15, 20, 30]) {
      const h = E.mountainHeight(n);
      const r = run(Array(n).fill(true), h);
      assert.deepEqual(
        r.map((x) => x.gain),
        Array.from({ length: n }, (_, i) => (i < 2 ? 1 : 2)),
      );
      assert.equal(r[n - 1].steps, h, `${n} questions: all right ends on the summit`);
      assert.equal(r.filter((x) => x.top).length, 1, 'the summit is reached once, by the last answer');
      assert.ok(r[n - 1].top && r[n - 1].strong);
    }
  });

  it('a wrong answer or a time-out never moves the climber down and climbs nothing', () => {
    const h = E.mountainHeight(12);
    const r = run([true, true, true, false, null, true, false, true, true, true, null, true], h);
    for (let i = 1; i < r.length; i++) assert.ok(r[i].steps >= r[i - 1].steps, `answer ${i + 1} went down`);
    assert.equal(r[3].kind, 'miss');
    assert.equal(r[4].kind, 'timeout');
    for (const i of [3, 4, 6, 10]) {
      assert.equal(r[i].gain, 0);
      assert.equal(r[i].mark, null);
      assert.equal(r[i].strong, false);
      assert.equal(r[i].station, -1);
    }
    // After a miss the run starts again: 1 step, 1 step, then 2.
    assert.deepEqual([r[7].gain, r[8].gain, r[9].gain], [1, 1, 2]);
  });

  it('G06: the streak marks are exactly 3, 5, 8 and 15, each reached once, and each is a strong moment', () => {
    const r = run(Array(20).fill(true), E.mountainHeight(20));
    const marks = r.map((x) => x.mark).filter((m) => m !== null);
    assert.deepEqual(marks, [...STREAK_MARKS]);
    for (const m of STREAK_MARKS) assert.ok(r[m - 1].strong, `streak ${m} is strong`);
    // The kit's look grows with the streak: the badge from 3, gems from 5, the ring from 8.
    assert.deepEqual([streakLook(2).badge, streakLook(3).badge], [false, true]);
    assert.deepEqual([streakLook(4).gems, streakLook(5).gems, streakLook(15).gems], [0, 3, 5]);
    assert.deepEqual([streakLook(7).ring, streakLook(8).ring, streakLook(15).ring], [0, 1, 2]);
    // The climber draws them (gems and ring by the streak's look).
    const at = (n: number) => renderToStaticMarkup(createElement('svg', null, createElement(ClimbHero, { id: DEFAULT_CLIMBER, pose: 'climb', size: 80, streak: streakLook(n) })));
    assert.doesNotMatch(at(3), /data-streak-(gems|ring)/);
    assert.match(at(5), /data-streak-gems="3"/);
    assert.match(at(8), /data-streak-ring="1"/);
    assert.match(at(15), /data-streak-gems="5"/);
    assert.match(at(15), /data-streak-ring="2"/);
  });

  it('streak 15 can be reached from 15 questions on (the climb never ends before the last question)', () => {
    for (const n of [15, 16, 25, 40]) {
      const r = run(Array(n).fill(true), E.mountainHeight(n));
      assert.ok(r.some((x) => x.mark === 15), `${n} questions`);
    }
    // A miss in the middle restarts the run: 15 needs 15 right in a row.
    const r = run([...Array(7).fill(true), false, ...Array(14).fill(true)], E.mountainHeight(22));
    assert.ok(!r.some((x) => x.mark === 15));
  });

  it('each rest station is reached once, by a right answer that steps onto or past it', () => {
    const h = E.mountainHeight(20);
    const stations = E.climbStations(h);
    assert.equal(stations.length, 3);
    const r = run([true, false, true, true, true, true, false, true, true, true, true, true, true, true, true, true, true, true, true, true], h);
    const reached = r.filter((x) => x.station >= 0).map((x) => x.station);
    assert.deepEqual(reached, [0, 1, 2]);
    for (const x of r) if (x.station >= 0) assert.ok(x.strong && x.kind === 'hit');
  });

  it('passing the best on this device is said once, and never when there is no best', () => {
    const h = E.mountainHeight(10);
    const r = run(Array(10).fill(true), h, 7);
    assert.equal(r.filter((x) => x.passedBest).length, 1);
    assert.ok(r.find((x) => x.passedBest)!.steps > 7);
    assert.equal(run(Array(10).fill(true), h, null).filter((x) => x.passedBest).length, 0);
    assert.equal(run(Array(10).fill(true), h, 0).filter((x) => x.passedBest).length, 0);
  });

  it('the end: the summit is a win on the kit\'s card, below it the climb simply stops (no loss)', () => {
    assert.equal(climbEnd(18, 18), 'summit');
    assert.equal(climbEnd(17, 18), 'done');
    assert.equal(climbEnd(0, 0), 'done');
    assert.equal(climbKitResult(18, 18), 'won');
    assert.equal(climbKitResult(3, 18), 'draw');
    assert.equal(CLIMB_END.summit, 'LÊN ĐỈNH!');
  });
});

describe('Leo núi on the kit: the mountain on a phone', () => {
  const phones = [360, 375, 414];
  const heights = [640, 667, 740, 812, 896];

  it('the climber stays between the HUD and the question card at 360, 375 and 414 px, foot to summit', () => {
    for (const W of phones) {
      for (const H of heights) {
        for (const hud of [112, 128, 140]) {
          for (const card of [0.36, 0.46, 0.6]) {
            // ClimbFight: the card leaves at least 130 px of mountain under the HUD.
            const safeBottom = Math.min(H - hud - 130, Math.round(H * card));
            const L = mountainLayout(W, H, hud, safeBottom);
            const tag = `${W}×${H}, HUD ${hud}, card ${safeBottom}`;
            assert.ok(L.FH >= 30, `${tag}: the climber is visible (${L.FH} px)`);
            const peak = L.pts[L.pts.length - 1];
            // At the summit both arms up: about 1.3 × the climber's height above the feet.
            assert.ok(peak.y - L.FH * 1.3 >= hud - 0.5, `${tag}: the summit climber reaches into the HUD`);
            assert.ok(L.bottom <= H - safeBottom, `${tag}: the foot of the trail is under the card`);
            for (const p of L.pts) assert.ok(p.x >= 0 && p.x <= W, `${tag}: a bend off screen`);
          }
        }
      }
    }
  });

  it('the camera keeps the climber on every step just above the question card, head under the HUD', () => {
    for (const W of phones) {
      for (const H of heights) {
        for (const hud of [112, 128]) {
          for (const card of [0.36, 0.46, 0.6, 0.75]) {
            // ClimbFight: the whole height for the mountain, the card's top is the lowest y seen.
            const viewBottom = H - Math.min(H - hud - 130, Math.round(H * card));
            const L = mountainLayout(W, H, hud, 0);
            const height = E.mountainHeight(20);
            for (let s = 0; s <= height; s++) {
              const pt = trailPoint(L.pts, s / height);
              const d = cameraShift(pt.y, viewBottom);
              const feet = pt.y - d;
              const tag = `${W}×${H}, card top ${viewBottom}, step ${s}`;
              assert.ok(d >= 0, `${tag}: the camera never slides down`);
              assert.ok(feet <= viewBottom - 10 + 0.01, `${tag}: feet under the card (${feet.toFixed(1)})`);
              assert.ok(feet - L.FH * 1.3 >= hud - 0.5, `${tag}: head in the HUD (${(feet - L.FH * 1.3).toFixed(1)})`);
            }
          }
        }
      }
    }
    // Nothing to slide when the climber is already above the card (the lobby, the top of the climb).
    assert.equal(cameraShift(200, 500), 0);
    assert.equal(cameraShift(600, 500), 110);
  });

  it('a big screen keeps the usual climber (the projector and a laptop are unchanged)', () => {
    const L = mountainLayout(1280, 800, 0, 0);
    assert.equal(L.FH, 88);
    assert.ok(L.bottom > 700);
  });

  it('no Math.sin, cos, atan2 or hypot in the layout, the trail or the scene (hydration on Safari)', () => {
    const saved = { sin: Math.sin, cos: Math.cos, atan2: Math.atan2, hypot: Math.hypot };
    const boom = () => {
      throw new Error('trig used');
    };
    Object.assign(Math, { sin: boom, cos: boom, atan2: boom, hypot: boom });
    try {
      const L = mountainLayout(375, 812, 128, 360);
      for (const t of [0, 0.3, 0.71, 1]) trailPoint(L.pts, t);
      assert.equal(climbLayers().length, 3);
    } finally {
      Object.assign(Math, saved);
    }
  });

  it('the climber\'s HTML does not change when sin, cos, atan2, acos or hypot differ in the last bit (Node vs Safari)', () => {
    const names = ['sin', 'cos', 'atan2', 'acos', 'hypot'] as const;
    const saved = Object.fromEntries(names.map((n) => [n, Math[n]])) as Record<(typeof names)[number], (...a: number[]) => number>;
    const draw = () =>
      HEROES.flatMap((h) =>
        CLIMB_POSES.flatMap((pose) =>
          [47, 62.5, 88, 104].flatMap((size) => ([1, -1] as const).map((facing) => renderToStaticMarkup(createElement('svg', null, createElement(ClimbHero, { id: h.id, pose, size, facing, streak: streakLook(8) }))))),
        ),
      );
    const plain = draw();
    for (const dir of [1, -1]) {
      for (const n of names) {
        const f = saved[n];
        // About one unit in the last place, up or down: what another engine may return.
        (Math as unknown as Record<string, unknown>)[n] = (...a: number[]) => {
          const v = f(...a);
          return v + dir * Math.abs(v) * 2.3e-16;
        };
      }
      try {
        const nudged = draw();
        nudged.forEach((html, i) => assert.equal(html, plain[i], `drawing ${i} changed`));
      } finally {
        Object.assign(Math, saved);
      }
    }
    assert.ok(plain.every((h) => /data-climber="(idle|climb|rest|summit)"/.test(h)));
  });

  it('every state but the summit holds the walking stick; the default climber is one of the kit\'s four', () => {
    for (const h of HEROES) {
      for (const pose of CLIMB_POSES) {
        const s = stickHand(h.id, pose);
        if (pose === 'summit') assert.equal(s, null);
        else assert.ok(s && Number.isFinite(s.hand.x) && Number.isFinite(s.hand.y) && s.hand.y < 0);
      }
    }
    assert.ok(HEROES.some((h) => h.id === DEFAULT_CLIMBER));
    assert.equal(climberId('cung-xanh'), 'cung-xanh');
    assert.equal(climberId('🧒'), DEFAULT_CLIMBER);
    assert.equal(climberId(null), DEFAULT_CLIMBER);
  });
});

describe('Leo núi on the kit: words and music', () => {
  it('the streak line under the question names the next mark', () => {
    assert.match(climbNextMark(0), /3 câu liền/);
    assert.match(climbNextMark(2), /thêm 1 câu/);
    assert.match(climbNextMark(3), /mốc tiếp theo 5/);
    assert.match(climbNextMark(6), /mốc tiếp theo 8/);
    assert.match(climbNextMark(9), /mốc tiếp theo 15/);
    assert.doesNotMatch(climbNextMark(15), /mốc tiếp theo/);
  });

  it('the lobby\'s rules keep the climb\'s rules, the height, the level and the best', () => {
    const solo = climbRules({ classMatch: false, height: 18, level: 'Dễ', best: 9 }).join(' ');
    assert.match(solo, /1 bậc/);
    assert.match(solo, /2 bậc/);
    assert.match(solo, /không bị rơi/);
    assert.match(solo, /18 bậc/);
    assert.match(solo, /9\/18/);
    assert.match(solo, /Dễ/);
    assert.match(climbRules({ classMatch: false, height: 18, level: 'Dễ', best: null }).join(' '), /kỷ lục đầu tiên/);
    assert.match(climbRules({ classMatch: true, height: 18, level: 'Dễ', best: 9 }).join(' '), /theo đội/);
  });

  it('its own tune: MIDI notes in a singable range, whole bars, a steady tempo', () => {
    assert.ok(CLIMB_THEME.bpm >= 80 && CLIMB_THEME.bpm <= 140);
    assert.equal(CLIMB_THEME.lead.length % 8, 0);
    assert.ok(CLIMB_THEME.bass.length <= CLIMB_THEME.lead.length);
    for (const n of CLIMB_THEME.lead) if (n !== null) assert.ok(Number.isInteger(n) && n >= 60 && n <= 88);
    for (const n of CLIMB_THEME.bass) if (n !== null) assert.ok(Number.isInteger(n) && n >= 36 && n <= 60);
    assert.ok((CLIMB_THEME.level ?? 0.5) <= 0.5);
  });
});
