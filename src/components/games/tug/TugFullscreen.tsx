'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { NO_TUG, TEAM_NAMES, meanText, type AnswerReveal, type BattleState, type PublicQuestion, type TeamId, type TugBoard, type TugPull } from '../../../engine';
import type { AnswerPayload } from '../../AnswerPanel';
import type { HeroLook } from '../stageKit';
import { flatLookFor } from '../kit/hero/flatLook';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, TopBar, WaitNote, questionNumber } from '../kit/GameFrame';
import { CountMeter, type CountBar } from '../kit/Meters';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import TugStage from './TugStage';
import TugWindow from './TugWindow';
import { classLean, classRopeText, classSides, soloSides } from './TugClassBoard';
import { TUG_WORDS as W, ropeText, tugRevealLine } from './tugWords';

// Kéo co, full screen (owner, 09/12/2026), built on the game kit (../kit) like Leo núi, in steps:
//  1. the field: the rope, the ribbon, the two win lines; "Chạm để kéo";
//  2. the question on its own screen (clock, both sides' pulls, four large answers; on a phone the
//     window under the answers shows the rope);
//  3. right / wrong with the right answer marked and what the rope did; a card when the rope crosses
//     a line (the game ends there); "Chạm để tiếp tục".
// Alone (the server serves each question when the student taps, useCastFlow) the computer pulls on
// its own plan (the race's bot, by level). The rope comes from the server (state.tug, engine tug.ts),
// never from this screen. A wrong answer or a time-out never pulls the rope back.
// Kéo co cả lớp (`classMatch`): the questions come on the class's clock (no tap); the rope is the
// room's board (aggregate only: the two teams' means). The student's own pulls are on their screen only.

export interface TugFullscreenProps {
  hero: HeroLook;
  state: BattleState;
  /** The state before the answer being revealed. */
  before: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Tap flow (the server waits for the tap). false: an older session, steps move on by themselves. */
  tapFlow: boolean;
  casting: boolean;
  castError: string | null;
  onCast: () => void;
  onContinue: () => void;
  timeLeft: number;
  freezeLeft: number;
  questionTime: number;
  pending: boolean;
  blurred: boolean;
  onAnswer: (p: AnswerPayload) => void;
  onPair: (left: number, right: number) => void;
  reviewMarks: readonly number[];
  onToggleReview: (index: number) => void;
  onCharge?: (r: number) => void;
  onAdvance?: (r: number) => void;
  subtitles?: ReactNode;
  netError: string | null;
  onRetry?: () => void;
  halted: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onLeave: () => void;
  /** Kéo co cả lớp. */
  classMatch?: boolean;
  /** The class's rope (the room's scores; aggregate only). */
  board?: TugBoard | null;
  /** The student's team. */
  myTeam?: TeamId | null;
}

/** A box's height in px (the field keeps the rope between the bars and the buttons). */
function useHeight() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setH(Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, h] as const;
}

const PULLED: Record<TugPull, 'left' | 'right' | 'both' | 'none'> = { me: 'left', bot: 'right', both: 'both', none: 'none' };

/** What the field shows; it changes only while the field is on screen, so the pull is seen. */
interface Shown {
  key: string;
  lean: number;
  pull: number;
  pulled: 'left' | 'right' | 'both' | 'none';
}

export default function TugFullscreen(p: TugFullscreenProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const classMatch = !!p.classMatch;
  const dialogs = useGameDialogs('tug_of_war', !classMatch);
  const board = classMatch ? (p.board ?? null) : null;
  const myTeam = classMatch ? (p.myTeam ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);

  const tug = p.state.tug ?? NO_TUG;
  const line = classMatch ? (board?.line ?? tug.line) : tug.line;
  const look = flatLookFor(p.hero);
  const sides = classMatch ? classSides(myTeam, look) : soloSides(look);
  const lean = classMatch ? classLean(board, myTeam) : line > 0 ? tug.rope / line : 0;

  // The field: the tug plays when it comes back on screen (alone), or as the class's rope moves.
  const key = classMatch ? String(board?.rope ?? 0) : String(tug.answered);
  const [shown, setShown] = useState<Shown>({ key, lean, pull: 0, pulled: 'none' });
  if ((classMatch || step === 'scene') && shown.key !== key) {
    const pulled = classMatch ? (lean > shown.lean ? 'left' : lean < shown.lean ? 'right' : 'none') : PULLED[tug.lastPull];
    setShown({ key, lean, pull: shown.pull + 1, pulled });
  }

  // The reveal: what the answer did (from the server's state).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.tug ?? tug;
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : after.lastPull === 'me' || after.lastPull === 'both' ? 'hit' : 'miss';
  const terms = { hit: W.hit, miss: W.miss, timeout: W.timeout };
  const revealText = !p.feedback
    ? null
    : classMatch
      ? `${kind === 'hit' ? `Em vừa kéo giúp ${myTeam ? TEAM_NAMES[myTeam] : 'đội em'} một nấc. ` : 'Dây không bị kéo ngược vì em. '}${board ? `${classRopeText(board, myTeam)}.` : ''}`
      : tugRevealLine(kind, after);
  const won = !classMatch && p.feedback && after.winner ? after.winner : null;

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal') p.onContinue();
  };
  const pull = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: pull, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: p.onAnswer });
  useBodyScrollLock();

  const [barRef, barH] = useHeight();
  const [metersRef, metersH] = useHeight();
  const [footRef, footH] = useHeight();

  // ------------------------------------------------------------------------- bars and the chip
  const total = Math.max(1, p.total);
  const meters: CountBar[] = classMatch
    ? (() => {
        const us = board?.teams.find((t) => t.team === (myTeam ?? 'A'));
        const them = board?.teams.find((t) => t.team !== (myTeam ?? 'A'));
        return [
          { label: us ? `${us.name}${myTeam ? ` (${W.myTeam})` : ''}` : W.myTeam, value: us?.mean ?? 0, max: total, fill: 'bg-sky-400', text: us ? meanText(us.mean) : '–', spoken: us ? `${us.name} trung bình ${meanText(us.mean)} câu đúng mỗi bạn` : 'Chưa có số của đội' },
          { label: them?.name ?? 'Đội bạn', value: them?.mean ?? 0, max: total, fill: 'bg-orange-400', text: them ? meanText(them.mean) : '–', spoken: them ? `${them.name} trung bình ${meanText(them.mean)} câu đúng mỗi bạn` : 'Chưa có số của đội bạn' },
        ];
      })()
    : [
        { label: W.myPulls, value: tug.me, max: total, fill: 'bg-sky-400', spoken: `Em đã kéo ${tug.me} lần` },
        { label: W.botPulls, value: tug.bot, max: total, fill: 'bg-orange-400', spoken: `Máy đã kéo ${tug.bot} lần` },
      ];
  const meterRow = (className?: string) => meters.map((b) => <CountMeter key={b.label} bar={b} className={className} marker="tug-meter" />);
  const towardUs = Math.round(lean * line * 10) / 10;
  const toLine = Math.max(0, Math.round((line - towardUs) * 10) / 10);
  const ropeLine = classMatch ? (board ? classRopeText(board, myTeam) : 'Dây đang ở giữa') : ropeText(tug.rope, line, 'em', 'máy');
  const chipSpoken = `Em đã kéo ${tug.me} lần. ${ropeLine}`;

  return (
    <GameFrame
      bg="bg-emerald-900"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="tg" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="tg" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <TugStage left={sides.left} right={sides.right} lean={shown.lean} pullKey={shown.pull} pulled={shown.pulled} lineLabel={W.line} safeTop={barH + (metersH ? metersH + 8 : 0)} safeBottom={footH} />
      {step !== 'scene' && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      <div ref={barRef} className="relative z-10">
        <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
          <div className="ml-auto flex h-11 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={chipSpoken} data-tug-chip="">
            <div aria-hidden className="flex min-w-0 flex-col items-center justify-center px-0.5 leading-none text-sky-200 sm:flex-row sm:gap-1 sm:px-1">
              <span className="text-[10px] font-bold sm:text-xs">{W.me}</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{tug.me}</span>
            </div>
            <div aria-hidden className="flex min-w-0 flex-col items-center justify-center px-0.5 leading-none text-amber-200 sm:flex-row sm:gap-1 sm:px-1">
              <span className="text-[10px] font-bold sm:text-xs">Tới vạch</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{String(toLine).replace('.', ',')}</span>
            </div>
          </div>
        </TopBar>
      </div>

      {step === 'scene' && (
        <>
          <div ref={metersRef} className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
            {meterRow()}
            <p className="col-span-2 text-center text-[11px] font-bold text-slate-200" data-tug-rope-text="">
              {ropeLine}
            </p>
          </div>
          {/* The whole field is the pull button (tap anywhere) */}
          <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={pull} disabled={!p.tapFlow} />
          <div ref={footRef} className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {p.subtitles}
            {p.castError && <AlertNote>{p.castError}</AlertNote>}
            {p.tapFlow || !classMatch ? (
              <TapButton ref={cta} onClick={pull} disabled={!p.tapFlow || p.casting || !!p.halted}>
                {p.casting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> {W.pulling}
                  </>
                ) : p.castError ? (
                  'Thử lại'
                ) : (
                  W.pullCta
                )}
              </TapButton>
            ) : (
              <WaitNote>{W.waitNext}</WaitNote>
            )}
            {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{W.pullHint}</p>}
          </div>
        </>
      )}

      {(step === 'question' || step === 'reveal') && p.question && (
        <QuestionStep
          boxRef={questionBox}
          banner={
            step === 'reveal' ? (
              <div className="space-y-2">
                <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={HOLDING} />
                {won && <EndCard won={won === 'me'} />}
              </div>
            ) : null
          }
          beats={[]}
          netError={step === 'question' && !p.halted ? p.netError : null}
          onRetry={p.onRetry}
        >
          <QuestionScreen
            question={p.question}
            state={p.state}
            total={p.total}
            timeLeft={p.timeLeft}
            freezeLeft={p.freezeLeft}
            questionTime={p.questionTime}
            meters={<>{meterRow('flex-1')}</>}
            pending={p.pending}
            blurred={p.blurred}
            reveal={step === 'reveal' ? (p.feedback?.reveal ?? null) : null}
            onAnswer={p.onAnswer}
            onPair={p.onPair}
            strikeMode={strike.on}
            onStrikeMode={strike.setMode}
            struck={strike.struck}
            onStrike={strike.toggle}
            marked={p.reviewMarks.includes(p.question.index)}
            onToggleMark={() => p.onToggleReview(p.question!.index)}
            onCharge={p.onCharge}
            onAdvance={p.onAdvance}
            scene={step === 'question' ? <TugWindow left={sides.left} right={sides.right} lean={lean} className="flex-1 sm:hidden" /> : undefined}
          />
        </QuestionStep>
      )}

      {step === 'reveal' && (
        <StepFooter
          mark={p.question ? { marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) } : null}
          ctaRef={cta}
          onContinue={p.tapFlow ? advance : null}
          label={W.continueCta}
        />
      )}

      {p.halted && <HaltedAlert message={p.halted} />}
    </GameFrame>
  );
}

/** The rope crossed a line alone against the computer: the game ends after this reveal. */
function EndCard({ won }: { won: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl p-3 ring-2 ${won ? 'bg-emerald-950 ring-emerald-400' : 'bg-slate-900 ring-orange-400'}`} data-tug-end={won ? 'win' : 'lose'}>
      <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
        <circle cx="24" cy="24" r="22" fill={won ? '#065f46' : '#7c2d12'} />
        <line x1="6" y1="28" x2="42" y2="28" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
        <path d="M21 28 L27 28 L25.5 37 L24 35 L22.5 37 Z" fill="#dc2626" />
        <line x1={won ? 14 : 34} y1="12" x2={won ? 14 : 34} y2="40" stroke="#f8fafc" strokeWidth="2.4" />
      </svg>
      <div className="min-w-0">
        <div className={`text-lg font-black ${won ? 'text-emerald-200' : 'text-orange-200'}`}>{won ? 'Em thắng ván kéo co!' : 'Máy thắng ván này'}</div>
        <p className="text-sm font-semibold text-slate-200">{won ? 'Dây đã qua vạch bên em. Chạm để xem kết quả.' : 'Không sao, ván sau kéo lại nhé. Chạm để xem kết quả.'}</p>
      </div>
    </div>
  );
}

/** The reveal's picture for a miss: two hands holding the rope still, not pulled back (48×48). */
const HOLDING = (
  <>
    <circle cx="24" cy="24" r="22" fill="#881337" />
    <line x1="6" y1="26" x2="42" y2="26" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
    <circle cx="18" cy="26" r="4.5" fill="#fecdd3" />
    <circle cx="27" cy="26" r="4.5" fill="#fecdd3" />
  </>
);
