import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHESS_START_FEN,
  applyMove,
  applyPass,
  fromFen,
  gameStatus,
  initialState,
  isInCheck,
  isInsufficientMaterial,
  legalMoves,
  materialScore,
  moveFromUci,
  moveToSan,
  moveToUci,
  perft,
  repetitionCount,
  toFen,
  type ChessState,
} from '../src/engine/chess';

/** Đi lần lượt các nước UCI; 'pass' là mất lượt. */
function play(state: ChessState, ...moves: string[]): ChessState {
  let s = state;
  for (const u of moves) {
    if (u === 'pass') {
      s = applyPass(s);
      continue;
    }
    const m = moveFromUci(s, u);
    assert.ok(m, `nước ${u} phải hợp lệ ở ${toFen(s)}`);
    s = applyMove(s, m);
  }
  return s;
}

function ucis(state: ChessState): string[] {
  return legalMoves(state).map(moveToUci);
}

function sanOf(state: ChessState, uci: string): string {
  const m = moveFromUci(state, uci);
  assert.ok(m, `nước ${uci} phải hợp lệ`);
  return moveToSan(state, m);
}

function kingCaptures(state: ChessState): string[] {
  return legalMoves(state)
    .filter((m) => m.flag === 'king_capture')
    .map(moveToUci);
}

describe('chess: perft chuẩn', () => {
  const cases: Array<[string, string, number[]]> = [
    ['thế ban đầu', CHESS_START_FEN, [20, 400, 8902, 197281]],
    [
      'Kiwipete',
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      [48, 2039, 97862],
    ],
    ['Position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    [
      'Position 4',
      'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
      [6, 264, 9467],
    ],
    [
      'Position 5',
      'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
      [44, 1486, 62379],
    ],
  ];
  for (const [name, fen, counts] of cases) {
    it(`${name}: độ sâu 1-${counts.length} = ${counts.join(', ')}`, () => {
      const s = fromFen(fen);
      counts.forEach((n, i) => assert.equal(perft(s, i + 1), n, `độ sâu ${i + 1}`));
    });
  }
});

describe('chess: Q14 mất lượt và bắt Vua (bắt buộc, mỗi ca một test)', () => {
  // Trắng Xe a1 chiếu dọc hàng 8 bằng Ra8+; Vua Đen e8 còn đường chạy.
  const CHECK_FEN = '4k3/8/8/8/8/8/8/R6K w - - 0 1';

  it('Q14-1 mất lượt khi đang bị chiếu: lượt sang đối phương, Vua vẫn bị chiếu, ván chưa kết thúc', () => {
    const checked = play(fromFen(CHECK_FEN), 'a1a8');
    assert.equal(isInCheck(checked, 'b'), true);
    assert.deepEqual(gameStatus(checked), { kind: 'ongoing', inCheck: true });
    const after = applyPass(checked); // Đen trả lời sai
    assert.equal(after.turn, 'w');
    assert.equal(isInCheck(after, 'b'), true);
    assert.equal(after.kingCapturable, true);
    assert.equal(gameStatus(after).kind, 'ongoing');
    // Thế cũ không đổi.
    assert.equal(checked.turn, 'b');
    assert.equal(checked.kingCapturable, false);
  });

  it('Q14-2 bắt Vua theo điểm 2: có nước bắt Vua ngay sau Q14-1, đi là thắng; ngoài ra không có, và vẫn cấm để Vua mình bị chiếu', () => {
    const checked = play(fromFen(CHECK_FEN), 'a1a8');
    const after = applyPass(checked);
    assert.deepEqual(kingCaptures(after), ['a8e8']);
    assert.equal(sanOf(after, 'a8e8'), 'Rxe8');
    const won = play(after, 'a8e8');
    assert.deepEqual(gameStatus(won), { kind: 'king_captured', winner: 'w' });
    assert.equal(legalMoves(won).length, 0);
    assert.throws(() => applyPass(won));

    // Đen tự cứu thay vì mất lượt: không có nước bắt Vua.
    assert.deepEqual(kingCaptures(play(checked, 'e8e7')), []);
    // Bị chiếu, Đen không được đi vào ô bị chiếu (luật chuẩn vẫn giữ).
    const blackMoves = ucis(checked);
    assert.ok(!blackMoves.includes('e8d8') && !blackMoves.includes('e8f8'));
    assert.deepEqual(kingCaptures(checked), []);
    // Mất lượt khi KHÔNG bị chiếu: không có nước bắt Vua.
    const quiet = applyPass(fromFen('4k3/8/8/8/8/8/8/R6K b - - 0 1'));
    assert.equal(quiet.kingCapturable, false);
    assert.deepEqual(kingCaptures(quiet), []);
    // Trắng bỏ qua cơ hội (đi nước khác): cơ hội mất.
    const missed = play(after, 'h1g1');
    assert.equal(missed.kingCapturable, false);
    assert.deepEqual(kingCaptures(missed), []);
    // Trắng cũng mất lượt: Đen đi tiếp, vẫn bị chiếu, không ai được bắt Vua.
    const both = applyPass(after);
    assert.equal(both.turn, 'b');
    assert.equal(both.kingCapturable, false);
    assert.deepEqual(gameStatus(both), { kind: 'ongoing', inCheck: true });
    // Quân bị ghim không được rời đường ghim.
    const pinned = fromFen('4k3/4r3/8/8/8/8/8/4R2K b - - 0 1');
    assert.ok(!ucis(pinned).includes('e7a7'));
    assert.ok(ucis(pinned).includes('e7e1'));
  });

  it('Q14-3 bắt tốt qua đường hết hạn sau lượt bị mất', () => {
    const s = play(fromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'), 'd7d5');
    assert.ok(ucis(s).includes('e5d6'), 'ngay sau d7d5 Trắng được bắt qua đường');
    const passed = applyPass(s); // Trắng mất lượt
    assert.equal(passed.ep, null);
    assert.equal(toFen(passed).split(' ')[3], '-');
    const later = play(passed, 'e8f8');
    assert.ok(!ucis(later).includes('e5d6'), 'quyền bắt qua đường đã hết hạn');
  });

  it('Q14-4 luật 50 nước với nước trống: pass không cộng bộ đếm, pass xen giữa không làm hoà sớm', () => {
    const start = fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 97 60');
    let s = play(start, 'a1a2');
    assert.equal(s.halfmove, 98);
    s = play(s, 'pass');
    assert.equal(s.halfmove, 98);
    s = play(s, 'a2a3');
    assert.equal(s.halfmove, 99);
    for (let i = 0; i < 3; i++) {
      s = applyPass(s);
      assert.equal(s.halfmove, 99, 'pass không cộng bộ đếm');
      assert.equal(gameStatus(s).kind, 'ongoing', 'pass không làm hoà sớm');
    }
    s = play(s, 'a3a4');
    assert.equal(s.halfmove, 100);
    assert.deepEqual(gameStatus(s), { kind: 'draw', reason: 'fifty_moves' });
    // Chỉ nước thật: đủ 3 nửa nước là hoà, như luật chuẩn.
    const real = play(start, 'a1a2', 'e8e7', 'a2a3');
    assert.deepEqual(gameStatus(real), { kind: 'draw', reason: 'fifty_moves' });
    // Đi tốt hoặc bắt quân đưa bộ đếm về 0.
    assert.equal(play(fromFen('4k3/8/8/8/8/8/P7/4K3 w - - 99 60'), 'a2a3').halfmove, 0);
  });

  it('Q14-5 lặp 3 lần chỉ tính thế sau nước đi thật: hai bên mất lượt liên tiếp nhiều lần không hoà, lặp bằng nước thật vẫn hoà đúng lúc', () => {
    const s0 = initialState();
    // A mất lượt, B mất lượt, lặp lại: 8 pass liên tiếp, thế cờ không đổi.
    let s = s0;
    for (let i = 0; i < 8; i++) {
      s = applyPass(s);
      assert.equal(s.passed, true);
      assert.equal(repetitionCount(s), 0, 'thế sau pass không được đếm');
      assert.equal(gameStatus(s).kind, 'ongoing', `pass thứ ${i + 1} không làm hoà`);
    }
    assert.equal(s.turn, 'w');
    assert.equal(toFen(s).split(' ')[0], toFen(s0).split(' ')[0]);
    assert.deepEqual(s.history, s0.history, 'pass không ghi vào lịch sử lặp');

    // Lặp thật bằng nước đi thật: hoà đúng ở lần thứ 3, không sớm hơn.
    const twice = play(s0, 'g1f3', 'g8f6', 'f3g1', 'f6g8');
    assert.equal(repetitionCount(twice), 2);
    assert.equal(gameStatus(twice).kind, 'ongoing');
    const almost = play(twice, 'g1f3', 'g8f6', 'f3g1');
    assert.equal(gameStatus(almost).kind, 'ongoing');
    const real = play(almost, 'f6g8');
    assert.equal(repetitionCount(real), 3);
    assert.deepEqual(gameStatus(real), { kind: 'draw', reason: 'threefold' });

    // Sau chuỗi pass, lặp thật vẫn hoà ở đúng nước như khi không có pass.
    const afterPasses = play(s, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1');
    assert.equal(gameStatus(afterPasses).kind, 'ongoing');
    assert.deepEqual(gameStatus(play(afterPasses, 'f6g8')), { kind: 'draw', reason: 'threefold' });
  });

  it('Q14-6 pass xen giữa các nước lặp thật không làm mất việc đếm', () => {
    const s0 = initialState();
    const twice = play(s0, 'g1f3', 'pass', 'pass', 'g8f6', 'f3g1', 'pass', 'pass', 'f6g8');
    assert.equal(repetitionCount(twice), 2, 'pass xen giữa không xoá lần đếm');
    assert.equal(gameStatus(twice).kind, 'ongoing');
    const almost = play(twice, 'g1f3', 'g8f6', 'pass', 'pass', 'f3g1');
    assert.equal(gameStatus(almost).kind, 'ongoing');
    const third = play(almost, 'f6g8');
    assert.equal(repetitionCount(third), 3);
    assert.deepEqual(gameStatus(third), { kind: 'draw', reason: 'threefold' });
  });
});

describe('chess: nhập thành', () => {
  it('nhập thành hai bên khi đủ điều kiện, SAN O-O và O-O-O', () => {
    const s = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.equal(sanOf(s, 'e1g1'), 'O-O');
    assert.equal(sanOf(s, 'e1c1'), 'O-O-O');
    const after = play(s, 'e1g1');
    assert.equal(toFen(after), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
    const black = play(after, 'e8c8');
    assert.equal(toFen(black), '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2');
  });

  it('không nhập thành qua ô bị chiếu', () => {
    const moves = ucis(fromFen('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1'));
    assert.ok(!moves.includes('e1g1'));
    assert.ok(moves.includes('e1c1'));
  });

  it('không nhập thành vào ô bị chiếu', () => {
    assert.ok(!ucis(fromFen('4k1r1/8/8/8/8/8/8/R3K2R w KQ - 0 1')).includes('e1g1'));
  });

  it('không nhập thành khi đang bị chiếu', () => {
    const moves = ucis(fromFen('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'));
    assert.ok(!moves.includes('e1g1') && !moves.includes('e1c1'));
  });

  it('ô b1 bị khống chế vẫn nhập thành cánh Hậu (Vua không đi qua b1)', () => {
    assert.ok(ucis(fromFen('1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1')).includes('e1c1'));
  });

  it('Xe đã đi thì mất quyền nhập thành bên đó', () => {
    const s = play(fromFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'h1h2', 'e8e7', 'h2h1', 'e7e8');
    assert.equal(toFen(s).split(' ')[2], 'Q');
    const moves = ucis(s);
    assert.ok(!moves.includes('e1g1'));
    assert.ok(moves.includes('e1c1'));
  });

  it('Xe bị bắt ở góc thì mất quyền nhập thành bên đó', () => {
    const s = play(fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'a1a8');
    assert.equal(toFen(s).split(' ')[2], 'Kk');
  });
});

describe('chess: phong cấp, bắt qua đường, chiếu hết, hết nước', () => {
  it('phong cấp đủ 4 loại, SAN có =Q và dấu chiếu', () => {
    const s = fromFen('8/P7/8/8/8/8/8/k6K w - - 0 1');
    const promos = ucis(s).filter((u) => u.startsWith('a7a8')).sort();
    assert.deepEqual(promos, ['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r']);
    assert.equal(sanOf(s, 'a7a8q'), 'a8=Q+');
    assert.equal(sanOf(s, 'a7a8r'), 'a8=R+');
    assert.equal(sanOf(s, 'a7a8b'), 'a8=B');
    assert.equal(sanOf(s, 'a7a8n'), 'a8=N');
    assert.equal(toFen(play(s, 'a7a8n')).split(' ')[0], 'N7/8/8/8/8/8/8/k6K');
    assert.equal(moveFromUci(s, 'a7a8'), null, 'thiếu quân phong cấp là sai');
    const cap = fromFen('3r1k2/4P3/8/8/8/8/8/4K3 w - - 0 1');
    assert.equal(sanOf(cap, 'e7d8q'), 'exd8=Q+');
  });

  it('bắt tốt qua đường: có nước, xoá tốt bị bắt, SAN exd6', () => {
    const s = fromFen('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
    assert.equal(sanOf(s, 'e5d6'), 'exd6');
    const after = play(s, 'e5d6');
    assert.equal(toFen(after), 'rnbqkbnr/ppp1pppp/3P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
  });

  it("chiếu hết: Fool's mate", () => {
    const s = play(initialState(), 'f2f3', 'e7e5', 'g2g4');
    assert.equal(sanOf(s, 'd8h4'), 'Qh4#');
    assert.deepEqual(gameStatus(play(s, 'd8h4')), { kind: 'checkmate', winner: 'b' });
  });

  it("chiếu hết: Scholar's mate", () => {
    const s = play(initialState(), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6');
    assert.equal(sanOf(s, 'h5f7'), 'Qxf7#');
    const mate = play(s, 'h5f7');
    assert.deepEqual(gameStatus(mate), { kind: 'checkmate', winner: 'w' });
    assert.throws(() => applyPass(mate), 'ván đã kết thúc thì không pass');
  });

  it('chiếu thường có dấu +', () => {
    const s = play(initialState(), 'e2e4', 'f7f6');
    assert.equal(sanOf(s, 'd1h5'), 'Qh5+');
  });

  it('hết nước đi (stalemate) là hoà', () => {
    assert.deepEqual(gameStatus(fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), {
      kind: 'draw',
      reason: 'stalemate',
    });
  });
});

describe('chess: thiếu quân, điểm quân', () => {
  const draw = { kind: 'draw', reason: 'insufficient_material' };
  it('K-K, K+B-K, K+N-K, K+B-K+B cùng màu ô là hoà', () => {
    assert.deepEqual(gameStatus(fromFen('8/8/8/4k3/8/8/8/4K3 w - - 0 1')), draw);
    assert.deepEqual(gameStatus(fromFen('8/8/8/4k3/8/8/8/2B1K3 w - - 0 1')), draw);
    assert.deepEqual(gameStatus(fromFen('8/8/8/4k3/8/8/8/1N2K3 w - - 0 1')), draw);
    // c1 và f8 cùng màu ô tối.
    assert.deepEqual(gameStatus(fromFen('5b2/8/8/4k3/8/8/8/2B1K3 w - - 0 1')), draw);
  });

  it('còn đủ quân thì không hoà', () => {
    // c1 (tối) và c8 (sáng) khác màu ô.
    assert.equal(isInsufficientMaterial(fromFen('2b5/8/8/4k3/8/8/8/2B1K3 w - - 0 1')), false);
    assert.equal(isInsufficientMaterial(fromFen('8/8/8/4k3/8/8/8/1NN1K3 w - - 0 1')), false);
    assert.equal(isInsufficientMaterial(fromFen('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1')), false);
    assert.equal(isInsufficientMaterial(fromFen('8/8/8/4k3/8/8/8/R3K3 w - - 0 1')), false);
  });

  it('điểm quân: Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5, Vua 0; tốt phong cấp tính theo quân mới', () => {
    assert.deepEqual(materialScore(initialState()), { w: 31, b: 31 });
    assert.deepEqual(materialScore(fromFen('8/8/8/4k3/8/8/8/4K3 w - - 0 1')), { w: 0, b: 0 });
    const s = fromFen('8/P7/8/8/8/8/8/k6K w - - 0 1');
    assert.deepEqual(materialScore(s), { w: 1, b: 0 });
    assert.deepEqual(materialScore(play(s, 'a7a8n')), { w: 3, b: 0 });
    assert.deepEqual(materialScore(play(s, 'a7a8b')), { w: 2, b: 0 });
    assert.deepEqual(materialScore(play(s, 'a7a8r')), { w: 4, b: 0 });
    assert.deepEqual(materialScore(play(s, 'a7a8q')), { w: 5, b: 0 });
  });
});

describe('chess: SAN, UCI, FEN', () => {
  it('SAN có trùng: Nbd2/Nfd2, R1e2/R3e2, Qh1e4', () => {
    const n = fromFen('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1');
    assert.equal(sanOf(n, 'b1d2'), 'Nbd2');
    assert.equal(sanOf(n, 'f3d2'), 'Nfd2');
    const r = fromFen('7k/8/8/8/8/4R3/8/4R1K1 w - - 0 1');
    assert.equal(sanOf(r, 'e1e2'), 'R1e2');
    assert.equal(sanOf(r, 'e3e2'), 'R3e2');
    const q = fromFen('8/8/1k6/8/7Q/8/8/K3Q2Q w - - 0 1');
    assert.equal(sanOf(q, 'h1e4'), 'Qh1e4');
    assert.equal(sanOf(q, 'e1e4'), 'Qee4');
    assert.equal(sanOf(q, 'h4e4'), 'Q4e4');
    assert.equal(sanOf(initialState(), 'g1f3'), 'Nf3');
  });

  it('UCI: đọc, kiểm, ghi', () => {
    const s = initialState();
    const m = moveFromUci(s, 'e2e4');
    assert.ok(m);
    assert.equal(moveToUci(m), 'e2e4');
    assert.equal(m.flag, 'double');
    assert.equal(moveFromUci(s, 'e2e5'), null);
    assert.equal(moveFromUci(s, 'e7e5'), null, 'không phải lượt Đen');
    assert.equal(moveFromUci(s, 'zz'), null);
    assert.equal(moveFromUci(s, 'e2e4q'), null);
    assert.throws(() => applyMove(s, { ...m, to: m.to + 16 }));
  });

  it('FEN đọc rồi ghi ra giống hệt', () => {
    const fens = [
      CHESS_START_FEN,
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
      'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
      'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2',
      '4k3/8/8/8/8/8/8/R3K3 b Q - 37 90',
    ];
    for (const f of fens) assert.equal(toFen(fromFen(f)), f);
    assert.equal(
      toFen(play(initialState(), 'e2e4')),
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
    );
  });

  it('FEN sai thì báo lỗi', () => {
    for (const bad of [
      '',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1',
      'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'rnbqqbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1',
    ]) {
      assert.throws(() => fromFen(bad), bad);
    }
  });

  it('đi nước trả thế mới, không sửa thế cũ (pass cũng vậy)', () => {
    const s = initialState();
    const before = toFen(s);
    const boardCopy = s.board.slice();
    play(s, 'e2e4', 'e7e5');
    applyPass(s);
    assert.equal(toFen(s), before);
    assert.deepEqual(s.board, boardCopy);
    assert.equal(s.history.length, 1);
  });
});
