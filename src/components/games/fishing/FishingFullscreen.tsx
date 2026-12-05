'use client';

import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { AnswerReveal, BattleState, PublicQuestion } from '../../../engine';
import type { GameTerms } from '../../../config/gameTerms';
import type { AnswerPayload } from '../../AnswerPanel';
import { landedFish, shownBasket, type FishSize } from '../fishingRules';
import { fishFor, revealLine } from '../fishCatalog';
import type { HeroLook } from '../stageKit';
import { AlertNote, BeatList, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, TopBar, WaitNote, questionNumber } from '../kit/GameFrame';
import { CountMeter, ShareMeter, type CountBar } from '../kit/Meters';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import LakeScene from './LakeScene';
import FishCard from './FishCard';
import ReelWindow from './ReelWindow';
import { SNAPPED_LINE } from './SnappedLine';

// Câu Cá Trại Hè, full screen (owner, 03/12/2026), built on the game kit (../kit, 04/12/2026).
// 100dvh inside the safe area, in four steps:
//  1. the lake: the student's character on the dock, "Chạm để quăng câu";
//  2. the question on its own screen (clock, line strength and Cá khủng on top, four large answers);
//  3. right / wrong with the right answer marked, "Chạm để tiếp tục";
//  4. a right answer: the card of the fish landed (name, rank, weight; display only).
// Solo / demo (`tapFlow`): the question is only served by the server when the student casts, so the
// time spent on steps 3, 4 and 1 is not answer time. Class match (or a session started before the
// cast flow): the server's clock does not wait, so nothing waits for a tap: step 3 shows during the
// usual feedback pause and the next question follows; no fish card (owner's condition).
// Keys (kit useGameKeys): Space / Enter for the tap steps, 1–4 or A–D for an answer (or, with "Gạch
// đáp án" on, to cross it out), Esc to leave. No skills or MP here (04/12/2026): the help buttons
// take their place.

export interface FishingFullscreenProps {
  terms: GameTerms;
  hero: HeroLook;
  state: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Cá khủng's strength now and at full: shown as left/full (e.g. 1900/2000). */
  bossHp: number;
  bossMax: number;
  hpShare: number;
  catches: (FishSize | null)[];
  /** Solo cast flow: tap steps and the fish card. false: class match / older session (auto steps). */
  tapFlow: boolean;
  /** In a class match: the guide does not open by itself over the first question. */
  classMatch?: boolean;
  /** Step 1 waits for the cast (solo) or for the class's next point. */
  casting: boolean;
  castError: string | null;
  onCast: () => void;
  /** Solo: leave step 3 / 4 for the next cast (or the result). */
  onContinue: () => void;
  timeLeft: number;
  freezeLeft: number;
  questionTime: number;
  pending: boolean;
  blurred: boolean;
  onAnswer: (p: AnswerPayload) => void;
  onPair: (left: number, right: number) => void;
  /** "Ôn lại sau": question indexes marked in this game (kept by the arena for the result screen). */
  reviewMarks: readonly number[];
  onToggleReview: (index: number) => void;
  onCharge?: (r: number) => void;
  onAdvance?: (r: number) => void;
  /** State before the answer being revealed: the line shows what it cost or dealt (display only). */
  before: BattleState;
  /** Story beats in this game's words (newest first), while they show. */
  beats: string[];
  subtitles?: ReactNode;
  netError: string | null;
  onRetry?: () => void;
  halted: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onLeave: () => void;
}

export default function FishingFullscreen(p: FishingFullscreenProps) {
  const steps = p.terms.steps!;
  const answered = p.feedback?.state.answers.length ?? 0;
  const [cardFor, setCardFor] = useState(-1);
  // How to play: opens by itself the first time on this device, like the other games.
  const dialogs = useGameDialogs('river_fishing', !p.classMatch);
  const step: KitStep = p.feedback ? (cardFor === answered ? 'card' : 'reveal') : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);

  // What the last answer landed (steps 3 and 4).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const size = p.feedback ? (p.catches[p.catches.length - 1] ?? null) : null;
  const fish = p.feedback && size && last && landedFish(last) ? fishFor(p.feedback.question.id, size) : null;
  const kind: RevealKind = !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : fish ? 'hit' : 'miss';
  const revealText = p.feedback ? revealLine(p.before, p.feedback.state, p.terms) : null;

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal' && fish) setCardFor(answered);
    else if (step === 'reveal' || step === 'card') p.onContinue();
  };
  const cast = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: cast, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: p.onAnswer });
  useBodyScrollLock();

  // The basket counts a fish once its card has been shown (solo), or once the next question is on
  // (class match, no card): during the reveal the fish just landed is not in it yet.
  const bossBar: CountBar = {
    label: p.terms.boss,
    value: p.bossHp,
    max: p.bossMax,
    fill: p.state.bossPhase === 2 ? 'bg-pink-400' : 'bg-amber-400',
    spoken: `còn ${Math.max(0, Math.round(p.bossHp))} trên ${Math.max(1, Math.round(p.bossMax))}`,
  };
  const bag = shownBasket(p.catches, !!p.feedback && step !== 'card');
  const line = step === 'scene' ? (p.casting ? 'casting' : 'in') : 'out';
  const overlay = step !== 'scene';
  const lineMeter = (className?: string) => <ShareMeter share={p.hpShare} label={cap(p.terms.heroHp)} className={className} />;
  const bossMeter = (className?: string) => <CountMeter bar={bossBar} className={className} marker="boss-meter" />;

  return (
    <GameFrame
      bg="bg-sky-900"
      label={`Câu Cá Trại Hè, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title="Cách chơi Câu Cá Trại Hè" guide={dialogs.guide} idPrefix="fl" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title="Thoát trận câu cá?" body="Lượt chơi dừng ở đây. Bạn có thể vào lại để chơi tiếp khi phiên còn hiệu lực." idPrefix="fl" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <LakeScene hero={p.hero} line={line} bossPhase={p.state.bossPhase} shield={p.state.shield} />
      {overlay && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      {/* Top bar, on every step */}
      <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
        {/* The basket: fish landed so far, by the card's rank (small → Thường, medium → Hiếm, big → Quý) */}
        <div className="ml-auto flex h-10 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={`Giỏ cá: ${bag.small} cá Thường, ${bag.medium} cá Hiếm, ${bag.big} cá Quý`} title="Số cá đã câu được theo hạng">
          {(
            [
              ['Thường', bag.small, 'text-slate-200'],
              ['Hiếm', bag.medium, 'text-sky-300'],
              ['Quý', bag.big, 'text-amber-300'],
            ] as const
          ).map(([rank, n, tone]) => (
            <div key={rank} aria-hidden className={`flex min-w-0 flex-col items-center justify-center px-0.5 leading-none sm:flex-row sm:gap-1 sm:px-1 ${tone}`}>
              <span className="text-[10px] font-bold sm:text-xs">{rank}</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{n}</span>
            </div>
          ))}
        </div>
      </TopBar>

      {step === 'scene' && (
        <>
          <div className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
            {lineMeter()}
            {bossMeter()}
          </div>
          {p.beats.length > 0 && <BeatList beats={p.beats} overScene />}
          {/* The whole lake is the cast button (tap anywhere) */}
          <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={cast} disabled={!p.tapFlow} />
          <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {p.subtitles}
            {p.castError && <AlertNote>{p.castError}</AlertNote>}
            {p.tapFlow ? (
              <TapButton ref={cta} onClick={cast} disabled={p.casting || !!p.halted}>
                {p.casting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> {steps.casting}
                  </>
                ) : p.castError ? (
                  'Thử lại'
                ) : (
                  steps.castCta
                )}
              </TapButton>
            ) : (
              <WaitNote>{steps.waitNext}</WaitNote>
            )}
            {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{steps.castHint}</p>}
          </div>
        </>
      )}

      {(step === 'question' || step === 'reveal') && p.question && (
        <QuestionStep
          boxRef={questionBox}
          banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={steps} missIcon={SNAPPED_LINE} /> : null}
          beats={step === 'reveal' ? p.beats : []}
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
              <>
                {lineMeter('flex-1')}
                {bossMeter('flex-1')}
              </>
            }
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
            scene={step === 'question' ? <ReelWindow hero={p.hero} shield={p.state.shield} className="flex-1 sm:hidden" /> : undefined}
          />
        </QuestionStep>
      )}

      {step === 'card' && fish && (
        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-3">
          <FishCard fish={fish} terms={steps} />
        </div>
      )}

      {(step === 'reveal' || step === 'card') && (
        <StepFooter
          /* "Ôn lại sau" on the reveal too, the same mark as on the question */
          mark={step === 'reveal' && p.question ? { marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) } : null}
          ctaRef={cta}
          onContinue={p.tapFlow ? advance : null}
          label={step === 'card' ? steps.cardCta : steps.continueCta}
        />
      )}

      {p.halted && <HaltedAlert message={p.halted} />}
    </GameFrame>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
