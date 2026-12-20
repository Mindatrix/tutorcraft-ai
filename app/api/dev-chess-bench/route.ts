// TEMP: xoa truoc khi merge. Route do toc do may Co vua (PR 2) tren Vercel Preview.
// Chi de do cong nghiem thu "muc 5 duoi khoang 300 ms"; tra 404 o production.
import { connection } from 'next/server';
import { fromFen } from '../../../src/engine/chess';
import { chessBotDecide, clearChessBotCache } from '../../../src/engine/chessBot';

const SETS: Record<string, string[]> = {
  opening: [
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
  ],
  middlegame: [
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8',
    'r2q1rk1/1b1nbppp/p2ppn2/1p6/3NP3/1BN1BP2/PPPQ2PP/2KR3R w - - 0 12',
  ],
  endgame: [
    '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
    '8/5pk1/6p1/8/3K4/8/5PPP/8 w - - 0 1',
    '6k1/5ppp/8/8/8/8/1r3PPP/3R2K1 w - - 0 1',
  ],
};

const round = (n: number) => Math.round(n * 100) / 100;

export async function GET() {
  await connection(); // chay moi lan goi, khong prerender luc build
  if (process.env.VERCEL_ENV === 'production') {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  const results: Record<string, unknown> = {};
  for (const [name, fens] of Object.entries(SETS)) {
    const first: number[] = [];
    const cached: number[] = [];
    const moves: Array<{ fen: string; uci: string | null; depth: number; nodes: number; ms: number }> = [];
    for (const fen of fens) {
      const state = fromFen(fen);
      clearChessBotCache();
      let t = performance.now();
      const d = chessBotDecide(state, 5, 'bench', 0);
      const ms = performance.now() - t;
      first.push(ms);
      t = performance.now();
      chessBotDecide(state, 5, 'bench', 0);
      cached.push(performance.now() - t);
      moves.push({ fen, uci: d.uci, depth: d.depth, nodes: d.nodes, ms: round(ms) });
    }
    results[name] = {
      avgMs: round(first.reduce((a, b) => a + b, 0) / first.length),
      maxMs: round(Math.max(...first)),
      cachedMaxMs: round(Math.max(...cached)),
      moves,
    };
  }
  return Response.json(
    { level: 5, env: process.env.VERCEL_ENV ?? 'local', results },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
