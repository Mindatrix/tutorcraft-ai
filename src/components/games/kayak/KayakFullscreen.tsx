'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { TEAM_NAMES, type AnswerReveal, type BattleState, type PublicQuestion } from '../../../engine';
import type { AnswerPayload } from '../../AnswerPanel';
import type { HeroLook } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, TopBar, WaitNote, questionNumber } from '../kit/GameFrame';
import { CountMeter, type CountBar } from '../kit/Meters';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import { flatLookFor } from '../kit/hero/flatLook';
import { BOT_LOOK, teamLook, type HullTone } from './Kayak';
import RiverScene, { type RiverBoat } from './RiverScene';
import PaddleWindow from './PaddleWindow';
import { KAYAK_WORDS as W } from './kayakWords';
import { forwardOnly, legText, raceLine, sameLegs, TEAM_IDS, type TeamId, type TeamLegs } from './raceView';

// Đua thuyền Kayak, full screen (owner, 04/12/2026), built on the game kit (../kit), in three steps:
//  1. the river: the student's boat and the bot's (solo) or the two team boats (class match), the leg
//     posts and the finish; "Chạm để chèo";
//  2. the question on its own screen (clock, the legs of both sides, four large answers; on a phone
//     the window under the answers shows the student paddling);
//  3. right / wrong with the right answer marked, "Chạm để tiếp tục". No reward card (owner).
// Solo / demo (`tapFlow`): the server serves each question only when the student taps (useCastFlow),
// so the reveal and the river are not answer time; the bot only moves while a question is open.
// Class match: the server's clock does not wait, nothing waits for a tap; the team boats sit at the
// team's mean right answers per member (raceView, the same measure as the final result) and never
// move back. The river shows what changed when it comes back on screen: a right answer glides the
// boat on a leg with a wake, a wrong one makes it wobble.

export interface KayakFullscreenProps {
  hero: HeroLook;
  state: BattleState;
  /** The state before the answer being revealed (did it add a leg?). */
  before: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Solo: the bot's name and legs now (a fraction while it paddles). null in a class match. */
  bot: { name: string; legs: number } | null;
  /** Class match: each team's mean legs per member, from the class room (null until it arrives). */
  teams: TeamLegs | null;
  /** The student's team in a class match. */
  myTeam: TeamId | null;
  /** Solo race by battle code, in a team of the class (the team's result is on the result screen). */
  soloTeam?: TeamId | null;
  /** Solo tap flow. false: class match / older session (the steps move on by themselves). */
  tapFlow: boolean;
  /** In a class match: the guide does not open by itself over the first question. */
  classMatch?: boolean;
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
}

const TEAM_TONE: Record<TeamId, HullTone> = { A: 'sky', B: 'orange' };
const TEAM_FILL: Record<TeamId, string> = { A: 'bg-sky-400', B: 'bg-orange-400' };
const TEAM_TEXT: Record<TeamId, string> = { A: 'text-sky-300', B: 'text-orange-300' };
const NO_TEAMS: TeamLegs = { A: { legs: 0, members: 0 }, B: { legs: 0, members: 0 } };

/** A box's height in px, kept after it leaves the screen (the river keeps its layout). */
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

/** What the river shows; it changes only while the river is on screen, so the change is seen. */
interface Shown {
  me: number;
  misses: number;
  bot: number;
  teams: TeamLegs;
}

export default function KayakFullscreen(p: KayakFullscreenProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('kayak_rush', !p.classMatch);
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const classMatch = p.bot === null;

  // Team boats never move back (raceView.forwardOnly).
  const [held, setHeld] = useState<TeamLegs | null>(null);
  const nextHeld = p.teams ? forwardOnly(held, p.teams) : held;
  if (!sameLegs(nextHeld, held)) setHeld(nextHeld);
  const teams = nextHeld ?? NO_TEAMS;

  const me = p.state.correct;
  const misses = Math.max(0, p.state.answers.length - p.state.correct);
  const botLegs = p.bot?.legs ?? 0;
  const now: Shown = { me, misses, bot: botLegs, teams };
  const [shown, setShown] = useState<Shown>(now);
  if (step === 'scene' && (shown.me !== me || shown.misses !== misses || shown.bot !== botLegs || !sameLegs(shown.teams, teams))) setShown(now);

  // The reveal: did the answer add a leg?
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : p.feedback.state.correct > p.before.correct ? 'hit' : 'miss';
  const myTeamName = p.myTeam ? TEAM_NAMES[p.myTeam] : null;
  const revealText = p.feedback
    ? raceLine(kind, p.feedback.state.correct, p.bot ? { name: p.bot.name, legs: botLegs } : p.myTeam && myTeamName ? { name: myTeamName, legs: teams[p.myTeam].legs, perMember: true } : null)
    : null;

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal') p.onContinue();
  };
  const paddle = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: paddle, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: p.onAnswer });
  useBodyScrollLock();

  // The bars over the river and the buttons under it: the race stays in the band between them.
  const [barRef, barH] = useHeight();
  const [metersRef, metersH] = useHeight();
  const [footRef, footH] = useHeight();

  // ------------------------------------------------------------------------------- the boats
  const look = flatLookFor(p.hero);
  const myTone: HullTone = p.myTeam ? TEAM_TONE[p.myTeam] : 'sky';
  const keyOf = (legs: number) => Math.round(legs * 100);
  const boats: RiverBoat[] = [
    {
      id: 'me',
      legs: shown.me,
      tone: myTone,
      look,
      name: W.me,
      me: true,
      stroke: p.casting ? 'loop' : shown.me > 0 ? 'burst' : 'rest',
      strokeKey: shown.me,
      wakeKey: shown.me,
      wobbleKey: shown.misses,
    },
    ...(classMatch
      ? TEAM_IDS.map((t): RiverBoat => ({ id: t, legs: shown.teams[t].legs, tone: TEAM_TONE[t], look: teamLook(TEAM_TONE[t]), name: TEAM_NAMES[t], stroke: keyOf(shown.teams[t].legs) > 0 ? 'burst' : 'rest', strokeKey: keyOf(shown.teams[t].legs), wakeKey: keyOf(shown.teams[t].legs) }))
      : [{ id: 'bot', legs: shown.bot, tone: 'orange' as const, look: BOT_LOOK, name: p.bot!.name, tag: String(Math.floor(shown.bot + 1e-9)), stroke: keyOf(shown.bot) > 0 ? ('burst' as const) : ('rest' as const), strokeKey: keyOf(shown.bot), wakeKey: Math.floor(shown.bot) }]),
  ];

  // ------------------------------------------------------------------------- bars and the chip
  const botWhole = Math.floor(botLegs + 1e-9);
  const meters: CountBar[] = classMatch
    ? TEAM_IDS.map((t) => ({
        label: `${TEAM_NAMES[t]}${p.myTeam === t ? ' (đội bạn)' : ''}`,
        value: teams[t].legs,
        max: p.total,
        fill: TEAM_FILL[t],
        text: `${legText(teams[t].legs)}/${p.total}`,
        spoken: `${TEAM_NAMES[t]} trung bình ${legText(teams[t].legs)} chặng mỗi người, trên ${p.total} chặng`,
      }))
    : [
        { label: W.me, value: me, max: p.total, fill: 'bg-sky-400', spoken: `Bạn ở chặng ${me} trên ${p.total}` },
        { label: p.bot!.name, value: botWhole, max: p.total, fill: 'bg-orange-400', spoken: `${p.bot!.name} ở chặng ${botWhole} trên ${p.total}` },
      ];
  const meterRow = (className?: string) => meters.map((b) => <CountMeter key={b.label} bar={b} className={className} marker="race-meter" />);
  const chip: [string, string, string][] = classMatch
    ? [[W.me, String(me), 'text-amber-200'], ...TEAM_IDS.map((t): [string, string, string] => [TEAM_NAMES[t].replace('Đội ', ''), legText(teams[t].legs), TEAM_TEXT[t]])]
    : [
        [W.me, String(me), 'text-sky-300'],
        ['Bot', String(botWhole), 'text-orange-300'],
      ];
  const chipSpoken = classMatch
    ? `Bạn ở chặng ${me}; ${TEAM_IDS.map((t) => `${TEAM_NAMES[t]} trung bình ${legText(teams[t].legs)} chặng mỗi người`).join('; ')}; đường đua ${p.total} chặng`
    : `Bạn ở chặng ${me}, ${p.bot!.name} ở chặng ${botWhole}, đường đua ${p.total} chặng`;

  return (
    <GameFrame
      bg="bg-sky-900"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="kk" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="kk" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <RiverScene boats={boats} total={p.total} hero={p.hero} safeTop={barH + (metersH ? metersH + 8 : 0)} safeBottom={footH} />
      {step !== 'scene' && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      <div ref={barRef} className="relative z-10">
        <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
          <div className="ml-auto flex h-10 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={chipSpoken} data-race-chip="">
            {chip.map(([name, value, tone]) => (
              <div key={name} aria-hidden className={`flex min-w-0 flex-col items-center justify-center px-0.5 leading-none sm:flex-row sm:gap-1 sm:px-1 ${tone}`}>
                <span className="text-[10px] font-bold sm:text-xs">{name}</span>
                <span className="mt-0.5 text-sm font-black tabular-nums sm:mt-0">{value}</span>
              </div>
            ))}
          </div>
        </TopBar>
      </div>

      {step === 'scene' && (
        <>
          <div ref={metersRef} className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
            {meterRow()}
            {p.soloTeam && (
              <p className={`col-span-2 text-xs font-semibold ${TEAM_TEXT[p.soloTeam]}`} data-solo-team={p.soloTeam}>
                Bạn thuộc {TEAM_NAMES[p.soloTeam]}: điểm đội là số chặng đúng trung bình mỗi người, xem ở cuối cuộc đua.
              </p>
            )}
          </div>
          {/* The whole river is the paddle button (tap anywhere) */}
          <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={paddle} disabled={!p.tapFlow} />
          <div ref={footRef} className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {p.subtitles}
            {p.castError && <AlertNote>{p.castError}</AlertNote>}
            {p.tapFlow ? (
              <TapButton ref={cta} onClick={paddle} disabled={p.casting || !!p.halted}>
                {p.casting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> {W.paddling}
                  </>
                ) : p.castError ? (
                  'Thử lại'
                ) : (
                  W.paddleCta
                )}
              </TapButton>
            ) : (
              <WaitNote>{W.waitNext}</WaitNote>
            )}
            {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{W.paddleHint}</p>}
          </div>
        </>
      )}

      {(step === 'question' || step === 'reveal') && p.question && (
        <QuestionStep
          boxRef={questionBox}
          banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={W} missIcon={TIPPED_KAYAK} /> : null}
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
            scene={step === 'question' ? <PaddleWindow hero={p.hero} tone={myTone} legs={me} className="flex-1 sm:hidden" /> : undefined}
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

/** The reveal's picture for a miss: the kayak tipping in a splash (48×48). */
const TIPPED_KAYAK = (
  <>
    <circle cx="24" cy="24" r="22" fill="#881337" />
    <path d="M8 33 Q24 39 40 33" stroke="#7dd3fc" strokeWidth="3" fill="none" strokeLinecap="round" />
    <g transform="rotate(-18 24 26)">
      <path d="M9 25 Q12 31 20 31 L30 31 Q37 30 40 24 Z" fill="#fecdd3" />
      <circle cx="24" cy="19" r="4" fill="#fecdd3" />
      <path d="M13 14 L35 26" stroke="#fda4af" strokeWidth="2.4" strokeLinecap="round" />
    </g>
    <circle cx="12" cy="15" r="2" fill="#7dd3fc" />
    <circle cx="37" cy="13" r="1.6" fill="#7dd3fc" />
  </>
);
