'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { NO_CLIMB, climbStations, meanText, mountainHeight, type AnswerReveal, type BattleState, type ClimbBest, type ClimbBoard, type PublicQuestion } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS, KO_HOLD_MS, KO_SLOW_MS, streakLook } from '../../../engine/gameKit';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { useSize } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, WaitNote, questionNumber } from '../kit/GameFrame';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene, { type ParallaxLayer } from '../kit/fight/ParallaxScene';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat } from '../kit/fight/FlowOverlays';
import { useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { heroById, type HeroId } from '../kit/fight/heroes/heroData';
import HaGiangMountain from './haGiangMountain';
import type { ClimbPose } from './climbHero';
import { climbEnd, climbReveal } from './climbFlow';
import { CLIMB_PETALS, CLIMB_SKY } from './climbScene';
import { CLIMB_THEME } from './climbMusic';
import { ClimbLeaders, climbMarks } from './ClimbClassBoard';
import { CLIMB_END, CLIMB_WORDS as W, climbLine, climbNextMark, type ClimbEnd } from './climbWords';

// Leo núi on the game kit (owner, 15/12/2026). The same rules, the same server, the same answers:
// only the look and the flow change (like Kéo co, step 3B).
//  - Alone, a fresh climb: "Chuẩn bị, 3, 2, 1" at the foot of the mountain, then the climb.
//  - The climb: the highland morning (the kit's parallax layers, petals falling), the mountain with
//    its trail of steps, rest stations and the summit flag; the student's character (one of the
//    kit's four) on the step reached. On top the question number, the height and the best (or the
//    class), the height bar; the question card at the bottom (G11). The next question comes by
//    itself once the climber has moved (the server serves it and starts its clock then).
//  - The reveal: a right answer, the climber steps up (1 or 2 steps, the server's state.climb); a
//    wrong answer or a time-out, they rest where they are, never falling. A streak mark (3, 5, 8, 15),
//    a rest station or the summit is a strong moment: the shake, the flash, the cheer, the ring.
//  - The end (alone): the last step, then the big word ("LÊN ĐỈNH!" or "DỪNG CHÂN") like a K.O.,
//    then the result (BattleArena: ClimbResult).
// Every number shown comes from the server's state (state.climb; a class match: the room's board).
// Cả lớp: no intro and no end word here (the class's clock runs the match); the flags are the class's.

/** The next question comes by itself this long after the mountain shows (the step plays first). */
const AUTO_CAST_MS = 800;
/** Room the question card always leaves the mountain under the HUD (px). */
const STAGE_MIN = 130;
/** Before the first question is measured: the share of the screen the card will take. */
const CARD_GUESS = 0.46;

const INTRO_DONE = COUNTDOWN_BEATS.length;
/** The Hà Giang picture is the whole scene: no parallax layers of the kit behind it. */
const NO_LAYERS: ParallaxLayer[] = [];

export interface ClimbFightProps {
  heroId: HeroId;
  /** What the student sees now (the reveal: the state after the answer). */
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
  /** Tap flow (the server waits for the next-question call). false: an older session. */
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
  music: boolean;
  onToggleMusic: () => void;
  onLeave: () => void;
  /** Leo núi cả lớp. */
  classMatch?: boolean;
  /** The class's mountain (the room's scores; aggregate only). */
  board?: ClimbBoard | null;
  /** The student's rope team. */
  myGroup?: number | null;
}

interface Ending {
  kind: ClimbEnd;
  /** After the last step: the big word shows. */
  down: boolean;
}

export default function ClimbFight(p: ClimbFightProps) {
  const classMatch = !!p.classMatch;
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('mountain_climb', !classMatch);
  // A class match keeps no best on this device.
  const best = classMatch ? null : p.best;
  const board = classMatch ? (p.board ?? null) : null;
  const myGroup = classMatch ? (p.myGroup ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const hero = heroById(p.heroId);

  const height = p.height ?? mountainHeight(p.total);
  const stations = useMemo(() => climbStations(height), [height]);
  const climb = p.state.climb ?? NO_CLIMB;
  const steps = Math.min(height, climb.steps);

  // ---- the intro (alone, a fresh climb only): "Chuẩn bị, 3, 2, 1" at the foot
  const [intro, setIntro] = useState(() => (!classMatch && p.state.answers.length === 0 && !p.feedback ? 0 : INTRO_DONE));
  const introOn = intro < INTRO_DONE;
  const paused = dialogs.open;
  useEffect(() => {
    if (!introOn || paused) return;
    play('tick');
    const t = setTimeout(() => {
      if (intro + 1 === INTRO_DONE) play('go');
      setIntro(intro + 1);
    }, BEAT_MS);
    return () => clearTimeout(t);
  }, [intro, introOn, paused]);

  // ---- the reveal: what the answer did (from the server's state)
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.climb ?? climb;
  const reveal = p.feedback && last ? climbReveal({ before: p.before.climb ?? NO_CLIMB, after, chosenIdx: last.chosenIdx, height, stations, best: best?.steps ?? null }) : null;
  const kind = reveal?.kind ?? 'miss';
  const streakNow = p.feedback ? after.streak : climb.streak;
  const terms = { hit: (reveal?.gain ?? 0) >= 2 ? W.hit2 : W.hit, miss: W.miss, timeout: W.timeout };
  const revealText = reveal ? climbLine(kind, reveal.steps, height, after.streak) : null;
  const lastOne = !classMatch && !!p.feedback && (p.feedback.state.phase === 'result' || answered >= p.total);

  // ---- the end (alone): the last step, the big word, then the result
  const [ending, setEnding] = useState<Ending | null>(null);
  const endingKind = ending?.kind ?? null;
  const onContinue = useRef(p.onContinue);
  useEffect(() => {
    onContinue.current = p.onContinue;
  });
  useEffect(() => {
    if (!endingKind) return;
    const a = setTimeout(() => {
      setEnding((e) => (e ? { ...e, down: true } : e));
      play(endingKind === 'summit' ? 'victory' : 'skill');
    }, KO_SLOW_MS);
    const b = setTimeout(() => onContinue.current(), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [endingKind]);

  // ---- a strong moment: the sound, the shake and the flash (once per answer)
  const strongN = reveal?.strong ? answered : null;
  const stepN = reveal && reveal.kind === 'hit' ? answered : null;
  useEffect(() => {
    if (stepN === null) return;
    play(strongN !== null ? 'heavy' : 'hit');
  }, [stepN, strongN]);

  // ---- the next question comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused;
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, climb.answered]);

  // ---- G05: the answer tapped shows at once (a tick), before the server's verdict
  const [picked, setPicked] = useState<{ q: number; i: number } | null>(null);
  const pickedNow = picked && p.question && picked.q === p.question.index && !p.feedback ? picked.i : null;
  const answer = (a: AnswerPayload) => {
    if (p.question && !p.pending && !p.feedback && typeof a.chosenIdx === 'number') setPicked({ q: p.question.index, i: a.chosenIdx });
    p.onAnswer(a);
  };

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready() || ending) return;
    if (step !== 'reveal') return;
    if (lastOne) setEnding({ kind: climbEnd(Math.min(height, after.steps), height), down: false });
    else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(CLIMB_THEME, !p.halted);

  // ---- where the mountain goes: between the HUD and the question card
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [hudRef, hudH] = useHeight<HTMLDivElement>();
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  // The card's height while a question is open is kept for the mountain, so the trail does not jump
  // when the card goes away between questions. On the reveal the card grows (the verdict, the
  // explanation): the mountain moves up above it, so the climber's step or rest is always seen.
  const [cardH, setCardH] = useState(0);
  if (step === 'question' && panelH > 0 && panelH !== cardH) setCardH(panelH);
  const safeTop = (hudH || 124) + 4;
  const card = step === 'reveal' && panelH > 0 ? Math.max(cardH, panelH) : cardH || Math.round(size.h * CARD_GUESS);
  // The mountain keeps the whole height; the camera keeps the climber above the card.
  const viewBottom = size.h - Math.min(Math.max(0, size.h - safeTop - STAGE_MIN), card);
  // The summit's y on the screen (the Hà Giang road's top, after the camera), for the summit's zoom.
  const [peakY, setPeakY] = useState(0);
  const zoom = ending?.down && ending.kind === 'summit' ? { scale: 1.1, x: 50, y: (peakY / Math.max(1, size.h)) * 100 } : null;

  // ---- the climber
  const shownSteps = reveal ? reveal.steps : steps;
  const from = reveal && reveal.kind === 'hit' ? Math.min(height, (p.before.climb ?? NO_CLIMB).steps) : undefined;
  const atTop = height > 0 && shownSteps >= height;
  const pose: ClimbPose = ending?.down
    ? ending.kind === 'summit'
      ? 'summit'
      : 'idle'
    : reveal
      ? reveal.kind === 'hit'
        ? atTop
          ? 'summit'
          : 'climb'
        : 'rest'
      : atTop
        ? 'summit'
        : 'idle';
  const restKey = reveal && reveal.kind !== 'hit' ? answered : 0;

  const screen = introOn ? 'countdown' : ending ? 'ko' : step;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = introOn ? { index: intro, label: COUNTDOWN_BEATS[intro] } : null;
  const strong = !!reveal?.strong && !ending;

  // ---- the HUD's numbers
  const bestSteps = best?.steps ?? null;
  const classMean = board?.mean ?? 0;
  const meName = classMatch ? W.me : (hero?.name ?? W.me);
  const chip2 = classMatch ? { label: W.classShort, value: board ? meanText(classMean) : '–', tone: 'text-sky-200' } : { label: W.bestShort, value: bestSteps !== null ? String(bestSteps) : '–', tone: 'text-violet-200' };
  const spoken = classMatch
    ? `Em ở bậc ${steps} trên ${height}${board ? `, cả lớp trung bình ${meanText(classMean)}` : ''}`
    : `Em ở bậc ${steps} trên ${height}${bestSteps !== null ? `, kỷ lục ${bestSteps}` : ''}`;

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
      <style>{FIGHT_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-climb-fight data-kit-screen={screen} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined} data-steps={shownSteps} data-height={height}>
        <ParallaxScene
          layers={NO_LAYERS}
          sky={CLIMB_SKY}
          fx={fx.level}
          shakeKey={strong && fx.level === 'full' ? answered : 0}
          zoom={zoom}
          leafColors={CLIMB_PETALS}
          stage={
            <HaGiangMountain
              hero={p.heroId}
              steps={shownSteps}
              from={from}
              height={height}
              stations={stations}
              best={bestSteps}
              marks={board ? climbMarks(board, myGroup) : undefined}
              pose={pose}
              poseKey={`${answered}-${ending?.down ? 1 : 0}`}
              restKey={restKey}
              streak={streakLook(streakNow)}
              fx={fx.level}
              viewBottom={viewBottom}
              clearTop={safeTop}
              still={fx.level !== 'full'}
              onPeak={setPeakY}
            />
          }
        >
          {strong && fx.level === 'full' && <div key={`flash-${answered}`} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
          <div className="absolute inset-0 flex flex-col">
            {/* The HUD: leave, the question number, the guide and the sound on top; the height, the best and the bar under them */}
            <div ref={hudRef} className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-2 focus-visible:ring-white" aria-label="Thoát trận">
                  <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Thoát</span>
                </button>
                <div className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-slate-950/70 px-2.5 text-sm font-black tabular-nums text-white ring-1 ring-white/20">
                  Câu {questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)}/{p.total}
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <button type="button" onClick={() => dialogs.setGuideOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/55 text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/80 focus-visible:ring-2 focus-visible:ring-white" aria-label="Cách chơi">
                    <CircleHelp className="h-4 w-4" aria-hidden />
                  </button>
                  <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} />
                </div>
              </div>
              <div className="mx-auto mt-1.5 max-w-3xl" role="group" aria-label={spoken} data-climb-chip="">
                <div className="flex items-center gap-1.5" aria-hidden>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm" data-climb-name>
                      {meName}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-1 rounded-lg bg-slate-950/80 px-2 py-0.5 text-amber-200 ring-1 ring-amber-300/60">
                    <span className="text-[11px] font-bold">{W.step}</span>
                    <span className="text-base font-black leading-none tabular-nums" style={{ fontFamily: 'var(--font-display)' }} data-climb-steps>
                      {steps}/{height}
                    </span>
                  </span>
                  <span className={`flex shrink-0 items-baseline gap-1 rounded-lg bg-slate-950/80 px-2 py-0.5 ring-1 ring-white/20 ${chip2.tone}`}>
                    <span className="text-[11px] font-bold">{chip2.label}</span>
                    <span className="text-base font-black leading-none tabular-nums">{chip2.value}</span>
                  </span>
                </div>
                <HeightBar steps={steps} height={height} stations={stations} mark={classMatch ? (board ? classMean : null) : bestSteps} markTone={classMatch ? 'class' : 'best'} />
              </div>
            </div>

            <div className="min-h-0 flex-1" />

            {step === 'scene' && !introOn && !ending && (
              <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
                {p.subtitles}
                {p.castError ? (
                  <>
                    <AlertNote>{p.castError}</AlertNote>
                    <TapButton ref={cta} onClick={p.onCast} disabled={p.casting || !!p.halted}>
                      Thử lại
                    </TapButton>
                  </>
                ) : classMatch && !p.casting && !p.question ? (
                  <>
                    <WaitNote>{W.waitNext}</WaitNote>
                    {board && (board.leaders.length > 0 || board.summit > 0) && (
                      <div className="rounded-xl bg-slate-950/80 p-2.5 ring-1 ring-white/15">
                        <ClimbLeaders board={board} myGroup={myGroup} />
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            )}

            {showPanel && p.question && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${safeTop + STAGE_MIN}px)` }} data-climb-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={
                    step === 'reveal' ? (
                      <div className="space-y-2">
                        <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={RESTING} />
                        {reveal && (reveal.top || reveal.station >= 0 || reveal.passedBest) && (
                          <RewardCard top={reveal.top} station={reveal.station >= 0 ? (W.stations[reveal.station] ?? `Trạm ${reveal.station + 1}`) : null} best={reveal.passedBest} />
                        )}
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
                    meters={
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-climb-next>
                        {step === 'reveal' ? `Chuỗi: ${streakNow}` : climbNextMark(streakNow)}
                      </p>
                    }
                    pending={p.pending}
                    blurred={p.blurred}
                    reveal={step === 'reveal' ? (p.feedback?.reveal ?? null) : null}
                    onAnswer={answer}
                    onPair={p.onPair}
                    strikeMode={strike.on}
                    onStrikeMode={strike.setMode}
                    struck={strike.struck}
                    onStrike={strike.toggle}
                    marked={p.reviewMarks.includes(p.question.index)}
                    onToggleMark={() => p.onToggleReview(p.question!.index)}
                    onCharge={p.onCharge}
                    onAdvance={p.onAdvance}
                    picked={pickedNow}
                  />
                </QuestionStep>
                {step === 'reveal' && (
                  <StepFooter
                    mark={{ marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) }}
                    ctaRef={cta}
                    onContinue={p.tapFlow ? advance : null}
                    label={lastOne ? W.resultCta : W.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && <StreakBadge streak={streakNow} markKey={streakNow} />}
          {reveal?.mark && step === 'reveal' && !ending && <MarkWord key={`mark-${answered}`} mark={reveal.mark} top={safeTop} />}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {ending?.down && <ClimbEndWord kind={ending.kind} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

/** The height in one bar: the steps climbed, the rest stations, and the best (or the class mean). */
function HeightBar({ steps, height, stations, mark, markTone }: { steps: number; height: number; stations: number[]; mark: number | null; markTone: 'best' | 'class' }) {
  const h = Math.max(1, height);
  const pct = (s: number) => Math.max(0, Math.min(100, (s / h) * 100));
  return (
    <div className="relative mt-1.5 h-3.5 rounded-full bg-slate-950/80 ring-2 ring-slate-950/80" aria-hidden data-climb-bar={`${steps}/${height}`}>
      <span className="absolute inset-y-0 left-0 rounded-full bg-amber-400 transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${pct(steps)}%` }} />
      {stations.map((s) => (
        <span key={s} className={`absolute top-1/2 h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-sm ${steps >= s ? 'bg-amber-950' : 'bg-slate-300'}`} style={{ left: `${pct(s)}%` }} />
      ))}
      {mark !== null && mark > 0 && (
        <span className={`absolute -top-1 h-5 w-1.5 -translate-x-1/2 rounded-sm ring-1 ring-white ${markTone === 'best' ? 'bg-violet-400' : 'bg-sky-400'}`} style={{ left: `${pct(mark)}%` }} data-climb-bar-mark={markTone} />
      )}
      <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 text-xs leading-none">🚩</span>
    </div>
  );
}

/** A streak mark's cheer over the mountain (G06: 3, 5, 8, 15). */
function MarkWord({ mark, top }: { mark: number; top: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 flex justify-center" style={{ top: top + 24 }} aria-hidden data-climb-mark={mark}>
      <span
        className="kfx-word text-4xl font-black italic leading-none tracking-tight [paint-order:stroke] [-webkit-text-stroke:7px_#1e1b4b] sm:text-6xl"
        style={{ fontFamily: 'var(--font-display)', color: mark >= 8 ? '#fde047' : '#a5f3fc', textShadow: '0 5px 0 #1e1b4b' }}
      >
        CHUỖI {mark}!
      </span>
    </div>
  );
}

/** The end's big word (like the fight's K.O.): "LÊN ĐỈNH!" or "DỪNG CHÂN". */
function ClimbEndWord({ kind }: { kind: ClimbEnd }) {
  const text = CLIMB_END[kind];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-2" data-screen="ko" role="status" aria-live="assertive">
      <span
        className={`kf-ko text-center font-black italic leading-none tracking-tight [paint-order:stroke] [-webkit-text-stroke:10px_#0c2a4a] ${kind === 'summit' ? 'text-7xl sm:text-[9rem]' : 'text-6xl sm:text-8xl'}`}
        style={{ fontFamily: 'var(--font-display)', color: kind === 'summit' ? '#fde047' : '#e0f2fe', textShadow: '0 8px 0 #0c2a4a' }}
        data-ko={text}
        data-climb-end={kind}
      >
        {text}
      </span>
    </div>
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
