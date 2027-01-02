'use client';

// Cờ vua: màn một ván ở chế độ THỬ (PR 3b): cảnh sân đình, thanh máy (trên) và thanh người chơi
// (dưới), câu hỏi mỗi lượt đè lên bàn (bàn mờ nhẹ), đồng hồ 60 giây mỗi nước và 30 phút mỗi ván,
// hiệu ứng, nhạc và tiếng báo. Chưa có máy chủ, chưa có cờ bật: luật và máy chạy ngay trên máy em.
// Logic nằm trong chessMatch.ts (hàm thuần); ở đây chỉ đưa thời gian vào và vẽ.

import { useEffect, useRef, useState } from 'react';
import { initAudio, setSfxEnabled } from '../../../client/audio';
import { play as playSfx } from '../../../client/sfx';
import { gameStatus, isInCheck, materialScore } from '../../../engine/chess';
import { KO_SLOW_MS } from '../../../engine/gameKit';
import { DEMO_QUESTIONS } from '../kit/fight/demoContent';
import { startKitMusic } from '../kit/fight/kitMusic';
import { heroById, type HeroId } from '../kit/fight/heroes/heroData';
import ChessBoard from './ChessBoard';
import { CHESS_CSS, EndCard, KnockoutBanner, usePrefersReducedMotion } from './ChessEffects';
import ChessPlayerBar from './ChessPlayerBar';
import ChessQuestionPanel from './ChessQuestionPanel';
import ChessScene from './ChessScene';
import ChessSidePanel from './ChessSidePanel';
import { capturedSummary } from './chessBoardLogic';
import { boardLayout } from './chessLayout';
import {
  answerQuestion,
  offerDraw,
  playerClockMs,
  playerMove,
  resignMatch,
  startMatch,
  stepMatch,
  thinkingSide,
  type MatchConfig,
  type MatchState,
} from './chessMatchState';
import { VERDICT_MS, formatClock, isKnockout, moodOf, questionAt } from './chessPlay';
import { CHESS_SFX, CHESS_THEME } from './chessSound';

/** Nhịp kiểm đồng hồ (ms). */
const TICK_MS = 200;
/** Màn kết thúc hiện sau chữ CHIẾU HẾT bao lâu (ms, cộng thêm KO_SLOW_MS). */
const END_AFTER_KO_MS = 1_100;

export interface ChessMatchProps {
  cfg: MatchConfig;
  startAt: number;
  width: number;
  heroId: HeroId;
  botHeroId: HeroId;
  muted: boolean;
  onToggleMute: () => void;
  onAgain: () => void;
  onExit: () => void;
}

export default function ChessMatch({ cfg, startAt, width, heroId, botHeroId, muted, onToggleMute, onAgain, onExit }: ChessMatchProps) {
  const [m, setM] = useState<MatchState>(() => startMatch(cfg, startAt));
  const [now, setNow] = useState(startAt);
  const [bottom, setBottom] = useState<'w' | 'b'>('w');
  const [notice, setNotice] = useState<string | null>(null);
  const reduced = usePrefersReducedMotion();
  const layout = boardLayout(width);
  const narrow = width < 768;
  const ended = m.end !== null;

  // Đồng hồ: mọi hết giờ, máy nghĩ / trả lời / đi đều xét trong stepMatch.
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = performance.now();
      setNow(t);
      setM((x) => stepMatch(x, cfg, t));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [cfg]);

  // Nhạc nền (tạo bằng mã), tắt khi tắt tiếng hoặc ván xong.
  useEffect(() => {
    if (muted || ended) return;
    return startKitMusic(CHESS_THEME) ?? undefined;
  }, [muted, ended]);

  // Tiếng báo theo thay đổi của ván.
  const prev = useRef(m);
  useEffect(() => {
    const p = prev.current;
    prev.current = m;
    if (m.verdict && m.verdict !== p.verdict) playSfx(m.verdict.correct ? CHESS_SFX.right : CHESS_SFX.wrong);
    if (m.log.length > p.log.length) {
      const e = m.log[m.log.length - 1];
      playSfx(e.captured ? CHESS_SFX.capture : isInCheck(m.state, m.state.turn) ? CHESS_SFX.check : CHESS_SFX.move);
    }
    if (m.end && !p.end) {
      const won = m.end.kind !== 'draw' && m.end.winner === cfg.player;
      playSfx(won ? CHESS_SFX.win : CHESS_SFX.lose);
    }
  }, [m, cfg.player]);

  const toggleMute = () => {
    initAudio();
    setSfxEnabled(muted);
    onToggleMute();
  };

  const question = questionAt(DEMO_QUESTIONS, Math.max(0, m.asked - 1));
  const asking = m.phase.kind === 'question' || m.phase.kind === 'graded';
  const clock = playerClockMs(m, cfg, now);
  const score = materialScore(m.state);
  const cap = capturedSummary(m.log);
  const recentVerdict = m.verdict && now - m.verdict.at < VERDICT_MS + 700 ? m.verdict : null;
  const moodCtx = { end: m.end, verdict: recentVerdict, thinking: thinkingSide(m) };
  const gameLeft = cfg.gameMs - (now - m.startedAt);
  const ko = isKnockout(m.end);
  const showEnd = ended && (!ko || now - m.phase.at >= KO_SLOW_MS + END_AFTER_KO_MS);
  const loserKing = (() => {
    if (!ko || !m.end || m.end.kind === 'draw' || !m.end.winner) return -1;
    return m.state.board.findIndex((p) => p === (m.end!.kind !== 'draw' && m.end!.winner === 'w' ? 'k' : 'K'));
  })();

  const botLine = (() => {
    switch (m.phase.kind) {
      case 'bot-think':
        return 'Máy đang nghĩ câu trả lời…';
      case 'bot-verdict':
        return m.phase.correct ? 'Máy trả lời đúng: được đi.' : 'Máy trả lời sai: mất lượt.';
      case 'bot-move':
        return 'Máy đang chọn nước…';
      case 'move':
        return m.state.kingCapturable ? 'Đối thủ mất lượt khi đang bị chiếu: bắt Vua để thắng!' : gameStatus(m.state).kind === 'ongoing' && isInCheck(m.state, m.state.turn) ? 'Chiếu! Cứu Vua của bạn.' : 'Đúng rồi: đi một nước.';
      default:
        return null;
    }
  })();

  const playerWon = !m.end || m.end.kind === 'draw' || !m.end.winner ? null : m.end.winner === cfg.player;
  const playerHero = heroById(heroId)!;
  const botHero = heroById(botHeroId)!;

  return (
    <div className="cv-root relative min-h-dvh overflow-x-hidden pb-6 text-white" data-chess-match>
      <style>{CHESS_CSS}</style>
      <ChessScene />
      <div className="relative z-10">
        <header className="flex items-center justify-between gap-2 px-2 py-2">
          <span className="rounded-xl bg-slate-950/85 px-2 py-1 text-base font-black tabular-nums" aria-label={`Ván còn ${formatClock(gameLeft)}`}>
            Ván {formatClock(gameLeft)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              className="min-h-11 min-w-11 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
              data-chess-mute
            >
              {muted ? 'Bật tiếng' : 'Tắt tiếng'}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-11 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
              data-chess-exit
            >
              Thoát
            </button>
          </div>
        </header>

        <div className="mx-auto flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:justify-center">
          <div className="flex flex-col gap-2" style={{ width: layout.boardPx + 2 * layout.borderPx, marginInline: layout.marginPx }}>
            <ChessPlayerBar
              name={`Máy · ${botHero.name}`}
              sideLabel="Đen"
              heroId={botHeroId}
              mood={moodOf('b', moodCtx)}
              score={score.b}
              lost={cap.byWhite}
              moveLeftMs={null}
              correct={m.correct.b}
            />
            <div className="relative">
              <ChessBoard
                state={m.state}
                bottom={bottom}
                cell={layout.cell}
                borderPx={layout.borderPx}
                player={cfg.player}
                interactive={m.phase.kind === 'move' && !ended}
                lastMove={m.last}
                onMove={(uci) => setM((x) => playerMove(x, cfg, uci, performance.now()))}
                ink={reduced ? null : m.ink}
                dimmed={asking}
                fallenKing={reduced ? -1 : loserKing}
              />
              {asking && !ended ? (
                <div className="absolute inset-0 z-30 flex items-center justify-center p-1">
                  <ChessQuestionPanel
                    question={question}
                    number={m.asked}
                    chosen={m.phase.kind === 'graded' ? m.phase.chosen : null}
                    graded={m.phase.kind === 'graded'}
                    leftMs={clock?.kind === 'question' ? clock.leftMs : 0}
                    totalMs={cfg.questionMs}
                    hint={m.state.kingCapturable ? 'Đối thủ mất lượt khi đang bị chiếu: đúng là được bắt Vua!' : null}
                    onPick={(i) => setM((x) => answerQuestion(x, i === question.right, i, performance.now()))}
                  />
                </div>
              ) : null}
              {ko && m.end ? <KnockoutBanner end={m.end} /> : null}
            </div>
            <ChessPlayerBar
              name={`Bạn · ${playerHero.name}`}
              sideLabel="Trắng"
              heroId={heroId}
              mood={moodOf('w', moodCtx)}
              score={score.w}
              lost={cap.byBlack}
              moveLeftMs={clock?.kind === 'move' ? clock.leftMs : null}
              correct={m.correct.w}
            />
            <p className="min-h-11 rounded-xl bg-slate-950/80 px-2 py-2 text-base font-bold text-amber-100" aria-live="polite" data-chess-status>
              {botLine ?? (asking ? 'Trả lời đúng để được đi một nước.' : '')}
              {notice ? <span className="ml-2 text-sky-200">{notice}</span> : null}
            </p>
          </div>
          <div className="w-full px-2 lg:w-80">
            <ChessSidePanel
              key={narrow ? 'narrow' : 'wide'}
              log={m.log}
              narrow={narrow}
              finished={ended}
              onOfferDraw={() => {
                const next = offerDraw(m, performance.now());
                if (next) setM(next);
                else setNotice('Máy chỉ nhận hoà khi hai bên chênh không quá 1 điểm và đã qua 20 nước.');
              }}
              onResign={() => setM((x) => resignMatch(x, cfg, performance.now()))}
              onFlip={() => setBottom((b) => (b === 'w' ? 'b' : 'w'))}
            />
          </div>
        </div>
      </div>

      {showEnd && m.end ? (
        <EndCard
          end={m.end}
          playerWon={playerWon}
          detailExtra={`Điểm quân ${score.w}–${score.b} · Câu đúng ${m.correct.w}–${m.correct.b}`}
          onAgain={onAgain}
          onExit={onExit}
        />
      ) : null}
    </div>
  );
}
