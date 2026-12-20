'use client';

// Cờ vua: màn chơi thử bàn cờ (PR 3a) trên trang thử của bộ kit. Chưa có câu hỏi, cảnh hay máy chủ:
// người chơi cầm Trắng, máy (chessBot, mức 1..5) cầm Đen, luật chạy ngay trên máy em.
// Máy đi sau một độ trễ CỐ ĐỊNH (BOT_DELAY_MS), không ngẫu nhiên. Kèm "tấm xem quân" để Đạt duyệt hình.

import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  applyMove,
  gameStatus,
  initialState,
  materialScore,
  moveFromUci,
  moveToSan,
  type ChessColor,
  type ChessState,
} from '../../../engine/chess';
import { chooseChessBotMove, type ChessBotLevel } from '../../../engine/chessBot';
import ChessBoard from './ChessBoard';
import { CHESS_PIECE_CODES, ChessPieceSvg } from './ChessPieces';
import ChessSidePanel from './ChessSidePanel';
import { CHESS_COLORS, pieceNameVi, statusText, type ChessLogEntry } from './chessBoardLogic';
import { boardLayout } from './chessLayout';

/** Máy nghĩ bao lâu trước khi đi (ms), cố định. */
export const BOT_DELAY_MS = 450;
const LEVELS: ChessBotLevel[] = [1, 2, 3, 4, 5];
const PLAYER: ChessColor = 'w';

function subscribeResize(cb: () => void) {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
}

interface Game {
  no: number;
  state: ChessState;
  log: ChessLogEntry[];
  last: { from: number; to: number } | null;
  /** Kết thúc ngoài luật: xin thua, hoà thoả thuận. */
  ended: string | null;
}

const newGame = (no: number): Game => ({ no, state: initialState(), log: [], last: null, ended: null });

function play(game: Game, uci: string): Game {
  const move = moveFromUci(game.state, uci);
  if (!move) return game;
  const san = moveToSan(game.state, move);
  return {
    ...game,
    state: applyMove(game.state, move),
    log: [...game.log, { uci, san, piece: move.piece, captured: move.captured, color: game.state.turn }],
    last: { from: move.from, to: move.to },
  };
}

export default function ChessBoardDemo({ onExit }: { onExit: () => void }) {
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 360);
  const layout = boardLayout(width);
  const narrow = width < 768;
  const [game, setGame] = useState<Game>(() => newGame(1));
  const [level, setLevel] = useState<ChessBotLevel>(2);
  const [bottom, setBottom] = useState<ChessColor>('w');
  const [notice, setNotice] = useState<string | null>(null);

  const status = gameStatus(game.state);
  const finished = game.ended !== null || status.kind !== 'ongoing';
  const botTurn = !finished && game.state.turn !== PLAYER;

  useEffect(() => {
    if (!botTurn) return;
    const timer = window.setTimeout(() => {
      const uci = chooseChessBotMove(game.state, level, `thu-ban-co-${game.no}`, game.log.length);
      if (uci) setGame((g) => (g.state === game.state ? play(g, uci) : g));
    }, BOT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [botTurn, game, level]);

  const onMove = (uci: string) => {
    setNotice(null);
    setGame((g) => play(g, uci));
  };

  const onOfferDraw = () => {
    const score = materialScore(game.state);
    // Máy đồng ý hoà khi nó không hơn quân (thang điểm TutorCraft).
    if (score.b <= score.w) setGame((g) => ({ ...g, ended: 'Hoà: hai bên đồng ý.' }));
    else setNotice('Máy không đồng ý hoà.');
  };

  const line = game.ended ?? (botTurn ? 'Máy đang nghĩ…' : statusText(status, game.state.turn));

  return (
    <div className="min-h-dvh bg-slate-950 pb-8 text-white" data-chess-demo>
      <header className="flex items-center justify-between gap-2 px-2 py-2">
        <h1 className="text-lg font-black">Thử bàn cờ vua</h1>
        <button
          type="button"
          onClick={onExit}
          className="min-h-11 rounded-2xl bg-slate-800 px-4 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
          data-chess-exit
        >
          Thoát
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
        <span className="text-sm font-bold text-slate-200">Mức máy:</span>
        <div className="flex gap-1" role="group" aria-label="Mức máy">
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              aria-pressed={level === l}
              className={`min-h-11 min-w-11 rounded-xl px-2 text-base font-black outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${level === l ? 'bg-amber-300 text-slate-950' : 'bg-slate-800 text-white'}`}
              data-chess-level={l}
            >
              {l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setGame((g) => newGame(g.no + 1));
          }}
          className="min-h-11 rounded-xl bg-lime-200 px-3 text-base font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white"
          data-chess-new
        >
          Ván mới
        </button>
      </div>

      <p className="min-h-11 px-2 text-base font-bold text-amber-100" aria-live="polite" data-chess-status>
        {line}
        {notice ? <span className="ml-2 text-sky-200">{notice}</span> : null}
      </p>

      <main className="flex flex-col items-center gap-3 lg:flex-row lg:items-start lg:justify-center">
        <div style={{ marginInline: layout.marginPx }}>
          <ChessBoard
            state={game.state}
            bottom={bottom}
            cell={layout.cell}
            borderPx={layout.borderPx}
            player={PLAYER}
            interactive={!finished}
            lastMove={game.last}
            onMove={onMove}
          />
        </div>
        <div className="w-full px-2 lg:w-80">
          <ChessSidePanel
            key={narrow ? 'narrow' : 'wide'}
            log={game.log}
            narrow={narrow}
            finished={finished}
            onOfferDraw={onOfferDraw}
            onResign={() => setGame((g) => ({ ...g, ended: 'Bạn xin thua. Đen thắng.' }))}
            onFlip={() => setBottom((b) => (b === 'w' ? 'b' : 'w'))}
          />
        </div>
      </main>

      <section className="mx-auto mt-6 max-w-3xl px-2" aria-label="Tấm xem quân" data-chess-gallery>
        <h2 className="mb-2 text-base font-black">Tấm xem quân</h2>
        <p className="mb-3 text-sm text-slate-300">Hình lớn để duyệt nét vẽ; hàng dưới là cỡ thật 44 px trên ô sáng và ô tối.</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {CHESS_PIECE_CODES.map((p, i) => (
            <figure key={p} className="flex flex-col items-center rounded-xl p-2" style={{ background: i % 2 ? CHESS_COLORS.dark : CHESS_COLORS.light }}>
              <ChessPieceSvg piece={p} size={88} title={pieceNameVi(p)} />
              <figcaption className="mt-1 rounded bg-slate-950/80 px-1 text-xs font-bold text-white">{pieceNameVi(p)}</figcaption>
            </figure>
          ))}
        </div>
        {[CHESS_COLORS.light, CHESS_COLORS.dark].map((bg) => (
          <div key={bg} className="mt-3 flex flex-wrap">
            {CHESS_PIECE_CODES.map((p) => (
              <span key={p} className="flex items-center justify-center" style={{ width: 44, height: 44, background: bg }}>
                <ChessPieceSvg piece={p} size={40} />
              </span>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
