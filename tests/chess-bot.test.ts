import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyMove,
  applyPass,
  fromFen,
  perft,
  gameStatus,
  initialState,
  legalMoves,
  moveFromUci,
  toFen,
  type ChessState,
} from '../src/engine/chess';
import {
  CHESS_BOT_LEVELS,
  chessBotAnswersCorrectly,
  chessBotDecide,
  chessBotLevelFor,
  chessBotPerft,
  chooseChessBotMove,
  clearChessBotCache,
  type ChessBotLevel,
} from '../src/engine/chessBot';

const LEVELS: ChessBotLevel[] = [1, 2, 3, 4, 5];

function play(state: ChessState, uci: string): ChessState {
  const m = moveFromUci(state, uci);
  assert.ok(m, `nước ${uci} phải hợp lệ ở ${toFen(state)}`);
  return applyMove(state, m);
}

/** 200 thế cờ lấy từ các ván tự động (máy mức 1 tự đánh, seed khác nhau). */
function samplePositions(count: number): ChessState[] {
  const out: ChessState[] = [];
  for (let game = 0; out.length < count; game++) {
    let s = initialState();
    for (let ply = 0; ply < 40 && out.length < count; ply++) {
      if (gameStatus(s).kind !== 'ongoing') break;
      out.push(s);
      const uci = chooseChessBotMove(s, 1, `auto-${game}`, ply);
      assert.ok(uci);
      s = play(s, uci);
    }
  }
  return out;
}

describe('chess bot: tất định và hợp lệ', () => {
  const MID = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8';

  it('cùng thế + seed + mức → cùng nước, gọi 3 lần (xoá đệm giữa các lần)', () => {
    const s = fromFen(MID);
    for (const level of LEVELS) {
      const got: (string | null)[] = [];
      for (let i = 0; i < 3; i++) {
        clearChessBotCache();
        got.push(chooseChessBotMove(s, level, 'seed-42', 14));
      }
      assert.equal(new Set(got).size, 1, `mức ${level}: ${got.join(',')}`);
      assert.ok(got[0]);
    }
  });

  it('đệm chỉ trả đúng cái hàm sẽ trả: lần đầu và lần phát lại giống nhau', () => {
    const s = fromFen(MID);
    for (const level of LEVELS) {
      clearChessBotCache();
      const first = chessBotDecide(s, level, 9, 14);
      const again = chessBotDecide(s, level, 9, 14);
      assert.equal(first.cached, false);
      assert.equal(again.cached, true);
      assert.equal(again.uci, first.uci);
    }
  });

  it('luôn trả nước hợp lệ: 200 thế từ các ván tự động, mỗi mức', () => {
    const positions = samplePositions(200);
    assert.equal(positions.length, 200);
    for (const level of LEVELS) {
      positions.forEach((s, i) => {
        const uci = chooseChessBotMove(s, level, `legal-${i}`, i);
        assert.ok(uci && moveFromUci(s, uci), `mức ${level}, thế ${i}: ${uci} ở ${toFen(s)}`);
      });
    }
  });

  it('bộ sinh nước nhanh của máy khớp perft của chess.ts (5 thế chuẩn)', () => {
    const cases: Array<[string, number]> = [
      ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3],
      ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3],
      ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4],
      ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3],
      ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3],
    ];
    for (const [fen, depth] of cases) {
      const s = fromFen(fen);
      for (let d = 1; d <= depth; d++) assert.equal(chessBotPerft(s, d), perft(s, d), `${fen} độ sâu ${d}`);
    }
  });

  it('không còn nước hợp lệ thì trả null (không bao giờ pass)', () => {
    const mated = fromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    for (const level of LEVELS) assert.equal(chooseChessBotMove(mated, level, 1, 4), null);
  });

  it('chessBot.ts không dùng Math.random hay Date', () => {
    const src = readFileSync(join(process.cwd(), 'src/engine/chessBot.ts'), 'utf8');
    assert.ok(!/Math\.random\s*\(/.test(src));
    assert.ok(!/\bDate\s*[.(]|new\s+Date\b/.test(src));
    assert.ok(!/performance\.now/.test(src));
  });
});

describe('chess bot: sức cờ', () => {
  const MATE_IN_ONE = [
    '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', // hết đường hàng cuối
    'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', // Qxf7#
    '7k/8/6K1/8/8/8/8/Q7 w - - 0 1', // Hậu + Vua
  ];

  it('mức 3 trở lên thấy chiếu hết 1 nước (3 thế, 10 seed)', () => {
    for (const fen of MATE_IN_ONE) {
      const s = fromFen(fen);
      for (const level of [3, 4, 5] as ChessBotLevel[]) {
        for (let seed = 1; seed <= 10; seed++) {
          const uci = chooseChessBotMove(s, level, seed, 0);
          assert.ok(uci);
          const after = play(s, uci);
          assert.equal(gameStatus(after).kind, 'checkmate', `mức ${level} seed ${seed} ở ${fen}: ${uci}`);
        }
      }
    }
  });

  it('mức 4 trở lên không bỏ Hậu free và ăn Hậu free', () => {
    const attacked = fromFen('4k3/8/8/4p3/3Q4/8/8/4K3 w - - 0 1'); // tốt e5 đuổi Hậu d4
    const freeQueen = fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1'); // Hậu d5 không ai giữ
    for (const level of [4, 5] as ChessBotLevel[]) {
      for (let seed = 1; seed <= 10; seed++) {
        const after = play(attacked, chooseChessBotMove(attacked, level, seed, 0)!);
        const lost = legalMoves(after).some((m) => m.captured === 'Q');
        assert.equal(lost, false, `mức ${level} seed ${seed} bỏ Hậu: ${toFen(after)}`);
        assert.equal(chooseChessBotMove(freeQueen, level, seed, 0), 'd1d5');
      }
    }
  });

  it('có nước bắt Vua (điểm 2) thì luôn đi nước đó, ở mọi mức', () => {
    const checked = play(fromFen('4k3/8/8/8/8/8/8/R6K w - - 0 1'), 'a1a8');
    const capturable = applyPass(checked);
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 5; seed++) {
        const d = chessBotDecide(capturable, level, seed, 2);
        assert.equal(d.uci, 'a8e8');
        assert.equal(d.reason, 'king_capture');
      }
    }
  });
});

describe('chess bot: câu hỏi và cấp độ', () => {
  it('tỉ lệ trả lời đúng xấp xỉ theo mức (10000 mẫu, sai số 3%)', () => {
    for (const level of LEVELS) {
      let right = 0;
      for (let i = 0; i < 10_000; i++) if (chessBotAnswersCorrectly(level, 'phien-1', i)) right++;
      const rate = right / 10_000;
      const want = CHESS_BOT_LEVELS[level].correct;
      assert.ok(Math.abs(rate - want) <= 0.03, `mức ${level}: ${rate} so với ${want}`);
    }
    assert.deepEqual(
      [0, 1, 2].map((i) => chessBotAnswersCorrectly(3, 'x', i)),
      [0, 1, 2].map((i) => chessBotAnswersCorrectly(3, 'x', i)),
      'tất định',
    );
  });

  it('ánh xạ cấp độ 0..5 → mức 1..5', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(chessBotLevelFor), [1, 1, 2, 3, 4, 5]);
    assert.equal(chessBotLevelFor(-3), 1);
    assert.equal(chessBotLevelFor(9), 5);
    assert.equal(chessBotLevelFor(Number.NaN), 1);
  });

  it('bảng mức đúng tỉ lệ đã duyệt', () => {
    assert.deepEqual(LEVELS.map((l) => CHESS_BOT_LEVELS[l].correct), [0.5, 0.6, 0.7, 0.8, 0.9]);
    assert.deepEqual(LEVELS.map((l) => CHESS_BOT_LEVELS[l].depth), [1, 2, 3, 4, 5]);
    assert.equal(CHESS_BOT_LEVELS[1].randomMove, 0.4);
    assert.deepEqual([2, 3, 4, 5].map((l) => CHESS_BOT_LEVELS[l as ChessBotLevel].blunder), [0.2, 0.1, 0.03, 0]);
    assert.ok(CHESS_BOT_LEVELS[3].quiescence && !CHESS_BOT_LEVELS[2].quiescence);
  });
});

describe('chess bot: đo thời gian mức 5', () => {
  const SETS: Record<string, string[]> = {
    'khai cuộc': [
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
    ],
    'trung cuộc': [
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8',
      'r2q1rk1/1b1nbppp/p2ppn2/1p6/3NP3/1BN1BP2/PPPQ2PP/2KR3R w - - 0 12',
    ],
    'tàn cuộc': [
      '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
      '8/5pk1/6p1/8/3K4/8/5PPP/8 w - - 0 1',
      '6k1/5ppp/8/8/8/8/1r3PPP/3R2K1 w - - 0 1',
    ],
  };

  it('mức 5: in trung bình và chậm nhất, lần đầu và lần có đệm (ngưỡng rộng < 500 ms)', () => {
    for (const [name, fens] of Object.entries(SETS)) {
      const first: number[] = [];
      const cached: number[] = [];
      for (const fen of fens) {
        const s = fromFen(fen);
        clearChessBotCache();
        let t = performance.now();
        const d = chessBotDecide(s, 5, 'bench', 0);
        first.push(performance.now() - t);
        t = performance.now();
        const again = chessBotDecide(s, 5, 'bench', 0);
        cached.push(performance.now() - t);
        assert.equal(again.uci, d.uci);
        assert.ok(again.cached);
      }
      const avg = first.reduce((a, b) => a + b, 0) / first.length;
      const max = Math.max(...first);
      console.log(
        `[chess-bot mức 5] ${name}: trung bình ${avg.toFixed(0)} ms, chậm nhất ${max.toFixed(0)} ms, ` +
          `có đệm chậm nhất ${Math.max(...cached).toFixed(3)} ms`,
      );
      assert.ok(max < 500, `${name}: ${max} ms`);
    }
  });
});
