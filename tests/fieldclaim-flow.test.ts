import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FIELD_DECIDER_MS, FIELD_TRY_MINUTES, fieldClaimAutoTarget, fieldClaimPick, fieldClaimSeconds, fieldClaimTargets } from '../src/engine/fieldclaim';
import {
  DECIDER_BANNER_MS,
  FIELD_LEVELS,
  aimNow,
  autoTray,
  fieldEnd,
  fieldFlowReduce,
  fieldFlowStart,
  fieldHud,
  foeFor,
  myLastMove,
  questionNo,
  revealLine,
  wordAt,
  type FieldEvent,
  type FieldFlow,
} from '../src/components/games/chiemo/fieldClaimFlow';
import { CELL_MIN, HUD_GAP, HUD_H, PANEL_GAP, PANEL_H, boardSide, fieldClaimLayout } from '../src/components/games/chiemo/fieldClaimLayout';
import { FIELD_RULES, FIELD_WORDS } from '../src/components/games/chiemo/fieldClaimWords';

// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 2: the screen's logic, the layout and the wrong taps.
// No drawing is tested here (docs/chiem-o-ke-hoach.md, PR 2).

const IDS = ['0', '1', '2', '3', '4', '5'];
const reduce = (s: FieldFlow, ...events: FieldEvent[]) => events.reduce((acc, e) => fieldFlowReduce(acc, e, IDS), s);

/** A match on the play screen, started at page time 1000 (engine time 0). */
function playing(level = 1): FieldFlow {
  return reduce(
    fieldFlowStart(level, 'kiem-cham'),
    { type: 'start', at: 0, seed: 'flow-1', foe: 'thuong-do' },
    { type: 'matched', at: 500 },
    { type: 'countdown-done', at: 1000 },
  );
}

describe('the screens (G10)', () => {
  it('lobby → matching → countdown → play; level and hero picked in the lobby only', () => {
    let s = fieldFlowStart();
    assert.equal(s.screen, 'lobby');
    s = reduce(s, { type: 'pick-level', level: 3 }, { type: 'pick-hero', hero: 'cung-xanh' });
    assert.equal(s.level, 3);
    assert.equal(s.hero, 'cung-xanh');
    s = reduce(s, { type: 'start', at: 10, seed: 'a', foe: 'quyen-vang' });
    assert.equal(s.screen, 'matching');
    assert.equal(s.foe, 'quyen-vang');
    assert.equal(reduce(s, { type: 'pick-level', level: 5 }).level, 3, 'no level change after the lobby');
    assert.equal(reduce(s, { type: 'answer', right: true, at: 20 }), s, 'no answer before play');
    s = reduce(s, { type: 'matched', at: 20 });
    assert.equal(s.screen, 'countdown');
    s = reduce(s, { type: 'countdown-done', at: 3000 });
    assert.equal(s.screen, 'play');
    assert.equal(s.startedAt, 3000);
  });

  it('the demo is always 5 minutes (N2), with the last 60 s as the deciding round', () => {
    const s = playing();
    assert.equal(s.minutes, FIELD_TRY_MINUTES);
    assert.equal(s.field!.endsAt, 5 * 60_000);
    assert.equal(s.field!.deciderAt, 5 * 60_000 - FIELD_DECIDER_MS);
  });

  it('time up: ending, then result; again starts a new match; change-level goes to the lobby; leave from anywhere', () => {
    let s = playing();
    s = reduce(s, { type: 'tick', at: 1000 + 299_000 });
    assert.equal(s.screen, 'play');
    s = reduce(s, { type: 'tick', at: 1000 + 300_000 });
    assert.equal(s.screen, 'ending');
    assert.equal(s.field!.ending?.reason, 'time');
    s = reduce(s, { type: 'ending-done', at: 400_000 });
    assert.equal(s.screen, 'result');
    const again = reduce(s, { type: 'again', at: 401_000, seed: 'flow-2', foe: 'cung-xanh' });
    assert.equal(again.screen, 'matching');
    assert.equal(again.field!.answered[0], 0);
    const lobby = reduce(s, { type: 'change-level', at: 401_000 });
    assert.equal(lobby.screen, 'lobby');
    assert.equal(lobby.field, null);
    assert.equal(reduce(playing(), { type: 'leave', at: 5 }).screen, 'lobby');
  });

  it('an answer past the end only ends the match; nothing counts', () => {
    const s = reduce(playing(), { type: 'answer', right: true, at: 1000 + 300_500 });
    assert.equal(s.screen, 'ending');
    assert.equal(s.field!.answered[0], 0);
  });

  it('each answer is one turn: the student, then Bạn Máy (once)', () => {
    const s = reduce(playing(), { type: 'answer', right: true, at: 5000 });
    assert.equal(s.field!.answered[0], 1);
    assert.equal(s.field!.answered[1], 1, 'Bạn Máy moved once');
    assert.equal(s.field!.turn, 1);
    const me = myLastMove(s.field);
    assert.equal(me?.result, 'took');
    assert.equal(s.field!.cells[me!.cell!].owner, 0);
    const t = reduce(s, { type: 'timeout', at: 9000 });
    assert.equal(t.field!.answered[0], 2);
    assert.equal(t.field!.streak[0], 0, 'a time-out is a wrong answer: the streak goes');
    assert.equal(myLastMove(t.field)?.right, false);
  });
});

describe('aiming (Q3)', () => {
  it('the game aims for the student; a tap on an allowed cell changes it, and a right answer takes it', () => {
    const s = playing();
    assert.equal(aimNow(s), fieldClaimAutoTarget(s.field!, 0));
    assert.deepEqual(fieldClaimTargets(s.field!, 0), [1, 6]);
    const tapped = reduce(s, { type: 'aim', cell: 6 });
    assert.equal(tapped.aim, 6);
    assert.equal(aimNow(tapped), 6);
    const after = reduce(tapped, { type: 'answer', right: true, at: 4000 });
    assert.equal(after.field!.cells[6].owner, 0);
    assert.equal(after.field!.cells[1].owner, null);
  });

  it('a tap on a cell not allowed is dropped (a home, far away, the own land, off the field)', () => {
    const s = playing();
    for (const bad of [0, 35, 14, 29, -1, 36, 2.5]) assert.equal(reduce(s, { type: 'aim', cell: bad }), s, `cell ${bad}`);
    assert.equal(reduce(fieldFlowStart(), { type: 'aim', cell: 1 }).aim, null, 'not in the lobby');
  });

  it('a tap that is no longer allowed after a turn falls back to the game\'s aim', () => {
    let s = reduce(playing(), { type: 'aim', cell: 1 });
    s = reduce(s, { type: 'answer', right: true, at: 4000 });
    assert.equal(s.field!.cells[1].owner, 0);
    assert.equal(s.aim, null, 'cell 1 is ours now: no longer a target');
    assert.equal(aimNow(s), fieldClaimAutoTarget(s.field!, 0));
  });
});

describe('questions (G11)', () => {
  it('question n comes from the seed when it is asked, repeats by the seed, nothing counted ahead', () => {
    for (let n = 0; n < 30; n++) assert.equal(wordAt(IDS, 'q', n), fieldClaimPick(IDS, 'q', n + 1)[n]);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => wordAt(IDS, 'q', n)).sort(), IDS, 'every word once first');
    assert.equal(wordAt([], 'q', 0), null);
    assert.equal(questionNo(playing()), 0);
    assert.equal(questionNo(reduce(playing(), { type: 'answer', right: false, at: 3000 })), 1);
  });

  it('seconds per question by cấp độ (8/6/5), shown in the lobby', () => {
    assert.equal(FIELD_LEVELS.length, 6);
    FIELD_LEVELS.forEach((l) => assert.equal(l.note, FIELD_WORDS.levelNote(fieldClaimSeconds(l.id))));
  });

  it('the reveal line follows what the move did', () => {
    const took = { team: 0, right: true, cell: 1, result: 'took' as const, fortress: false };
    assert.equal(revealLine(took, false, 'x'), FIELD_WORDS.right);
    assert.equal(revealLine({ ...took, fortress: true }, false, 'x'), FIELD_WORDS.rightFort);
    assert.equal(revealLine({ ...took, result: 'hit' }, false, 'x'), FIELD_WORDS.rightHit);
    assert.equal(revealLine({ ...took, cell: null, result: 'none' }, false, 'x'), FIELD_WORDS.rightNone);
    assert.match(revealLine(null, true, 'dòng sông'), /Hết giờ · Đáp án đúng: dòng sông/);
    assert.match(revealLine({ ...took, right: false, cell: null, result: 'none' }, false, 'a'), /Chưa đúng/);
  });

  it('"Máy chơi thử": right as Bạn Máy\'s rule, else another tray; Bạn Máy is another character', () => {
    for (let n = 0; n < 50; n++) {
      const pick = autoTray('auto', 2, n, 1, 4);
      assert.ok(pick >= 0 && pick < 4);
      assert.equal(autoTray('auto', 2, n, 1, 4), pick, 'same seed, same pick');
    }
    const picks = new Set(Array.from({ length: 50 }, (_, n) => autoTray('auto', 2, n, 1, 4)));
    assert.ok(picks.has(1) && picks.size > 1, 'some right, some wrong');
    for (let k = 0; k < 20; k++) assert.notEqual(foeFor('kiem-cham', ['kiem-cham', 'thuong-do', 'cung-xanh', 'quyen-vang'], `s${k}`), 'kiem-cham');
  });
});

describe('the HUD and the looks', () => {
  it('time left, both teams\' cells, the streak', () => {
    const s = reduce(playing(), { type: 'answer', right: true, at: 5000 });
    const hud = fieldHud(s, 1000 + 60_000)!;
    assert.equal(hud.clock, '4:00');
    assert.equal(hud.me, 2);
    assert.equal(hud.bot, s.field!.cells.filter((c) => c.owner === 1).length);
    assert.equal(hud.streak, 1);
    assert.equal(fieldHud(fieldFlowStart(), 0), null, 'no HUD in the lobby');
  });

  it('the deciding round: red clock in the last 60 s, the banner for its first 2.5 s only', () => {
    const s = playing();
    const at = (ms: number) => fieldHud(s, 1000 + ms)!;
    assert.equal(at(239_999).decider, false);
    assert.equal(at(240_000).decider, true);
    assert.equal(at(240_000).banner, true);
    assert.equal(at(240_000 + DECIDER_BANNER_MS - 1).banner, true);
    assert.equal(at(240_000 + DECIDER_BANNER_MS).banner, false);
    assert.equal(at(290_000).decider, true);
    const done = reduce(s, { type: 'tick', at: 1000 + 300_000 });
    assert.equal(fieldHud(done, 1000 + 300_000)!.decider, false, 'over: no banner');
  });

  it('the end from fieldClaimResult / fieldClaimStars, with the big word by the reason', () => {
    let s = playing();
    for (let k = 0; k < 6; k++) s = reduce(s, { type: 'answer', right: true, at: 2000 + 3000 * k });
    s = reduce(s, { type: 'tick', at: 1000 + 300_000 });
    const end = fieldEnd(s)!;
    assert.ok(end);
    assert.equal(end.word, FIELD_WORDS.timeUp);
    assert.equal(end.me, s.field!.cells.filter((c) => c.owner === 0).length);
    assert.ok(['won', 'lost', 'draw'].includes(end.result));
    assert.equal(end.title, end.result === 'won' ? FIELD_WORDS.won : end.result === 'draw' ? FIELD_WORDS.draw : FIELD_WORDS.lost);
    assert.ok(end.stars >= 1 && end.stars <= 3);
    assert.equal(fieldEnd(playing()), null, 'not over');
  });
});

describe('the layout on phones (G15)', () => {
  it('iPhone SE in a browser (360 × 560): cells ≥ 44 px and everything fits', () => {
    const l = fieldClaimLayout(360, 560);
    assert.ok(l.fits);
    assert.ok(l.cell >= CELL_MIN);
    assert.ok(l.height <= 560);
    assert.ok(l.width <= 360);
    assert.equal(l.board, boardSide(l.cell));
    assert.equal(l.height, HUD_H + HUD_GAP + l.board + PANEL_GAP + PANEL_H + PANEL_GAP);
  });

  it('no horizontal overflow at 360/375/414, cells ≥ 44 px on common phones', () => {
    for (const [w, h] of [[360, 560], [360, 640], [375, 667], [375, 812], [414, 736], [414, 896]]) {
      const l = fieldClaimLayout(w, h);
      assert.ok(l.fits, `${w}×${h}`);
      assert.ok(l.width <= w, `${w}×${h}: width ${l.width}`);
      assert.ok(l.cell >= 44, `${w}×${h}: cell ${l.cell}`);
      assert.ok(l.height <= h);
    }
  });

  it('bigger screens: bigger cells, never past the cap; too small: never under 44, and says it does not fit', () => {
    assert.ok(fieldClaimLayout(414, 896).cell > fieldClaimLayout(360, 560).cell);
    assert.equal(fieldClaimLayout(1280, 900).cell, 76);
    const tiny = fieldClaimLayout(320, 480);
    assert.equal(tiny.cell, 44);
    assert.equal(tiny.fits, false);
  });
});

describe('the files (G15, G17)', () => {
  const dir = 'src/components/games/chiemo';
  const files = readdirSync(dir).map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')] as const);

  it('no theme colour classes, nothing from _canh-viet-nam, nothing loaded from outside', () => {
    for (const [f, src] of files) {
      assert.doesNotMatch(src, /bg-background|text-background|text-foreground/, f);
      assert.doesNotMatch(src, /(from|import\()\s*['"][^'"]*canh-viet-nam/, f);
      assert.doesNotMatch(src, /https?:\/\/|<img|<image/, f);
    }
  });

  it('the trays: 16 px words, 48 px high, 2 × 2; the panel drawn to the layout\'s height', () => {
    const src = files.find(([f]) => f === 'CamCoDongLang.tsx')![1];
    const trays = src.slice(src.indexOf('function FieldTrays'));
    assert.match(trays, /grid grid-cols-2 gap-2/);
    assert.match(trays, /flex h-12 min-w-0/);
    assert.match(trays, /text-base font-bold/);
    assert.match(trays, /style=\{\{ height: PANEL_H/);
    assert.doesNotMatch(trays, /text-(xs|sm)\b/);
    assert.match(src, /disabled=\{!allowed \|\| auto\}/, 'only allowed cells take a tap');
  });

  it('the rules: 5 short lines in the lobby', () => {
    assert.equal(FIELD_RULES.length, 5);
    for (const r of FIELD_RULES) assert.ok(r.length <= 100, r);
  });

  it('the kit demo has the one new button', () => {
    const demo = readFileSync('src/components/games/kit/fight/KitDemo.tsx', 'utf8');
    assert.match(demo, /Thử Cắm Cờ Đồng Làng/);
    assert.match(demo, /import\('\.\.\/\.\.\/chiemo\/CamCoDongLang'\)/);
  });
});
