// Cờ vua: máy trạng thái của một ván thử (PR 3b), hàm thuần có test. Giao diện chỉ gọi các hàm này
// và đưa vào thời điểm hiện tại (ms, từ performance.now()); mọi hết giờ được xét trong `stepMatch`.
//
// Một lượt: [đầu lượt: xét chiếu hết / hết nước đi] → câu hỏi (người: 5 giây; máy: "đang nghĩ…" rồi
// đúng/sai theo mức) → đúng: đi một nước (người: tối đa 60 giây) ; sai / hết giờ: mất lượt (applyPass).
// Bị chiếu mà mất lượt thì lượt sau đối phương trả lời đúng được bắt Vua (máy luôn bắt).

import {
  applyMove,
  initialState,
  moveFromUci,
  moveToSan,
  type ChessColor,
  type ChessState,
} from '../../../engine/chess';
import { chooseChessBotMove, type ChessBotLevel } from '../../../engine/chessBot';
import type { ChessLogEntry } from './chessBoardLogic';
import {
  BOT_THINK_MS,
  CHESS_GAME_MINUTES,
  CHESS_MOVE_SECONDS,
  CHESS_QUESTION_SECONDS,
  VERDICT_MS,
  afterAnswer,
  botAcceptsDraw,
  botAnswer,
  endAtTurnStart,
  endOnTime,
  type ChessEnd,
} from './chessPlay';

export interface MatchConfig {
  level: ChessBotLevel;
  seed: string;
  player: ChessColor;
  questionMs: number;
  moveMs: number;
  gameMs: number;
  /** Máy đi sau khi trả lời đúng bao lâu (ms, cố định). */
  botMoveMs: number;
}

export function matchConfig(level: ChessBotLevel, seed: string, botMoveMs: number): MatchConfig {
  return {
    level,
    seed,
    player: 'w',
    questionMs: CHESS_QUESTION_SECONDS * 1000,
    moveMs: CHESS_MOVE_SECONDS * 1000,
    gameMs: CHESS_GAME_MINUTES * 60_000,
    botMoveMs,
  };
}

export type MatchPhase =
  | { kind: 'question'; at: number }
  | { kind: 'graded'; at: number; correct: boolean; chosen: number | null }
  | { kind: 'move'; at: number }
  | { kind: 'bot-think'; at: number }
  | { kind: 'bot-verdict'; at: number; correct: boolean }
  | { kind: 'bot-move'; at: number }
  | { kind: 'over'; at: number };

export interface MatchState {
  state: ChessState;
  log: ChessLogEntry[];
  last: { from: number; to: number } | null;
  /** Ô vừa bị bắt quân (vệt mực); key = số nước đã đi. */
  ink: { sq: number; key: number } | null;
  /** Số câu đã hỏi trong ván (câu của lượt này là câu số `asked`, đếm từ 1). */
  asked: number;
  correct: { w: number; b: number };
  /** Lời phán gần nhất (để nhân vật đổi trạng thái đúng/sai). */
  verdict: { side: ChessColor; correct: boolean; at: number } | null;
  phase: MatchPhase;
  end: ChessEnd | null;
  startedAt: number;
}

/** Bắt đầu lượt của bên đi: kết thúc nếu luật nói vậy, không thì hỏi câu. */
function beginTurn(m: MatchState, cfg: MatchConfig, at: number): MatchState {
  const end = endAtTurnStart(m.state);
  if (end) return { ...m, end, phase: { kind: 'over', at } };
  const asked = m.asked + 1;
  const phase: MatchPhase = m.state.turn === cfg.player ? { kind: 'question', at } : { kind: 'bot-think', at };
  return { ...m, asked, phase };
}

export function startMatch(cfg: MatchConfig, at: number, state: ChessState = initialState()): MatchState {
  return beginTurn(
    { state, log: [], last: null, ink: null, asked: 0, correct: { w: 0, b: 0 }, verdict: null, phase: { kind: 'over', at }, end: null, startedAt: at },
    cfg,
    at,
  );
}

/** Đi một nước UCI hợp lệ rồi sang lượt mới. Nước lạ thì giữ nguyên. */
function playUci(m: MatchState, cfg: MatchConfig, uci: string, at: number): MatchState {
  const move = moveFromUci(m.state, uci);
  if (!move) return m;
  const san = moveToSan(m.state, move);
  const color = m.state.turn;
  const state = applyMove(m.state, move);
  const log = [...m.log, { uci, san, piece: move.piece, captured: move.captured, color }];
  const inkSq = move.flag === 'en_passant' ? move.to + (color === 'w' ? -16 : 16) : move.to;
  return beginTurn(
    { ...m, state, log, last: { from: move.from, to: move.to }, ink: move.captured ? { sq: inkSq, key: log.length } : m.ink },
    cfg,
    at,
  );
}

/** Mất lượt (sai, hết giờ câu, hết 60 giây nghĩ) rồi sang lượt mới. */
function passTurn(m: MatchState, cfg: MatchConfig, at: number): MatchState {
  return beginTurn({ ...m, state: afterAnswer(m.state, false).state }, cfg, at);
}

/** Người chơi chọn đáp án `chosen` (null = hết giờ) cho câu đang hỏi. */
export function answerQuestion(m: MatchState, correct: boolean, chosen: number | null, at: number): MatchState {
  if (m.phase.kind !== 'question' || m.end) return m;
  const side = m.state.turn;
  return {
    ...m,
    correct: correct ? { ...m.correct, [side]: m.correct[side] + 1 } : m.correct,
    verdict: { side, correct, at },
    phase: { kind: 'graded', at, correct, chosen },
  };
}

/** Người chơi đi nước (chỉ trong lúc được đi). */
export function playerMove(m: MatchState, cfg: MatchConfig, uci: string, at: number): MatchState {
  if (m.phase.kind !== 'move' || m.end || m.state.turn !== cfg.player) return m;
  return playUci(m, cfg, uci, at);
}

/** Mọi việc theo thời gian: hết giờ câu/nước/ván, máy nghĩ, máy trả lời, máy đi. */
export function stepMatch(m: MatchState, cfg: MatchConfig, at: number): MatchState {
  if (m.end) return m;
  if (at - m.startedAt >= cfg.gameMs) return { ...m, end: endOnTime(m.state, m.correct), phase: { kind: 'over', at } };
  const p = m.phase;
  const since = at - p.at;
  switch (p.kind) {
    case 'question':
      return since >= cfg.questionMs ? answerQuestion(m, false, null, at) : m;
    case 'graded':
      if (since < VERDICT_MS) return m;
      return p.correct ? { ...m, phase: { kind: 'move', at } } : passTurn(m, cfg, at);
    case 'move':
      return since >= cfg.moveMs ? passTurn(m, cfg, at) : m;
    case 'bot-think': {
      if (since < BOT_THINK_MS) return m;
      const side = m.state.turn;
      const correct = botAnswer(cfg.level, cfg.seed, m.asked);
      return {
        ...m,
        correct: correct ? { ...m.correct, [side]: m.correct[side] + 1 } : m.correct,
        verdict: { side, correct, at },
        phase: { kind: 'bot-verdict', at, correct },
      };
    }
    case 'bot-verdict':
      if (since < VERDICT_MS) return m;
      return p.correct ? { ...m, phase: { kind: 'bot-move', at } } : passTurn(m, cfg, at);
    case 'bot-move': {
      if (since < cfg.botMoveMs) return m;
      const uci = chooseChessBotMove(m.state, cfg.level, cfg.seed, m.log.length);
      return uci ? playUci(m, cfg, uci, at) : passTurn(m, cfg, at);
    }
    case 'over':
      return m;
  }
}

export function resignMatch(m: MatchState, cfg: MatchConfig, at: number): MatchState {
  if (m.end) return m;
  return { ...m, end: { kind: 'resign', winner: cfg.player === 'w' ? 'b' : 'w' }, phase: { kind: 'over', at } };
}

/** Xin hoà (Q18). Trả ván mới nếu máy nhận, null nếu máy không nhận. */
export function offerDraw(m: MatchState, at: number): MatchState | null {
  if (m.end || !botAcceptsDraw(m.state)) return null;
  return { ...m, end: { kind: 'draw', reason: 'agreed' }, phase: { kind: 'over', at } };
}

/** Còn bao nhiêu ms cho lượt của người chơi (câu hỏi hoặc nước đi), null nếu không phải lúc đó. */
export function playerClockMs(m: MatchState, cfg: MatchConfig, at: number): { kind: 'question' | 'move'; leftMs: number } | null {
  if (m.phase.kind === 'question') return { kind: 'question', leftMs: Math.max(0, cfg.questionMs - (at - m.phase.at)) };
  if (m.phase.kind === 'move') return { kind: 'move', leftMs: Math.max(0, cfg.moveMs - (at - m.phase.at)) };
  return null;
}

/** Bên đang "nghĩ" (để nhân vật hiện bong bóng). */
export function thinkingSide(m: MatchState): ChessColor | null {
  if (m.end) return null;
  if (m.phase.kind === 'question' || m.phase.kind === 'bot-think' || m.phase.kind === 'move' || m.phase.kind === 'bot-move') return m.state.turn;
  return null;
}
