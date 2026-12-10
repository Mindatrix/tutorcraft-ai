'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { NO_RAID, type AnswerReveal, type BattleState, type PublicQuestion, type RaidBoard } from '../../../engine';
import type { AnswerPayload } from '../../AnswerPanel';
import type { HeroLook } from '../stageKit';
import { flatLookFor } from '../kit/hero/flatLook';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, TopBar, WaitNote, questionNumber } from '../kit/GameFrame';
import { CountMeter, type CountBar } from '../kit/Meters';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import RaidStage from './RaidStage';
import RaidWindow from './RaidWindow';
import { classHeroes, raidPose } from './RaidClassBoard';
import { PHASE_TEXT, RAID_WORDS as W, nextHitText, raidRevealLine } from './raidWords';

// Đại chiến Boss, full screen (owner, 09/12/2026), built on the game kit (../kit) like Kéo co, in steps:
//  1. the arena: Bông Sấm over the hilltop, "Chạm để đánh";
//  2. the question on its own screen (clock, Bông Sấm's HP and the student's damage, four large
//     answers; on a phone the window under the answers shows Bông Sấm);
//  3. right / wrong with the right answer marked and what the hit did; a card when Bông Sấm is down
//     (the game ends there); "Chạm để tiếp tục".
// Alone, the Boss's HP and every hit come from the server (state.raid, engine raid.ts), never from
// this screen. A wrong answer or a time-out deals nothing and costs nothing.
// Cả lớp (`classMatch`): the questions come on the class's clock (no tap); the Boss is the room's
// (board: aggregate only). The student's own damage is on their screen only.

export interface RaidFullscreenProps {
  hero: HeroLook;
  state: BattleState;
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
  /** Đại chiến Boss cả lớp. */
  classMatch?: boolean;
  /** The class's Boss (the room's scores; aggregate only). */
  board?: RaidBoard | null;
}

/** A box's height in px (the arena keeps Bông Sấm between the bars and the buttons). */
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

/** What the arena shows; it changes only while the arena is on screen, so the hit is seen. */
interface Shown {
  key: string;
  hit: number;
  lastHit: number;
}

export default function RaidFullscreen(p: RaidFullscreenProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const classMatch = !!p.classMatch;
  const dialogs = useGameDialogs('boss_raid', !classMatch);
  const board = classMatch ? (p.board ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);

  const raid = p.state.raid ?? NO_RAID;
  const maxHp = classMatch ? (board?.maxHp ?? 0) : raid.maxHp;
  const hp = classMatch ? (board?.hp ?? 0) : raid.hp;
  const phase = classMatch ? (board?.phase ?? 1) : raid.phase;
  const down = classMatch ? !!board?.down : raid.down;
  const pose = raidPose(phase, down);
  const look = flatLookFor(p.hero);
  const heroes = classMatch ? classHeroes(look) : [look];

  // The arena: the hit plays when it comes back on screen (alone), or as the class's Boss loses HP.
  const key = classMatch ? String(board?.dealt ?? 0) : String(raid.answered);
  const [shown, setShown] = useState<Shown>({ key, hit: 0, lastHit: 0 });
  if ((classMatch || step === 'scene') && shown.key !== key) {
    const lastHit = classMatch ? Math.max(0, (board?.dealt ?? 0) - Number(shown.key)) : raid.lastHit;
    setShown({ key, hit: lastHit > 0 ? shown.hit + 1 : shown.hit, lastHit });
  }

  // The reveal: what the answer did (from the server's state).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.raid ?? raid;
  // Right but faster than a person can read: still right, but no hit (10/12/2026).
  const tooFast = !!p.feedback && after.lastTooFast;
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : after.lastHit > 0 || tooFast ? 'hit' : 'miss';
  const terms = { hit: tooFast ? W.tooFast : W.hit, miss: W.miss, timeout: W.timeout };
  const revealText = !p.feedback
    ? null
    : classMatch
      ? `${tooFast ? W.tooFastLine : kind === 'hit' ? `Em vừa đánh ${after.lastHit} vào Bông Sấm của cả lớp.` : 'Không sao, em không bị trừ gì.'} ${board ? `Bông Sấm còn ${board.hp}/${board.maxHp} máu.` : ''} ${nextHitText(after.streak)}.`
      : `${raidRevealLine(kind, after)}${after.down ? '' : ` ${nextHitText(after.streak)}.`}`;
  const beaten = !classMatch && !!p.feedback && after.down;

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal') p.onContinue();
  };
  const hit = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: hit, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: p.onAnswer });
  useBodyScrollLock();

  const [barRef, barH] = useHeight();
  const [metersRef, metersH] = useHeight();
  const [footRef, footH] = useHeight();

  // ------------------------------------------------------------------------- bars and the chip
  const meters: CountBar[] = [
    { label: W.hp, value: hp, max: Math.max(1, maxHp), fill: phase === 1 ? 'bg-violet-400' : phase === 2 ? 'bg-pink-400' : 'bg-amber-400', text: maxHp > 0 ? undefined : '–', spoken: maxHp > 0 ? `${W.boss} còn ${hp} trên ${maxHp} máu` : 'Chưa có máu của Bông Sấm' },
    classMatch
      ? { label: W.classDamage, value: board?.dealt ?? 0, max: Math.max(1, maxHp), fill: 'bg-sky-400', text: String(board?.dealt ?? 0), spoken: `Cả lớp đã đánh ${board?.dealt ?? 0}` }
      : { label: W.myDamage, value: raid.dealt, max: Math.max(1, maxHp), fill: 'bg-sky-400', text: String(raid.dealt), spoken: `Em đã đánh ${raid.dealt}` },
  ];
  const meterRow = (className?: string) => meters.map((b) => <CountMeter key={b.label} bar={b} className={className} marker="raid-meter" />);
  const chipSpoken = `Sát thương của em ${raid.dealt}. Chuỗi đúng ${raid.streak}.`;

  return (
    <GameFrame
      bg="bg-indigo-950"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="rd" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="rd" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <RaidStage heroes={heroes} pose={pose} hp={hp} maxHp={maxHp} hitKey={shown.hit} lastHit={shown.lastHit} safeTop={barH + (metersH ? metersH + 8 : 0)} safeBottom={footH} />
      {step !== 'scene' && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      <div ref={barRef} className="relative z-10">
        <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
          <div className="ml-auto flex h-11 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={chipSpoken} data-raid-chip="">
            <div aria-hidden className="flex min-w-0 flex-col items-center justify-center px-0.5 leading-none text-amber-200 sm:flex-row sm:gap-1 sm:px-1">
              <span className="text-[10px] font-bold sm:text-xs">Em đánh</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{raid.dealt}</span>
            </div>
            <div aria-hidden className="flex min-w-0 flex-col items-center justify-center px-0.5 leading-none text-sky-200 sm:flex-row sm:gap-1 sm:px-1">
              <span className="text-[10px] font-bold sm:text-xs">Chuỗi</span>
              <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{raid.streak}</span>
            </div>
          </div>
        </TopBar>
      </div>

      {step === 'scene' && (
        <>
          <div ref={metersRef} className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
            {meterRow()}
            <p className="col-span-2 text-center text-[11px] font-bold text-slate-200" data-raid-phase={phase}>
              {down ? 'Bông Sấm đã hết máu!' : `${PHASE_TEXT[phase]} · ${nextHitText(raid.streak)}`}
            </p>
          </div>
          {/* The whole arena is the hit button (tap anywhere) */}
          <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={hit} disabled={!p.tapFlow} />
          <div ref={footRef} className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {p.subtitles}
            {p.castError && <AlertNote>{p.castError}</AlertNote>}
            {p.tapFlow || !classMatch ? (
              <TapButton ref={cta} onClick={hit} disabled={!p.tapFlow || p.casting || !!p.halted}>
                {p.casting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> {W.hitting}
                  </>
                ) : p.castError ? (
                  'Thử lại'
                ) : (
                  W.hitCta
                )}
              </TapButton>
            ) : (
              <WaitNote>{W.waitNext}</WaitNote>
            )}
            {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{W.hitHint}</p>}
          </div>
        </>
      )}

      {(step === 'question' || step === 'reveal') && p.question && (
        <QuestionStep
          boxRef={questionBox}
          banner={
            step === 'reveal' ? (
              <div className="space-y-2">
                <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={CALM} />
                {beaten && <EndCard />}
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
            scene={step === 'question' ? <RaidWindow heroes={heroes} pose={pose} hp={hp} maxHp={maxHp} className="flex-1 sm:hidden" /> : undefined}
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

/** Bông Sấm is down alone: the game ends after this reveal. */
function EndCard() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-emerald-950 p-3 ring-2 ring-emerald-400" data-raid-end="win">
      <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
        <circle cx="24" cy="24" r="22" fill="#065f46" />
        <path d="M10 34 Q24 12 38 34" fill="none" stroke="#f472b6" strokeWidth="3" strokeLinecap="round" />
        <path d="M14 34 Q24 19 34 34" fill="none" stroke="#facc15" strokeWidth="3" strokeLinecap="round" />
        <path d="M18 34 Q24 26 30 34" fill="none" stroke="#4ade80" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <div className="min-w-0">
        <div className="text-lg font-black text-emerald-200">Em đã hạ Bông Sấm!</div>
        <p className="text-sm font-semibold text-slate-200">Bông Sấm trả lại bài học rồi. Chạm để xem kết quả.</p>
      </div>
    </div>
  );
}

/** The reveal's picture for a miss: a calm little cloud, nothing lost (48×48). */
const CALM = (
  <>
    <circle cx="24" cy="24" r="22" fill="#3730a3" />
    <ellipse cx="24" cy="27" rx="13" ry="7" fill="#c7d2fe" />
    <ellipse cx="18" cy="23" rx="6" ry="5" fill="#c7d2fe" />
    <ellipse cx="28" cy="21" rx="7" ry="6" fill="#c7d2fe" />
    <path d="M20 27 Q24 30 28 27" fill="none" stroke="#312e81" strokeWidth="1.6" strokeLinecap="round" />
  </>
);
