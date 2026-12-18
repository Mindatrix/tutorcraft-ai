import { test } from 'node:test';
import assert from 'node:assert/strict';
import { banhMiPlay, banhMiStars } from '../src/engine/banhmi';
import {
  BANH_MI_LEVELS,
  autoTray,
  banhMiEnd,
  banhMiFlowReduce,
  banhMiFlowStart,
  banhMiHud,
  customerNow,
  itemNow,
  questionNow,
  shopLook,
  trayQuestion,
  type BankQuestion,
  type BanhMiEvent,
  type BanhMiFlow,
} from '../src/components/games/banhmi/banhMiFlow';
import { BANH_MI_PRAISE, BANH_MI_RULES, BANH_MI_WORDS } from '../src/components/games/banhmi/banhMiWords';

// Quán Bánh Mì Từ Vựng PR 2: the screen's logic (no drawing). docs/banh-mi-ke-hoach.md.

const word = (w: string, meaning: string, others: string[]): BankQuestion => ({ kind: 'Nghĩa của từ', word: w, prompt: 'Chọn nghĩa đúng', options: [meaning, ...others], right: 0 });
const BANK: BankQuestion[] = [
  word('river', 'dòng sông', ['ngọn núi', 'cánh đồng', 'bầu trời']),
  word('brave', 'dũng cảm', ['lười biếng', 'buồn ngủ', 'nhút nhát']),
  word('whisper', 'thì thầm', ['hét lên', 'chạy nhanh', 'nhảy múa']),
  word('harvest', 'mùa gặt', ['mùa đông', 'cơn bão', 'khu chợ']),
  word('borrow', 'mượn', ['bán', 'mua', 'tặng']),
  { kind: 'Điền vào chỗ trống', word: 'She ___ to school.', options: ['go', 'goes', 'gone', 'going'], right: 1 },
];
const IDS = BANK.map((_, i) => String(i));
const many = Array.from({ length: 20 }, (_, i) => String(i));

function run(s: BanhMiFlow, events: BanhMiEvent[], ids: readonly string[] = IDS): BanhMiFlow {
  return events.reduce((acc, e) => banhMiFlowReduce(acc, e, ids), s);
}

/** Lobby → play, cấp độ `level`. */
function playing(level = 1, seed = 'demo:1', ids: readonly string[] = IDS): BanhMiFlow {
  return run(banhMiFlowStart(level, 'kiem-cham'), [{ type: 'start', at: 0, seed }, { type: 'opened', at: 1000 }, { type: 'countdown-done', at: 4200 }], ids);
}

function answerAll(s: BanhMiFlow, answers: readonly boolean[], ids: readonly string[] = IDS): BanhMiFlow {
  return run(
    s,
    answers.map((right, i) => ({ type: 'answer', right, at: 5000 + i * 1000 })),
    ids,
  );
}

const shift = (right: number) => Array.from({ length: 12 }, (_, i) => i < right);

test('the flow: lobby → opening → countdown → play', () => {
  let s = banhMiFlowStart(2, 'kiem-cham');
  assert.equal(s.screen, 'lobby');
  s = run(s, [{ type: 'pick-level', level: 4 }, { type: 'opened', at: 1 }]);
  assert.equal(s.level, 4);
  assert.equal(s.screen, 'lobby');
  s = run(s, [{ type: 'start', at: 10, seed: 'x' }]);
  assert.equal(s.screen, 'opening');
  assert.equal(s.pick?.order.length, 12);
  s = run(s, [{ type: 'answer', right: true, at: 20 }]);
  assert.equal(s.shift?.items.length, 0, 'no answer before play');
  s = run(s, [{ type: 'opened', at: 1010 }, { type: 'countdown-done', at: 4210 }]);
  assert.equal(s.screen, 'play');
  assert.equal(s.customerAt, 4210);
  assert.equal(itemNow(s), 0);
});

test('12 items always end the shift: closing → praise → result', () => {
  for (const answers of [shift(0), shift(12), shift(7)]) {
    let s = answerAll(playing(), answers);
    assert.equal(s.screen, 'closing');
    assert.equal(s.shift?.items.length, 12);
    assert.equal(itemNow(s), null);
    const again = run(s, [{ type: 'answer', right: true, at: 99_000 }]);
    assert.equal(again, s, 'nothing after the 12th');
    s = run(s, [{ type: 'closing-done', at: 30_000 }, { type: 'praise-done', at: 33_000 }]);
    assert.equal(s.screen, 'result');
  }
  // Time-outs count as wrong and end the shift too.
  const outs = run(
    playing(),
    Array.from({ length: 12 }, (_, i) => ({ type: 'timeout' as const, at: 5000 + i * 9000 })),
  );
  assert.equal(outs.screen, 'closing');
  assert.equal(outs.shift?.correct, 0);
});

test('right and wrong only count items; answered items are never rewritten or moved', () => {
  const answers = [true, false, true, true, false, false, true, true, true, false, true, true];
  let s = playing(1, 'seed-a');
  for (let i = 0; i < answers.length; i++) {
    const before = { items: s.shift!.items.slice(), order: s.pick!.order.slice(0, i + 1), answers: s.answers.slice() };
    s = banhMiFlowReduce(s, { type: 'answer', right: answers[i], at: 5000 + i * 1000 }, IDS);
    assert.deepEqual(s.shift!.items.slice(0, i), before.items);
    assert.deepEqual(s.pick!.order.slice(0, i + 1), before.order);
    assert.deepEqual(s.answers.slice(0, i), before.answers);
  }
  assert.equal(s.shift!.correct, 8);
  assert.deepEqual(s.answers, answers);
});

test('stars and the end match engine/banhmi.ts: 7 → Hết ca, 8 → won, 9 → 2 stars, 10 → 3 stars; never "thua"', () => {
  for (let right = 0; right <= 12; right++) {
    const s = answerAll(playing(), shift(right));
    const end = banhMiEnd(s)!;
    assert.equal(end.stars, banhMiStars(banhMiPlay(shift(right))), `${right} right`);
    assert.equal(end.won, right >= 8);
    assert.equal(end.title, right >= 8 ? BANH_MI_WORDS.won : BANH_MI_WORDS.shiftOver);
    assert.ok(!/thua/i.test(end.title));
  }
  assert.equal(banhMiEnd(answerAll(playing(), shift(7)))?.stars, 1);
  assert.equal(banhMiEnd(answerAll(playing(), shift(9)))?.stars, 2);
  assert.equal(banhMiEnd(answerAll(playing(), shift(10)))?.stars, 3);
  assert.equal(banhMiEnd(playing()), null);
});

test('customers and the HUD: "Khách n trên 4", "Mục tiêu: n trên 8"', () => {
  let s = playing();
  assert.equal(banhMiHud(s).customer, 'Khách 1 trên 4');
  assert.equal(banhMiHud(s).goal, 'Mục tiêu: 0 trên 8');
  s = answerAll(s, [true, true, false]);
  assert.equal(customerNow(s), 1);
  assert.equal(banhMiHud(s).customer, 'Khách 2 trên 4');
  assert.equal(banhMiHud(s).item, 'Món 4 trên 12');
  assert.equal(banhMiHud(s).goal, 'Mục tiêu: 2 trên 8');
  assert.equal(s.customerAt, 7000, 'the new customer steps up at the third answer');
  const done = answerAll(playing(), shift(9));
  assert.equal(banhMiHud(done).goalMet, true);
});

test('direction by cấp độ: 0–2 as the bank has it; 3–5 some words turned round, right answer kept', () => {
  for (let n = 0; n < 12; n++) {
    const q = trayQuestion(BANK, String(n % 5), n, 1, 'seed');
    assert.equal(q.direction, 'en-vi');
    assert.equal(q.word, BANK[n % 5].word);
  }
  const mixed = Array.from({ length: 24 }, (_, n) => trayQuestion(BANK, String(n % 5), n, 4, 'seed'));
  assert.ok(mixed.some((q) => q.direction === 'vi-en'));
  assert.ok(mixed.some((q) => q.direction === 'en-vi'));
  mixed.forEach((q, n) => {
    const src = BANK[n % 5];
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    if (q.direction === 'vi-en') {
      assert.equal(q.word, src.options[src.right]);
      assert.equal(q.options[q.right], src.word);
      assert.equal(q.prompt, BANH_MI_WORDS.promptViEn);
    } else assert.equal(q.options[q.right], src.options[src.right]);
  });
  // A fill-in sentence is never turned round; the same seed gives the same question.
  assert.equal(trayQuestion(BANK, '5', 1, 5, 'seed').direction, 'en-vi');
  assert.deepEqual(trayQuestion(BANK, '2', 3, 5, 's'), trayQuestion(BANK, '2', 3, 5, 's'));
  // The question on screen comes from the shift's own pick.
  const s = playing(0);
  assert.equal(questionNow(s, BANK)?.word, BANK[Number(s.pick!.order[0])].word);
});

test('the words: a big bank gives 12 distinct by seed, a small one repeats; same seed same shift', () => {
  const big = playing(1, 'seed-1', many);
  assert.equal(new Set(big.pick!.order).size, 12);
  assert.deepEqual(playing(1, 'seed-1', many).pick, big.pick);
  assert.notDeepEqual(playing(1, 'seed-2', many).pick!.order, big.pick!.order);
  const small = playing(1, 'seed-1');
  assert.equal(small.pick!.order.length, 12);
  assert.equal(small.pick!.firstRepeat, IDS.length);
  // No words: the shift does not start.
  assert.equal(run(banhMiFlowStart(), [{ type: 'start', at: 0, seed: 'x' }], []).screen, 'lobby');
});

test('"Máy chơi thử" plays a whole shift to the end, the same each time', () => {
  const playAuto = (seed: string, level: number) => {
    let s = playing(level, seed);
    for (let n = 0; n < 20 && s.screen === 'play'; n++) {
      const q = questionNow(s, BANK)!;
      const pick = autoTray(seed, level, n, q.right, q.options.length);
      assert.ok(pick >= 0 && pick < q.options.length);
      s = banhMiFlowReduce(s, { type: 'answer', right: pick === q.right, at: 5000 + n * 1000 }, IDS);
    }
    return s;
  };
  for (const level of [0, 2, 5]) {
    const a = playAuto(`auto-${level}`, level);
    assert.equal(a.screen, 'closing');
    assert.equal(a.shift!.items.length, 12);
    assert.deepEqual(playAuto(`auto-${level}`, level).answers, a.answers);
  }
});

test('leave, again and change level', () => {
  const mid = answerAll(playing(3), [true, false]);
  const left = run(mid, [{ type: 'leave', at: 9 }]);
  assert.equal(left.screen, 'lobby');
  assert.equal(left.level, 3);
  assert.equal(left.shift, null);
  const result = run(answerAll(playing(), shift(9)), [{ type: 'closing-done', at: 1 }, { type: 'praise-done', at: 2 }]);
  const again = run(result, [{ type: 'again', at: 3, seed: 'next' }]);
  assert.equal(again.screen, 'opening');
  assert.equal(again.answers.length, 0);
  assert.equal(again.seed, 'next');
  assert.equal(run(result, [{ type: 'change-level', at: 3 }]).screen, 'lobby');
});

test('streak looks: marks 3/5/8 only change the shop, never the count', () => {
  assert.deepEqual(shopLook(2), { queue: 0, steam: false, sign: false, lanterns: false });
  assert.deepEqual(shopLook(3), { queue: 1, steam: true, sign: false, lanterns: false });
  assert.deepEqual(shopLook(5), { queue: 2, steam: true, sign: true, lanterns: false });
  assert.deepEqual(shopLook(8), { queue: 3, steam: true, sign: true, lanterns: true });
});

test('the words for the student: levels show the seconds, rules are 3 lines, praise is kind', () => {
  assert.deepEqual(
    BANH_MI_LEVELS.map((l) => l.note),
    ['8 giây/món', '8 giây/món', '8 giây/món', '6 giây/món', '6 giây/món', '5 giây/món'],
  );
  assert.equal(BANH_MI_RULES.length, 3);
  const all = [...Object.values(BANH_MI_WORDS).filter((v) => typeof v === 'string'), ...BANH_MI_RULES, ...Object.values(BANH_MI_PRAISE).flat()];
  for (const line of all) assert.ok(!/thua/i.test(line as string), String(line));
});
