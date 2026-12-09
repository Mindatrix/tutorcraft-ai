'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { TEAM_NAMES, bigFishText, lakeForward, sameLake, type AnswerReveal, type BattleState, type LakeTeams, type PublicQuestion, type TeamId } from '../../../engine';
import type { GameTerms } from '../../../config/gameTerms';
import type { GameGuide } from '../../../config/gameGuides';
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
// Câu cá cả lớp (owner, 07/12/2026, class round 2; `lake`): two teams at one lake. Cá khủng is the
// team's goal (engine classFishing.ts): its bar is the student's team's way to the next Cá khủng, the
// two baskets show each team's fish; the line stays the student's own. The student's own fish
// (top right) and the reveal stay, just for fun. A team never goes back on screen (lakeForward).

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
  /** Câu cá cả lớp: both teams' baskets and Cá khủng, and the student's team. null: not in teams. */
  lake?: { teams: LakeTeams; myTeam: TeamId | null } | null;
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

  // Câu cá cả lớp: the teams as shown (never going back), and a cheer when the student's team lands
  // a Cá khủng (for a few seconds).
  const [held, setHeld] = useState<LakeTeams | null>(null);
  const lake = p.lake ? lakeForward(held, p.lake.teams) : null;
  if (!sameLake(lake, held)) setHeld(lake);
  const myTeam = p.lake?.myTeam ?? null;
  const focusTeam: TeamId = myTeam ?? 'A';
  const myCaught = lake ? lake[focusTeam].bigFish.caught : 0;
  const [seenCaught, setSeenCaught] = useState<number | null>(null);
  const [cheer, setCheer] = useState<number | null>(null);
  if (lake && seenCaught === null) setSeenCaught(myCaught);
  else if (lake && seenCaught !== null && myCaught > seenCaught) {
    setSeenCaught(myCaught);
    setCheer(myCaught);
  }
  useEffect(() => {
    if (cheer === null) return;
    const t = setTimeout(() => setCheer(null), 5000);
    return () => clearTimeout(t);
  }, [cheer]);

  // What the last answer landed (steps 3 and 4).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const size = p.feedback ? (p.catches[p.catches.length - 1] ?? null) : null;
  const fish = p.feedback && size && last && landedFish(last) ? fishFor(p.feedback.question.id, size) : null;
  const kind: RevealKind = !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : fish ? 'hit' : 'miss';
  const revealText = p.feedback ? revealLine(p.before, p.feedback.state, p.terms, lake ? { name: TEAM_NAMES[focusTeam], landed: !!fish } : null) : null;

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
  // Two teams: the bar is the student's team's way to its next Cá khủng, not a Cá khủng of one's own.
  const teamFish = lake?.[focusTeam].bigFish;
  const teamBar = (short: boolean): CountBar | null => lake && teamFish
    ? {
        // The question step has less room: "Cá khủng đội" (the baskets on the lake say which is "đội em").
        label: short ? `${p.terms.boss} đội` : myTeam ? `${p.terms.boss} đội em` : `${p.terms.boss} ${TEAM_NAMES[focusTeam]}`,
        value: Math.round(teamFish.progress * 100),
        max: 100,
        fill: 'bg-amber-400',
        text: `${Math.round(teamFish.progress * 100)}%`,
        spoken: `${TEAM_NAMES[focusTeam]} đã câu được ${teamFish.caught} ${p.terms.boss}; con tiếp theo được ${Math.round(teamFish.progress * 100)} phần trăm`,
      }
    : null;
  const bossMeter = (className?: string, short = false) => {
    const team = teamBar(short);
    return team ? <CountMeter bar={team} className={className} marker="team-fish" /> : <CountMeter bar={bossBar} className={className} marker="boss-meter" />;
  };
  const guide = lake && dialogs.guide ? classGuide(dialogs.guide) : dialogs.guide;

  return (
    <GameFrame
      bg="bg-sky-900"
      label={`Câu Cá Trại Hè, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && guide && <GuideDialog title="Cách chơi Câu Cá Trại Hè" guide={guide} idPrefix="fl" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title="Thoát trận câu cá?" body="Lượt chơi dừng ở đây. Bạn có thể vào lại để chơi tiếp khi phiên còn hiệu lực." idPrefix="fl" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      {/* Two teams: Cá khủng's shadow swims faster once the team is half way to landing it. */}
      <LakeScene hero={p.hero} line={line} bossPhase={teamFish ? (teamFish.progress >= 0.5 ? 2 : 1) : p.state.bossPhase} shield={p.state.shield} />
      {overlay && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

      {/* Top bar, on every step */}
      <TopBar number={questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)} total={p.total} onLeave={() => dialogs.setLeaving(true)} onGuide={() => dialogs.setGuideOpen(true)} muted={p.muted} onToggleMute={p.onToggleMute}>
        {/* The basket: fish landed so far, by the card's rank (small → Thường, medium → Hiếm, big → Quý) */}
        <div className="ml-auto flex h-11 items-stretch gap-1 rounded-xl bg-slate-950/70 px-1.5 ring-1 ring-white/15 sm:gap-1.5 sm:px-2" role="group" aria-label={`${lake ? 'Cá của em' : 'Giỏ cá'}: ${bag.small} cá Thường, ${bag.medium} cá Hiếm, ${bag.big} cá Quý`} title={lake ? 'Số cá em đã câu được theo hạng' : 'Số cá đã câu được theo hạng'}>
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
          {lake && <TeamBaskets lake={lake} myTeam={myTeam} boss={p.terms.boss} />}
          {cheer !== null && (
            <p role="status" data-team-cheer className="relative z-10 mx-3 mt-2 rounded-xl bg-amber-300 px-3 py-2 text-center text-sm font-black text-slate-950 sm:mx-5 sm:max-w-xl">
              🎉 {TEAM_NAMES[focusTeam]} câu được {p.terms.boss} thứ {cheer}!
            </p>
          )}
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
                {bossMeter('flex-1', true)}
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

const TEAM_LOOK: Record<TeamId, { border: string; text: string }> = {
  A: { border: 'border-sky-400', text: 'text-sky-200' },
  B: { border: 'border-orange-400', text: 'text-orange-200' },
};

/** The two teams' baskets on the lake step: fish in each basket and the Cá khủng each team landed. */
function TeamBaskets({ lake, myTeam, boss }: { lake: LakeTeams; myTeam: TeamId | null; boss: string }) {
  return (
    <ul aria-label="Giỏ cá hai đội" className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-2 sm:mx-5 sm:max-w-xl">
      {(['A', 'B'] as const).map((t) => {
        const team = lake[t];
        return (
          <li key={t} data-team-basket={t} data-fish={team.fish} className={`min-w-0 rounded-xl border-t-4 bg-slate-950/85 px-2.5 py-1.5 ring-1 ring-white/15 ${TEAM_LOOK[t].border}`}>
            <p className={`truncate text-xs font-black ${TEAM_LOOK[t].text}`}>
              {team.name}
              {myTeam === t && <span className="font-bold text-white"> · đội em</span>}
            </p>
            <p className="flex items-baseline justify-between gap-1 text-xs text-slate-200">
              <span>
                <span aria-hidden>🧺 </span>
                <b className="text-sm tabular-nums text-white">{team.fish}</b> cá
              </span>
              <span className="truncate" title={`${boss} đã câu được`}>
                <span aria-hidden>🐟 </span>
                <span className="sr-only">{boss}: </span>
                <b className="tabular-nums text-amber-300">{team.bigFish.caught}</b>
              </span>
            </p>
            <span className="sr-only">{`${team.name}: ${team.fish} cá trong giỏ, ${boss} ${bigFishText(team.bigFish.caught)}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** "Cách chơi" in a class match of two teams: the team's basket and Cá khủng, the class's clock. */
function classGuide(g: GameGuide): GameGuide {
  return {
    ...g,
    goal: 'Cả lớp câu chung một hồ, chia hai đội. Mỗi câu em trả lời đúng thêm một con cá vào giỏ của đội. Cá khủng là của cả đội: khi trung bình mỗi bạn trong đội đúng thêm 5 câu, đội câu được một con Cá khủng, rồi con tiếp theo cắn câu. Đội có số câu đúng trung bình mỗi bạn cao hơn thắng.',
    controls: ['Câu hỏi đến theo đồng hồ của cả lớp: chờ trên bến, câu hỏi tự hiện.', ...g.controls.slice(1)],
    tips: [
      'Thanh "Cá khủng đội em" cho biết đội còn cách con Cá khủng tiếp theo bao xa. Hai giỏ cá ở dưới là của hai đội.',
      '"Độ bền dây" là của riêng em: dây đứt thì em có dây mới ngay, combo về 0, em vẫn chơi tiếp.',
      ...g.tips.filter((t) => !t.startsWith('Cá khủng') && !t.startsWith('"Độ bền dây"')),
    ],
  };
}
