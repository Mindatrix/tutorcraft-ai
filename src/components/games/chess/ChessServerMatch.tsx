'use client';

// Cờ vua PR 4c: a game kept by the server (`?thu-co-vua=1` while the flag is off: 10 minutes, bot
// level 2). The same board, bars, question panel and side panel as the try page (ChessMatch, which
// stays local); here every turn goes through /api/session and /api/session/move. Each turn: the
// question (5 s, the server allows 2.5 s more), right = one move (60 s), wrong or late = the turn
// passes; the bot's turn comes back with the same answer and is shown at its pace. A reload picks
// the game up from the server; a refused move (another tab, an old board) reads the game again.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { initAudio, setSfxEnabled } from '../../../client/audio';
import { play as playSfx } from '../../../client/sfx';
import { ApiError, sessionApi, type FinalizeResponse, type SessionView } from '../../../client/sessionApi';
import { load, remove, save } from '../../../client/storage';
import { isInCheck, materialScore } from '../../../engine/chess';
import { startKitMusic } from '../kit/fight/kitMusic';
import { STUDENT_HOME_LABEL } from '../kit/fight/FlowOverlays';
import { LeaveDialog } from '../kit/GameFrame';
import { HERO_IDS, heroById } from '../kit/fight/heroes/heroData';
import ChessBoard from './ChessBoard';
import { botHeroFor } from './ChessBoardDemo';
import { CHESS_CSS } from './ChessEffects';
import ChessPlayerBar from './ChessPlayerBar';
import ChessQuestionPanel from './ChessQuestionPanel';
import ChessScene from './ChessScene';
import ChessSidePanel from './ChessSidePanel';
import { capturedSummary } from './chessBoardLogic';
import { boardLayout } from './chessLayout';
import { VERDICT_MS, endText, formatClock, moodOf } from './chessPlay';
import {
  chessResultCard,
  chessStep,
  endForCard,
  extendTimeline,
  moveDueMs,
  moveLeftMs,
  onMoveError,
  questionLeftMs,
  revealStep,
  silentTimeout,
  thinkingNow,
  type BotStage,
  type ChessTimeline,
  ghostShown,
  moveGhost,
  sendShownMove,
  shownPastOwn,
  type MoveGhost,
} from './chessServerPlay';
import { CHESS_SFX, CHESS_THEME } from './chessSound';

const TICK_MS = 200;
/** A lost connection is tried again after this long. */
const RETRY_MS = 2_000;

export interface ChessServerMatchProps {
  battleId: string;
  variant: number | null;
  nickname: string;
  avatar: string;
  studentKey: string;
  muted: boolean;
  onToggleMute: () => void;
  /** PR 5b: played from a lesson ("Chơi một mình"): the account's name, no intro, straight into the game; `onLeave` = back to "Bài của tôi". */
  autostart?: { nickname: string; onLeave?: () => void; leaveLabel?: string };
}

/** The leave button's words when the game comes from a lesson. */
export const CHESS_LEAVE_LABEL = 'Về Bài của tôi';

/**
 * Bật cờ Cờ vua (01/01/2027): played alone from a lesson the game's root carries data-solo, and every
 * button a student taps grows from 44 to 48 px with it (CHESS_SOLO_TALL); the try page keeps 44 px.
 * The way back reads as the lesson page says ("Về Bài của em").
 */
export const CHESS_SOLO_TALL = 'group-data-[solo]/cv:min-h-12';

/** Nút quay về (02/01/2027): leaving a game still running, opened by code or link (no autostart). */
export const CHESS_LEAVE_TITLE = 'Rời ván cờ?';
export const CHESS_LEAVE_BODY = 'Ván vẫn tính giờ trên máy chủ. Mở lại đúng đường dẫn này trên máy này để chơi tiếp khi ván còn giờ.';

/** The answer just given, shown for VERDICT_MS before the server's next board. */
interface Graded {
  chosen: number | null;
  right: number;
  correct: boolean;
  at: number;
  next: SessionView;
}

export const chessTokenKey = (battleId: string, variant: number | null) => `tc:chess-session:${battleId}:${variant ?? 0}`;

export default function ChessServerMatch({ battleId, variant, nickname, avatar, studentKey, muted, onToggleMute, autostart }: ChessServerMatchProps) {
  const tokenKey = chessTokenKey(battleId, variant);
  const [stage, setStage] = useState<'intro' | 'playing' | 'result'>('intro');
  const [name, setName] = useState(nickname);
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<SessionView | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [timeline, setTimeline] = useState<ChessTimeline | null>(null);
  const [shown, setShown] = useState(0);
  const [botStage, setBotStage] = useState<BotStage | null>(null);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [final, setFinal] = useState<FinalizeResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [now, setNow] = useState(0);
  const [width, setWidth] = useState(390);
  const [bottom, setBottom] = useState<'w' | 'b'>('w');
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  /** The answer tapped, shown at once (with a tick) until the server grades it; every answer locked. */
  const [picked, setPicked] = useState<number | null>(null);
  /** The student's move drawn at once, until the server answers (sendShownMove). */
  const [ghost, setGhost] = useState<MoveGhost | null>(null);
  const promotion = useRef<string | null>(null);
  /** The latest render's driver, run on each tick of the clock. */
  const driveRef = useRef<() => void>(() => {});
  const heroId = HERO_IDS[0];
  const botHeroId = botHeroFor(heroId);
  // Nút quay về (02/01/2027): by code or link the way back is Góc học sinh; asked first while playing.
  const router = useRouter();
  const [askLeave, setAskLeave] = useState(false);
  const toStudent = () => router.push('/student');

  /** A board from the server: the moves rebuilt here; a reload shows them all at once. */
  const adopt = (v: SessionView, at: number, instant = false) => {
    setView(v);
    setReceivedAt(at);
    if (v.chess) {
      const played = v.chess.played;
      setTimeline((t) => extendTimeline(t, played));
      if (instant) {
        setShown(played.length);
        setBotStage(null);
      }
    }
  };

  /** One call at a time; a 409 reads the game again; no network = try again shortly. */
  const run = async (fn: () => Promise<void>) => {
    if (busy.current || !token) return;
    busy.current = true;
    setPending(true);
    try {
      await fn();
      setNotice(null);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (onMoveError(status) === 'reload') {
        const { view: v } = await sessionApi.current(token).catch(() => ({ view: null }));
        if (v) adopt(v, performance.now(), true);
      } else if (status === 0) {
        setNotice('Mất kết nối, đang thử lại…');
        await new Promise((r) => setTimeout(r, RETRY_MS));
      } else {
        setNotice((e as Error).message);
        await new Promise((r) => setTimeout(r, RETRY_MS));
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  // Width (the board's cell) and the clock.
  useEffect(() => {
    const size = () => setWidth(window.innerWidth);
    size();
    window.addEventListener('resize', size);
    const id = window.setInterval(() => {
      setNow(performance.now());
      driveRef.current();
    }, TICK_MS);
    return () => {
      window.removeEventListener('resize', size);
      window.clearInterval(id);
    };
  }, []);

  // A reload: pick the game up from the server.
  useEffect(() => {
    const saved = load<string | null>(tokenKey, null);
    if (!saved) return;
    sessionApi
      .current(saved)
      .then(({ view: v }) => {
        if (v.status !== 'active' || !v.chess) return remove(tokenKey);
        setToken(saved);
        adopt(v, performance.now(), true);
        setStage('playing');
      })
      .catch(() => remove(tokenKey));
  }, [tokenKey]);

  const begin = async () => {
    initAudio();
    setSfxEnabled(!muted);
    setStarting(true);
    setNotice(null);
    try {
      const res = await sessionApi.start({ battleId, variant, nickname: name.trim() || nickname, avatar, studentKey, castFlow: true, tryChess: true });
      if (!res.view.chess) throw new Error('Trận này không chơi được Cờ vua.');
      save(tokenKey, res.token);
      setToken(res.token);
      setTimeline(null);
      setFinal(null);
      setGraded(null);
      setShown(0);
      setBotStage(null);
      adopt(res.view, performance.now(), true);
      setStage('playing');
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  // From a lesson: no intro, the game opens at once (a timer, so React's dev double-mount cancels
  // the first one; a game left open is picked up by the reload above instead).
  useEffect(() => {
    if (!autostart || load<string | null>(tokenKey, null)) return;
    const t = setTimeout(() => void begin(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = view && stage === 'playing' && !graded ? chessStep(view, shown) : 'wait';

  // Sounds: a move shown (capture / check / move), a verdict, the end.
  const prevShown = useRef(0);
  useEffect(() => {
    const before = prevShown.current;
    prevShown.current = shown;
    if (!timeline || shown <= before || shown >= timeline.states.length) return;
    const p = timeline.played[shown - 1];
    if (!p?.uci) return;
    const e = timeline.log[timeline.logAt[shown] - 1];
    const st = timeline.states[shown];
    playSfx(e?.captured ? CHESS_SFX.capture : isInCheck(st, st.turn) ? CHESS_SFX.check : CHESS_SFX.move);
  }, [shown, timeline]);
  useEffect(() => {
    if (botStage?.kind === 'verdict') playSfx(botStage.right ? CHESS_SFX.right : CHESS_SFX.wrong);
  }, [botStage]);
  useEffect(() => {
    if (final?.chess) playSfx(final.chess.result === 'won' ? CHESS_SFX.win : CHESS_SFX.lose);
  }, [final]);

  // Music while playing.
  useEffect(() => {
    if (muted || stage !== 'playing') return;
    return startKitMusic(CHESS_THEME) ?? undefined;
  }, [muted, stage]);

  // Bật cờ Cờ vua (01/01/2027): a tap shows "Đã chọn" and a short tick at once and locks the answers;
  // another tap while the call runs sends nothing (busy). Right or wrong waits for the server.
  const answer = async (chosen: number) => {
    const q = view?.question;
    if (!q || !token || busy.current || graded) return;
    if (chosen >= 0) {
      setPicked(chosen);
      playSfx(CHESS_SFX.tick);
    }
    try {
      await run(async () => {
        const res = await sessionApi.answer(token, q.id, { chosenIdx: chosen });
        const right = res.reveal?.correctIdx ?? -1;
        playSfx(chosen >= 0 && chosen === right ? CHESS_SFX.right : CHESS_SFX.wrong);
        setGraded({ chosen: chosen >= 0 ? chosen : null, right, correct: chosen >= 0 && chosen === right, at: performance.now(), next: res.view });
      });
    } finally {
      setPicked(null);
    }
  };

  const sendMove = async (uci: string) => {
    const c = view?.chess;
    if (!c || !token) return;
    promotion.current = null;
    const next = timeline ? moveGhost(timeline, Math.min(shown, timeline.states.length - 1), uci) : null;
    await run(() =>
      sendShownMove(
        {
          show: setGhost,
          send: async () => {
            const res = await sessionApi.move(token, c.ply, uci);
            adopt(res.view, performance.now(), !!res.repeat);
            const played = res.view.chess?.played;
            if (played) setShown((s) => shownPastOwn(played, s));
            if (res.late) setNotice('Hết 60 giây: mất lượt.');
          },
          reload: async () => adopt((await sessionApi.current(token)).view, performance.now(), true),
          statusOf: (e) => (e instanceof ApiError ? e.status : 0),
        },
        next,
      ),
    );
  };

  const offer = async (action: 'draw' | 'resign') => {
    if (!token) return;
    await run(async () => {
      const res = await sessionApi.chessOffer(token, action);
      adopt(res.view, performance.now(), true);
      if (action === 'draw' && !res.accepted) setNotice('Máy chỉ nhận hoà khi hai bên chênh không quá 1 điểm và đã qua 20 nước.');
    });
  };

  const toggleMute = () => {
    initAudio();
    setSfxEnabled(muted);
    onToggleMute();
  };

  // The game's driver: the bot's turn at its pace, then whatever the server needs next.
  const drive = () => {
    if (stage !== 'playing' || !view || !token) return;
    const t = performance.now();
    if (graded) {
      if (t - graded.at >= VERDICT_MS) {
        setGraded(null);
        adopt(graded.next, t);
      }
      return;
    }
    const played = view.chess?.played ?? [];
    switch (step) {
      case 'animate': {
        const r = revealStep(played, shown, botStage, t);
        if (r.shown !== shown) setShown(r.shown);
        if (r.stage?.kind !== botStage?.kind || r.stage?.at !== botStage?.at) setBotStage(r.stage);
        return;
      }
      case 'serve':
        void run(async () => adopt((await sessionApi.ready(token, view.state.idx)).view, performance.now()));
        return;
      case 'ask':
        if (silentTimeout('question', questionLeftMs(view, receivedAt, t), null)) void answer(-1);
        return;
      case 'move': {
        const act = silentTimeout('move', moveDueMs(view, receivedAt, t), promotion.current);
        if (act === 'promote') void sendMove(promotion.current!);
        else if (act === 'pass') void run(async () => adopt((await sessionApi.ready(token, view.state.idx)).view, performance.now()));
        return;
      }
      case 'finalize':
        if (final) return;
        void run(async () => {
          const res = await sessionApi.finalize(token);
          setFinal(res);
          remove(tokenKey);
          setStage('result');
        });
        return;
      case 'reload':
        void run(async () => adopt((await sessionApi.current(token)).view, performance.now(), true));
        return;
      default:
        return;
    }
  };
  useEffect(() => {
    driveRef.current = drive;
  });


  if (stage === 'intro' && autostart) return <ChessOpening notice={notice} onRetry={() => void begin()} onLeave={autostart.onLeave} leaveLabel={autostart.leaveLabel} />;
  if (stage === 'intro') return <ChessIntro name={name} onName={setName} starting={starting} notice={notice} onStart={() => void begin()} onBack={toStudent} />;
  if (!view?.chess || !timeline) return <div className="min-h-dvh bg-slate-950 p-4 text-base text-white">Đang mở ván cờ…</div>;

  const c = view.chess;
  const at = Math.min(shown, timeline.states.length - 1);
  const drawn = ghostShown(ghost, at);
  const state = drawn ? drawn.state : timeline.states[at];
  const log = timeline.log.slice(0, timeline.logAt[at]);
  const cap = capturedSummary(log);
  const score = materialScore(state);
  const t = now || receivedAt;
  const qLeft = questionLeftMs(view, receivedAt, t);
  const mLeft = moveLeftMs(view, receivedAt, t);
  const gameLeft = c.running && step !== 'animate' ? Math.max(0, c.gameLeftMs - (t - receivedAt)) : c.gameLeftMs;
  const q = view.question;
  const asking = !!graded || step === 'ask';
  const shownEnd = step === 'finalize' || stage === 'result' ? c.end : null;
  const verdict = graded ? { side: 'w' as const, correct: graded.correct } : botStage?.kind === 'verdict' ? { side: 'b' as const, correct: botStage.right } : null;
  const moodCtx = { end: shownEnd ? endForCard(shownEnd) : null, verdict, thinking: thinkingNow(step, botStage) };
  const layout = boardLayout(width);
  const narrow = width < 768;
  const playerHero = heroById(heroId)!;
  const botHero = heroById(botHeroId)!;
  const botLine = botStage?.kind === 'think' ? 'Máy đang nghĩ câu trả lời…' : botStage?.kind === 'verdict' ? (botStage.right ? 'Máy trả lời đúng: được đi.' : 'Máy trả lời sai: mất lượt.') : null;
  const status =
    botLine ??
    (step === 'move'
      ? c.kingCapturable
        ? 'Máy mất lượt khi đang bị chiếu: bắt Vua để thắng!'
        : c.inCheck
          ? 'Chiếu! Cứu Vua của em.'
          : 'Đúng rồi: đi một nước.'
      : step === 'ask' || graded
        ? 'Trả lời đúng để được đi một nước.'
        : '');

  return (
    <div className="cv-root group/cv relative min-h-dvh overflow-x-hidden pb-6 text-white" data-chess-server data-solo={autostart ? '' : undefined}>
      <style>{CHESS_CSS}</style>
      <ChessScene />
      <div className="relative z-10">
        <header className="flex items-center justify-between gap-2 px-2 py-2">
          <span className="rounded-xl bg-slate-950/85 px-2 py-1 text-base font-black tabular-nums" aria-label={`Ván còn ${formatClock(gameLeft)}`}>
            Ván {formatClock(gameLeft)}
          </span>
          <span className="rounded-xl bg-slate-950/85 px-2 py-1 text-sm font-bold text-amber-200">{autostart ? 'Máy' : 'Chơi thử · máy'} mức {c.level}</span>
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            className="min-h-11 group-data-[solo]/cv:min-h-12 min-w-11 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
          >
            {muted ? 'Bật tiếng' : 'Tắt tiếng'}
          </button>
        </header>
        {autostart?.onLeave ? (
          <div className="flex justify-end px-2 pb-2">
            <button
              type="button"
              onClick={autostart.onLeave}
              className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
              data-chess-leave
            >
              {autostart.leaveLabel ?? CHESS_LEAVE_LABEL}
            </button>
          </div>
        ) : (
          <div className="flex justify-end px-2 pb-2">
            <button
              type="button"
              onClick={() => (stage === 'playing' && !c.end ? setAskLeave(true) : toStudent())}
              className="min-h-12 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
              data-chess-back
            >
              {STUDENT_HOME_LABEL}
            </button>
          </div>
        )}

        <div className="mx-auto flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:justify-center">
          <div className="flex flex-col gap-2" style={{ width: layout.boardPx + 2 * layout.borderPx, marginInline: layout.marginPx }}>
            <ChessPlayerBar name={`Máy · ${botHero.name}`} sideLabel="Đen" heroId={botHeroId} mood={moodOf('b', moodCtx)} score={score.b} lost={cap.byWhite} moveLeftMs={null} correct={c.correct.b} />
            <div className="relative">
              <ChessBoard
                state={state}
                bottom={bottom}
                cell={layout.cell}
                borderPx={layout.borderPx}
                player="w"
                interactive={step === 'move' && !pending}
                lastMove={drawn ? drawn.last : timeline.lastAt[at]}
                onMove={(uci) => void sendMove(uci)}
                ink={drawn ? drawn.ink : timeline.inkAt[at]}
                dimmed={asking}
                onPromotionPending={(uci) => (promotion.current = uci)}
              />
              {asking && q ? (
                <div className="absolute inset-0 z-30 flex items-center justify-center p-1">
                  <ChessQuestionPanel
                    question={{ kind: 'Câu hỏi', word: q.question, options: q.options ?? [], right: graded ? graded.right : -1 }}
                    number={view.state.idx + 1}
                    chosen={graded ? graded.chosen : null}
                    graded={!!graded}
                    leftMs={graded ? 0 : qLeft}
                    totalMs={Math.max(1, view.state.questionTime) * 1000}
                    hint={c.kingCapturable ? 'Máy mất lượt khi đang bị chiếu: đúng là được bắt Vua!' : null}
                    onPick={(i) => void answer(i)}
                    picked={picked}
                  />
                </div>
              ) : null}
            </div>
            <ChessPlayerBar
              name={`Em · ${playerHero.name}`}
              sideLabel="Trắng"
              heroId={heroId}
              mood={moodOf('w', moodCtx)}
              score={score.w}
              lost={cap.byBlack}
              moveLeftMs={step === 'move' ? mLeft : null}
              correct={c.correct.w}
            />
            <p className="min-h-11 rounded-xl bg-slate-950/80 px-2 py-2 text-base font-bold text-amber-100" aria-live="polite" data-chess-status>
              {status}
              {notice ? <span className="ml-2 text-sky-200">{notice}</span> : null}
            </p>
          </div>
          <div className="w-full px-2 lg:w-80">
            <ChessSidePanel
              key={narrow ? 'narrow' : 'wide'}
              log={log}
              narrow={narrow}
              finished={!!c.end}
              onOfferDraw={() => void offer('draw')}
              onResign={() => void offer('resign')}
              onFlip={() => setBottom((b) => (b === 'w' ? 'b' : 'w'))}
            />
          </div>
        </div>
      </div>

      {stage === 'result' && final ? (
        <ChessResult
          final={final}
          onAgain={() => void begin()}
          onLeave={autostart?.onLeave}
          {...(autostart?.onLeave ? { solo: { leaveLabel: autostart.leaveLabel ?? CHESS_LEAVE_LABEL, muted, onToggleMute: toggleMute } } : {})}
        />
      ) : null}
      {/* LeaveDialog is absolute inset-0: a fixed box over the whole screen, however far the page scrolled. */}
      {askLeave && stage === 'playing' ? (
        <div className="fixed inset-0 z-[60]" data-chess-leave-dialog>
          <LeaveDialog title={CHESS_LEAVE_TITLE} body={CHESS_LEAVE_BODY} idPrefix="cv" onStay={() => setAskLeave(false)} onLeave={toStudent} />
        </div>
      ) : null}
    </div>
  );
}

/** From a lesson: the game opening (no name to type); a failed start can be tried again. */
function ChessOpening({ notice, onRetry, onLeave, leaveLabel }: { notice: string | null; onRetry: () => void; onLeave?: () => void; leaveLabel?: string }) {
  return (
    <div className="cv-root group/cv relative min-h-dvh overflow-x-hidden p-3 text-white" data-chess-opening data-solo="">
      <style>{CHESS_CSS}</style>
      <ChessScene />
      <div className="relative z-10 mx-auto mt-8 w-full max-w-md rounded-3xl bg-slate-950/90 p-4 ring-2 ring-amber-300/70" aria-live="polite">
        <p className="text-base font-bold">{notice ? notice : 'Đang mở ván cờ…'}</p>
        {notice ? (
          <button type="button" onClick={onRetry} className="mt-4 min-h-12 w-full rounded-2xl bg-lime-200 px-3 text-lg font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white">
            Thử lại
          </button>
        ) : null}
        {onLeave ? (
          <button type="button" onClick={onLeave} className="mt-2 min-h-11 group-data-[solo]/cv:min-h-12 w-full rounded-2xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-white" data-chess-leave>
            {leaveLabel ?? CHESS_LEAVE_LABEL}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ChessIntro({ name, onName, starting, notice, onStart, onBack }: { name: string; onName: (v: string) => void; starting: boolean; notice: string | null; onStart: () => void; onBack: () => void }) {
  return (
    <div className="cv-root relative min-h-dvh overflow-x-hidden p-3 text-white" data-chess-intro>
      <style>{CHESS_CSS}</style>
      <ChessScene />
      <div className="relative z-10 mx-auto mt-8 w-full max-w-md rounded-3xl bg-slate-950/90 p-4 ring-2 ring-amber-300/70">
        <p className="text-sm font-bold uppercase tracking-wider text-amber-200">Chơi thử</p>
        <h1 className="mt-1 text-3xl font-black">Cờ vua với máy</h1>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-base text-slate-100">
          <li>Mỗi lượt một câu hỏi, 5 giây. Đúng thì được đi một nước (60 giây).</li>
          <li>Sai hoặc hết giờ: mất lượt. Mất lượt khi đang bị chiếu thì máy được bắt Vua.</li>
          <li>Ván 10 phút. Hết giờ: hơn điểm quân thắng, bằng thì so số câu đúng.</li>
        </ul>
        <label className="mt-4 block text-base font-bold" htmlFor="cv-name">
          Tên em
        </label>
        <input
          id="cv-name"
          value={name}
          maxLength={24}
          onChange={(e) => onName(e.target.value)}
          className="mt-1 min-h-11 w-full rounded-2xl bg-slate-800 px-3 text-base text-white outline-none ring-2 ring-white/20 focus-visible:ring-sky-300"
        />
        {notice ? (
          <p className="mt-2 text-base font-bold text-rose-200" role="alert">
            {notice}
          </p>
        ) : null}
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="mt-4 min-h-12 w-full rounded-2xl bg-lime-200 px-3 text-lg font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white disabled:opacity-70"
          data-chess-start
        >
          {starting ? 'Đang mở ván…' : 'Bắt đầu ván'}
        </button>
        <button type="button" onClick={onBack} className="mt-2 min-h-12 w-full rounded-2xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-white" data-chess-intro-back>
          {STUDENT_HOME_LABEL}
        </button>
      </div>
    </div>
  );
}

/**
 * `solo` (played alone from a lesson, 01/01/2027): an X "Đóng" in the corner by the sound button, both
 * buttons at least 48 px, the way back reads "Về Bài của em". Without it (the try page): unchanged.
 */
function ChessResult({ final, onAgain, onLeave, solo }: { final: FinalizeResponse; onAgain: () => void; onLeave?: () => void; solo?: { leaveLabel: string; muted: boolean; onToggleMute: () => void } }) {
  const o = final.chess;
  const card = o ? chessResultCard(o) : null;
  const end = o ? endText(endForCard(o.end)) : null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3" role="dialog" aria-modal="true" aria-label="Kết thúc ván" data-chess-result>
      {solo && onLeave ? (
        <div className="absolute inset-x-0 top-0 flex justify-end gap-2 px-2 py-2" data-chess-result-corner>
          <button
            type="button"
            onClick={solo.onToggleMute}
            aria-pressed={solo.muted}
            className="min-h-11 group-data-[solo]/cv:min-h-12 min-w-11 rounded-2xl bg-slate-950/85 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
          >
            {solo.muted ? 'Bật tiếng' : 'Tắt tiếng'}
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Đóng"
            className="flex h-11 min-h-11 w-11 min-w-11 items-center justify-center self-center rounded-xl bg-slate-950/85 text-base text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
            data-chess-close
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : null}
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-4 text-center text-white ring-2 ring-amber-300">
        {card && end ? (
          <>
            <p className="text-sm font-bold text-amber-200">{end.title}</p>
            <p className="mt-1 text-3xl font-black">{card.title}</p>
            <p className="mt-2 text-4xl tracking-widest" role="img" aria-label={`${card.stars} trên 3 sao`} data-chess-stars={card.stars}>
              <span className="text-amber-300">{'★'.repeat(card.stars)}</span>
              <span className="text-slate-500">{'★'.repeat(3 - card.stars)}</span>
            </p>
            <p className="mt-2 text-base text-slate-100">{end.detail}</p>
            {card.lines.map((l) => (
              <p key={l} className="mt-1 text-sm text-slate-200">
                {l}
              </p>
            ))}
          </>
        ) : (
          <p className="text-base">{final.flagged ? 'Ván này bị đánh dấu do trả lời quá nhanh.' : (final.error ?? 'Ván đã xong.')}</p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" autoFocus onClick={onAgain} className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-2xl bg-lime-200 px-3 text-base font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white">
            Ván mới
          </button>
          {onLeave ? (
            <button type="button" onClick={onLeave} className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-2xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-white" data-chess-leave>
              {solo?.leaveLabel ?? CHESS_LEAVE_LABEL}
            </button>
          ) : (
            <Link href="/student" className="flex min-h-12 items-center justify-center rounded-2xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-white" data-chess-result-back>
              {STUDENT_HOME_LABEL}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
