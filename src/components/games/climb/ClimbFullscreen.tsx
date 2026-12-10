'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { NO_CLIMB, climbStations, meanText, mountainHeight, stationJustReached, type AnswerReveal, type BattleState, type ClimbBest, type ClimbBoard, type PublicQuestion } from '../../../engine';
import type { AnswerPayload } from '../../AnswerPanel';
import type { HeroLook } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, TopBar, WaitNote, questionNumber } from '../kit/GameFrame';
import { CountMeter, type CountBar } from '../kit/Meters';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import MountainScene from './MountainScene';
import ClimbWindow from './ClimbWindow';
import { ClimbLeaders, climbMarks } from './ClimbClassBoard';
import { CLIMB_WORDS as W, climbLine } from './climbWords';

// Leo núi, full screen (owner, 07/12/2026), built on the game kit (../kit) like Đua thuyền, in steps:
//  1. the mountain: the trail of steps, the rest stations, the student's best on this device and the
//     summit flag; "Chạm để leo";
//  2. the question on its own screen (clock, the height and the best, four large answers; on a phone
//     the window under the answers shows the student on the slope);
//  3. right / wrong with the right answer marked and how many steps it climbed; a reward card when the
//     climb reaches a rest station or the top; "Chạm để tiếp tục".
// Played alone (the server serves each question when the student taps, useCastFlow): the reveal and
// the mountain are not answer time. The steps come from the server (state.climb, climb.ts), never
// from this screen. A wrong answer or a timeout never moves the climber down.
// Leo núi cả lớp (09/12/2026, `classMatch`): the questions come on the class's clock (no tap); the
// student's own height, the class mean and the leading rope teams (`board`, aggregate only: nobody
// else's height) replace the best on this device, which a class match does not keep.

export interface ClimbFullscreenProps {
  hero: HeroLook;
  state: BattleState;
  /** The state before the answer being revealed. */
  before: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Leo núi cả lớp: the class mountain from the server ("Thêm giờ" keeps it). Else as tall as `total`. */
  height?: number;
  /** The best climb of this mountain on this device, before this run. */
  best: ClimbBest | null;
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
  /** Leo núi cả lớp. */
  classMatch?: boolean;
  /** The class's mountain (the room's scores; aggregate only). */
  board?: ClimbBoard | null;
  /** The student's rope team. */
  myGroup?: number | null;
}

/** A box's height in px (the mountain keeps the trail between the bars and the buttons). */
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

/** What the mountain shows; it changes only while the mountain is on screen, so the climb is seen. */
interface Shown {
  steps: number;
  from: number;
  answered: number;
  rested: number;
}

export default function ClimbFullscreen(p: ClimbFullscreenProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const classMatch = !!p.classMatch;
  const dialogs = useGameDialogs('mountain_climb', !classMatch);
  // A class match keeps no best on this device.
  const best = classMatch ? null : p.best;
  const board = classMatch ? (p.board ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);

  const height = p.height ?? mountainHeight(p.total);
  const stations = climbStations(height);
  const climb = p.state.climb ?? NO_CLIMB;
  const before = p.before.climb ?? NO_CLIMB;
  const steps = Math.min(height, climb.steps);
  const summit = height > 0 && steps >= height;

  // The mountain: the hop and the "Nghỉ chút" bubble play when it comes back on screen.
  // `rested`: the answer count of the last miss (a new key for each), 0 after a right answer.
  const [shown, setShown] = useState<Shown>({ steps, from: steps, answered: climb.answered, rested: 0 });
  if (step === 'scene' && shown.answered !== climb.answered) {
    setShown({ steps, from: shown.steps, answered: climb.answered, rested: climb.lastGain === 0 && climb.answered > 0 ? climb.answered : 0 });
  }

  // The reveal: what the answer did (from the server's state).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.climb ?? climb;
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : after.lastGain > 0 ? 'hit' : 'miss';
  const afterSteps = Math.min(height, after.steps);
  const reachedStation = kind === 'hit' ? stationJustReached(stations, Math.min(height, before.steps), afterSteps) : -1;
  const reachedTop = kind === 'hit' && height > 0 && afterSteps >= height && before.steps < height;
  const passedBest = kind === 'hit' && best !== null && best.steps > 0 && before.steps <= best.steps && afterSteps > best.steps;
  const terms = { hit: after.lastGain >= 2 ? W.hit2 : W.hit, miss: W.miss, timeout: W.timeout };
  const revealText = p.feedback ? climbLine(kind, afterSteps, height, after.streak) : null;

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal') p.onContinue();
  };
  const climbUp = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: climbUp, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: p.onAnswer });
  useBodyScrollLock();

  const [barRef, barH] = useHeight();
  const [metersRef, metersH] = useHeight();
  const [footRef, footH] = useHeight();

  // ------------------------------------------------------------------------- bars and the chip
  const bestSteps = best?.steps ?? 0;
  const classMean = board?.mean ?? 0;
  const second: CountBar = classMatch
    ? {
        label: W.classMean,
        value: classMean,
        max: height,
        fill: 'bg-sky-400',
        text: board ? `${meanText(classMean)}/${height}` : '–',
        spoken: board ? `Cả lớp trung bình bậc ${meanText(classMean)} trên ${height}` : 'Chưa có số của cả lớp',
      }
    : {
        label: W.best,
        value: bestSteps,
        max: height,
        fill: 'bg-violet-400',
        text: best ? `${bestSteps}/${height}` : W.noBest,
        spoken: best ? `Kỷ lục của em: bậc ${bestSteps} trên ${height}` : 'Em chưa có kỷ lục ở núi này',
      };
  const meters: CountBar[] = [{ label: W.height, value: steps, max: height, fill: 'bg-amber-400', spoken: `Em ở bậc ${steps} trên ${height}` }, second];
  const meterRow = (className?: string) => meters.map((b) => <CountMeter key={b.label} bar={b} className={className} marker="climb-meter" />);
  const chipSpoken = classMatch
    ? `Em ở bậc ${steps} trên ${height}${board ? `, cả lớp trung bình ${meanText(classMean)}` : ''}`
    : `Em ở bậc ${steps} trên ${height}${best ? `, kỷ lục ${bestSteps}` : ''}`;
  const chip2 = classMatch ? { label: W.classShort, value: board ? meanText(classMean) : '–' } : { label: W.bestShort, value: best ? String(bestSteps) : '–' };

  return (
    <GameFrame
      bg="bg-sky-900"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="cl" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="cl" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <MountainScene
        hero={p.hero}
        steps={shown.steps}
        from={shown.from}
        height={height}
        stations={stations}
        best={best?.steps ?? null}
        marks={board ? climbMarks(board, p.myGroup ?? null) : undefined}
        pose={summit && step === 'scene' ? 'summit' : step === 'scene' && shown.rested === 0 ? 'climb' : 'rest'}
        restKey={shown.rested}
        safeTop={barH + (metersH ? metersH + 8 : 0)}
        safeBottom={footH}
      />
      {step !== 'scene' && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      <div ref={barRef} className="relative z-10">
        <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
          <div className="ml-auto flex h-11 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={chipSpoken} data-climb-chip="">
            <div aria-hidden className="flex min-w-0 flex-col items-center justify-center px-0.5 leading-none text-amber-200 sm:flex-row sm:gap-1 sm:px-1">
              <span className="text-[10px] font-bold sm:text-xs">{W.step}</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">
                {steps}/{height}
              </span>
            </div>
            <div aria-hidden className={`flex min-w-0 flex-col items-center justify-center px-0.5 leading-none sm:flex-row sm:gap-1 sm:px-1 ${classMatch ? 'text-sky-300' : 'text-violet-300'}`}>
              <span className="text-[10px] font-bold sm:text-xs">{chip2.label}</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{chip2.value}</span>
            </div>
          </div>
        </TopBar>
      </div>

      {step === 'scene' && (
        <>
          <div ref={metersRef} className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
            {meterRow()}
            {board && <ClimbLeaders board={board} myGroup={p.myGroup ?? null} />}
          </div>
          {/* The whole mountain is the climb button (tap anywhere) */}
          <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={climbUp} disabled={!p.tapFlow} />
          <div ref={footRef} className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {p.subtitles}
            {p.castError && <AlertNote>{p.castError}</AlertNote>}
            {p.tapFlow || !classMatch ? (
              <TapButton ref={cta} onClick={climbUp} disabled={!p.tapFlow || p.casting || !!p.halted}>
                {p.casting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> {W.climbing}
                  </>
                ) : p.castError ? (
                  'Thử lại'
                ) : (
                  W.climbCta
                )}
              </TapButton>
            ) : (
              <WaitNote>{W.waitNext}</WaitNote>
            )}
            {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{W.climbHint}</p>}
          </div>
        </>
      )}

      {(step === 'question' || step === 'reveal') && p.question && (
        <QuestionStep
          boxRef={questionBox}
          banner={
            step === 'reveal' ? (
              <div className="space-y-2">
                <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={RESTING} />
                {(reachedTop || reachedStation >= 0 || passedBest) && <RewardCard top={reachedTop} station={reachedStation >= 0 ? (W.stations[reachedStation] ?? `Trạm ${reachedStation + 1}`) : null} best={passedBest} />}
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
            scene={step === 'question' ? <ClimbWindow hero={p.hero} steps={steps} height={height} className="flex-1 sm:hidden" /> : undefined}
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

/** The reward of the reveal: the top, a rest station, or past the student's own best. */
function RewardCard({ top, station, best }: { top: boolean; station: string | null; best: boolean }) {
  if (!top && !station && !best) return null;
  const title = top ? W.summit : station ? `Tới trạm nghỉ ${station}!` : 'Vượt kỷ lục của em!';
  const sub = top ? 'Cờ đỉnh là của em, trả lời đúng hết cả bài!' : station ? `Nghỉ chân ngắm cảnh một chút rồi leo tiếp.${best ? ' Em cũng vừa vượt kỷ lục!' : ''}` : 'Em đang leo cao hơn lần trước.';
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-amber-950 p-3 ring-2 ring-amber-400" data-climb-reward={top ? 'top' : station ? 'station' : 'best'}>
      <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
        <circle cx="24" cy="24" r="22" fill="#78350f" />
        {top ? (
          <>
            <path d="M8 40 L24 14 L40 40 Z" fill="#a8a29e" />
            <path d="M19 22 L24 14 L29 22 L26 21 L24 24 L22 21 Z" fill="#f8fafc" />
            <line x1="24" y1="14" x2="24" y2="4" stroke="#fde68a" strokeWidth="2" />
            <path d="M24 4 L34 7 L24 10 Z" fill="#ef4444" />
          </>
        ) : station ? (
          <>
            <rect x="14" y="24" width="20" height="14" fill="#fde68a" />
            <path d="M10 25 L24 12 L38 25 Z" fill="#ea580c" />
            <rect x="21" y="30" width="6" height="8" fill="#57534e" />
          </>
        ) : (
          <>
            <line x1="18" y1="38" x2="18" y2="10" stroke="#ede9fe" strokeWidth="2.4" />
            <path d="M18 10 L36 15 L18 20 Z" fill="#a78bfa" />
          </>
        )}
      </svg>
      <div className="min-w-0">
        <div className="text-lg font-black text-amber-200">{title}</div>
        <p className="text-sm font-semibold text-amber-100/90">{sub}</p>
      </div>
    </div>
  );
}

/** The reveal's picture for a miss: the climber sitting on a rock to rest, not falling (48×48). */
const RESTING = (
  <>
    <circle cx="24" cy="24" r="22" fill="#881337" />
    <path d="M10 38 Q24 30 38 38 Z" fill="#a8a29e" />
    <circle cx="22" cy="17" r="4.5" fill="#fecdd3" />
    <path d="M18 23 L26 23 L27 32 L17 32 Z" fill="#fda4af" />
    <path d="M26 31 L32 33 L32 36" stroke="#fecdd3" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <text x="31" y="15" fontSize="8" fontWeight="900" fill="#fecdd3">z</text>
    <text x="35" y="10" fontSize="6" fontWeight="900" fill="#fecdd3">z</text>
  </>
);
