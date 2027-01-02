'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { TEAM_NAMES, bigFishText, lakeForward, sameLake, type AnswerReveal, type BattleState, type LakeTeams, type PublicQuestion, type TeamId } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS, KO_HOLD_MS, KO_SLOW_MS, streakLook, streakMarkReached } from '../../../engine/gameKit';
import type { GameTerms } from '../../../config/gameTerms';
import type { GameGuide } from '../../../config/gameGuides';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { landedFish, shownBasket, type FishSize } from '../fishingRules';
import { fishFor, revealLine } from '../fishCatalog';
import { useSize } from '../stageKit';
import { AlertNote, BeatList, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, WaitNote, questionNumber } from '../kit/GameFrame';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons, HpBar, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat, MatchingStatus } from '../kit/fight/FlowOverlays';
import { useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import type { HeroId } from '../kit/fight/heroes/heroData';
import FishCard from './FishCard';
import { SNAPPED_LINE } from './SnappedLine';
import FishingField, { FISHING_FIELD_CSS, type AnglerPose, type BigFishPose } from './anglerFigures';
import { FishingVietnamSky, POND_GROUND, POND_SCENE_CSS, POND_SKY, TRANGAN_FLOOR, TRANGAN_LEAVES, fishingLayers } from './pondScene';
import { FISH_THEME } from './fishMusic';
import { fishEnd, fishX, landedNow, lastAnswer, pondSpots, reeledIn, type FishEnd } from './fishLayout';
import { FISH_END, FISH_WORDS as W, fishNextMark, reelWord } from './fishWords';

// Câu cá on the game kit (owner, 13/12/2026, step 3D). The same rules, the same server, the same
// answers (engine battleState: the line's strength, Cá khủng's strength, the fish by answer time);
// only the look and the flow change.
//  - Alone, a fresh match: "Đang tìm đối thủ" (Cá khủng, a dark shadow under the water) → found →
//    "Chuẩn bị, 3, 2, 1" → fishing. Cá khủng is the opponent, like Bông Sấm in Đại chiến Boss.
//  - Fishing: the summer camp's lotus pond at sunset (5 parallax layers), the student's character on
//    the dock with a bamboo rod, Cá khủng in the water; the more of its strength is gone the closer it
//    is. On top: the line's strength and Cá khủng's strength, the basket. The question card at the
//    bottom; the next question comes by itself (the server serves it and starts its clock then).
//  - The reveal: a right answer, the rod bends and Cá khủng is pulled in a splash, a fish leaps into
//    the basket (a streak mark 3, 5, 8, 15: a strong pull, a flash, a cheer); a wrong answer or a
//    time-out, Cá khủng yanks the line. Its strength reaching 0 before the end: it is lifted out of the
//    water and hung in the net at the dock's end (the match goes on for the rest of the fish), like the
//    old game. Then, as before, the card of the fish landed.
//  - The end (K.O.): after the last answer, or at once when the line snaps (the engine ends the match),
//    a slow motion, then the big word ("CÂU ĐƯỢC!", "ĐỨT DÂY!", "CÁ THOÁT"), then the result
//    (BattleArena: FishingResult).
// Cả lớp (two teams, engine classFishing.ts): no intro and no end word (the class's clock runs it);
// Cá khủng is the team's goal (its bar: the way to the team's next one), both baskets on the lake, a
// cheer when the team lands one; the line stays the student's own. A team never goes back on screen.

const FOUND_AT = 1500;
const FOUND_MS = 1000;
/** The next question comes by itself this long after the scene shows (the pull plays first). */
const AUTO_CAST_MS = 700;
/** A pull's pose is held this long, then the angler waits again. */
const PULL_MS = 900;
/** The team's Cá khủng landed: shown this long. */
const TEAM_LAND_MS = 1800;
/** Room kept for the HUD on top (px): the buttons and the two bars. */
const HUD_ROOM = 112;
/** The question card never takes more than this (the stage keeps the rest: the HUD and the dock). */
const STAGE_MIN = HUD_ROOM + 96;

/** Intro steps: 0 looking, 1 found, 2..5 the countdown's beats, 6 fishing. */
const INTRO_DONE = 2 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? FOUND_AT : s === 1 ? FOUND_MS : BEAT_MS);

export interface FishingFightProps {
  terms: GameTerms;
  heroId: HeroId;
  state: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** The line's strength now and at full. */
  hp: number;
  hpMax: number;
  /** Cá khủng's strength now and at full. */
  bossHp: number;
  bossMax: number;
  catches: (FishSize | null)[];
  /** Solo cast flow: the end word and the fish card. false: class match / older session (auto steps). */
  tapFlow: boolean;
  classMatch?: boolean;
  /** Câu cá cả lớp: both teams' baskets and Cá khủng, and the student's team. null: not in teams. */
  lake?: { teams: LakeTeams; myTeam: TeamId | null } | null;
  casting: boolean;
  castError: string | null;
  onCast: () => void;
  /** Solo: leave the reveal / the card for the next question (or the result). */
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
  /** State before the answer being revealed (what it cost or dealt, the streak mark). */
  before: BattleState;
  /** Story beats in this game's words (newest first), while they show. */
  beats: string[];
  subtitles?: ReactNode;
  netError: string | null;
  onRetry?: () => void;
  halted: string | null;
  muted: boolean;
  onToggleMute: () => void;
  music: boolean;
  onToggleMusic: () => void;
  onLeave: () => void;
}

interface Ending {
  kind: FishEnd;
  /** After the slow motion: the big word shows. */
  down: boolean;
}

/** True for `ms` after `n` changes (a pose shown for a moment). */
function useShown(n: number | null, ms = PULL_MS) {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (n === null) return;
    const t = setTimeout(() => setOver(n), ms);
    return () => clearTimeout(t);
  }, [n, ms]);
  return n !== null && over !== n;
}

export default function FishingFight(p: FishingFightProps) {
  const steps = p.terms.steps!;
  const classMatch = !!p.classMatch;
  const answered = p.feedback?.state.answers.length ?? 0;
  const [cardFor, setCardFor] = useState(-1);
  const dialogs = useGameDialogs('river_fishing', !classMatch);
  const step: KitStep = p.feedback ? (cardFor === answered ? 'card' : 'reveal') : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const cur = p.feedback?.state ?? p.state;

  // ---- Câu cá cả lớp: the teams as shown (never going back), a cheer when the team lands Cá khủng
  const [held, setHeld] = useState<LakeTeams | null>(null);
  const lake = p.lake ? lakeForward(held, p.lake.teams) : null;
  if (!sameLake(lake, held)) setHeld(lake);
  const myTeam = p.lake?.myTeam ?? null;
  const focusTeam: TeamId = myTeam ?? 'A';
  const teamFish = lake?.[focusTeam].bigFish ?? null;
  const myCaught = teamFish?.caught ?? 0;
  const [seenCaught, setSeenCaught] = useState<number | null>(null);
  const [cheer, setCheer] = useState<number | null>(null);
  if (lake && seenCaught === null) setSeenCaught(myCaught);
  else if (lake && seenCaught !== null && myCaught > seenCaught) {
    setSeenCaught(myCaught);
    setCheer(myCaught);
  }
  useEffect(() => {
    if (cheer === null) return;
    play('loot');
    const t = setTimeout(() => setCheer(null), 5000);
    return () => clearTimeout(t);
  }, [cheer]);
  const teamLanding = useShown(cheer, TEAM_LAND_MS);

  // ---- the intro (alone, a fresh match only)
  const [intro, setIntro] = useState(() => (!classMatch && p.tapFlow && p.state.answers.length === 0 && !p.feedback ? 0 : INTRO_DONE));
  const introOn = intro < INTRO_DONE;
  const paused = dialogs.open;
  useEffect(() => {
    if (!introOn || paused) return;
    if (intro >= 2) play('tick');
    const t = setTimeout(() => {
      if (intro + 1 === INTRO_DONE) play('go');
      setIntro(intro + 1);
    }, introMs(intro));
    return () => clearTimeout(t);
  }, [intro, introOn, paused]);

  // ---- the reveal: what the last answer landed (the server's state)
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const size = p.feedback ? (p.catches[p.catches.length - 1] ?? null) : null;
  const fish = p.feedback && size && last && landedFish(last) ? fishFor(p.feedback.question.id, size) : null;
  const kind: RevealKind = !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : fish ? 'hit' : 'miss';
  const revealText = p.feedback ? revealLine(p.before, p.feedback.state, p.terms, lake ? { name: TEAM_NAMES[focusTeam], landed: !!fish } : null) : null;
  const streakNow = cur.combo;
  const mark = p.feedback ? streakMarkReached(p.before.combo, p.feedback.state.combo) : null;
  // Alone: Cá khủng's strength reached 0 with this answer (two teams: the team's goal instead).
  const bigLanded = !lake && !!p.feedback && landedNow(p.before.bossHp, p.feedback.state.bossHp);
  // The last answer alone (fishLayout.lastAnswer: a snapped line too); a class match has no end word.
  const lastOne = !classMatch && p.tapFlow && !!p.feedback && lastAnswer(p.feedback.state, answered, p.total);

  // ---- the end (alone): the slow motion, the big word, then the result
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
      play(endingKind === 'landed' ? 'victory' : endingKind === 'snapped' ? 'defeat' : 'skill');
    }, KO_SLOW_MS);
    const b = setTimeout(() => onContinue.current(), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [endingKind]);

  // ---- the angler's pull and Cá khủng, on the reveal
  const act: { n: number; pose: AnglerPose; fish: BigFishPose } | null = ending
    ? null
    : p.feedback
      ? kind === 'hit'
        ? { n: answered, pose: mark !== null || bigLanded ? 'strong' : 'reel', fish: bigLanded ? 'landed' : 'hooked' }
        : { n: answered, pose: 'pulled', fish: 'tug' }
      : null;
  // A landing is held longer (it is lifted out of the water, then goes into the net).
  const actOn = useShown(act?.n ?? null, bigLanded ? PULL_MS * 2 : PULL_MS);
  const actN = act?.n ?? null;
  const actPose = act?.pose ?? null;
  useEffect(() => {
    if (actN === null) return;
    if (bigLanded) play('loot');
    else if (actPose === 'strong') play('heavy');
    else if (actPose === 'reel') play('hit');
  }, [actN, actPose, bigLanded]);

  const mad = teamFish ? teamFish.progress >= 0.5 : cur.bossPhase === 2;
  let anglerPose: AnglerPose = act && actOn ? act.pose : 'idle';
  let fishPose: BigFishPose = act && actOn ? act.fish : mad ? 'mad' : 'lurk';
  if (teamLanding) fishPose = 'landed';
  let snapped = false;
  if (ending) {
    if (!ending.down) {
      anglerPose = ending.kind === 'snapped' ? 'pulled' : 'reel';
      fishPose = ending.kind === 'snapped' ? 'tug' : ending.kind === 'landed' ? 'hooked' : 'mad';
    } else {
      anglerPose = ending.kind === 'landed' ? 'win' : ending.kind === 'snapped' ? 'lose' : 'pulled';
      fishPose = ending.kind === 'landed' ? 'landed' : 'gone';
      snapped = ending.kind === 'snapped';
    }
  }
  const bossLeft = lake ? 1 : cur.bossHp;
  const inNet = !lake && bossLeft <= 0 && fishPose !== 'landed';
  const reeled = teamFish ? (teamLanding ? 1 : teamFish.progress) : reeledIn(cur.bossHp, p.bossMax);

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
  }, [canCast, p.state.answers.length]);

  // ---- G05: the answer tapped shows at once (and a tick sounds), before the server's verdict
  const [picked, setPicked] = useState<{ q: number; i: number } | null>(null);
  const pickedNow = picked && p.question && picked.q === p.question.index && !p.feedback ? picked.i : null;
  const answer = (a: AnswerPayload) => {
    if (p.question && !p.pending && !p.feedback && typeof a.chosenIdx === 'number') {
      setPicked({ q: p.question.index, i: a.chosenIdx });
      play('tick');
    }
    p.onAnswer(a);
  };

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready() || ending) return;
    if (step === 'reveal' && fish) setCardFor(answered);
    else if ((step === 'reveal' || step === 'card') && lastOne && p.feedback) setEnding({ kind: fishEnd(p.feedback.state), down: false });
    else if (step === 'reveal' || step === 'card') p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(FISH_THEME, !p.halted);

  // ---- where the dock is: above the question card
  const [frameRef, box] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  const reserve = (panelH || box.h - STAGE_MIN) + 18;
  // The intro and the end show the pond large (no question card); while fishing, the dock stays put
  // above the card (it does not jump between the questions).
  const waterY = Math.round(introOn || ending ? Math.max(HUD_ROOM + 140, Math.min(box.h * 0.6, box.h - 170)) : Math.max(HUD_ROOM + 96, Math.min(box.h * 0.72, box.h - reserve)));
  const layers = useMemo(() => fishingLayers('trangan'), []);
  const spots = pondSpots(box.w, waterY, HUD_ROOM);

  const screen = introOn ? (intro === 0 ? 'matching' : intro === 1 ? 'found' : 'countdown') : ending ? 'ko' : step;
  const showPanel = !introOn && !ending && (step === 'card' ? !!fish : (step === 'question' || step === 'reveal') && !!p.question);
  const beat = intro >= 2 && introOn ? { index: intro - 2, label: COUNTDOWN_BEATS[intro - 2] } : null;
  const strong = act?.pose === 'strong' && actOn;

  // ---- the HUD's numbers: the basket counts a fish once its card has shown (no card: once the next question is on)
  const bag = shownBasket(p.catches, !!p.feedback && step !== 'card');
  const fishCount = bag.small + bag.medium + bag.big;
  const bossName = lake ? (myTeam ? `${p.terms.boss} đội em` : `${p.terms.boss} ${TEAM_NAMES[focusTeam]}`) : p.terms.boss;
  const bossBarHp = teamFish ? Math.round((1 - teamFish.progress) * 100) : Math.max(0, Math.round(cur.bossHp));
  const bossBarMax = teamFish ? 100 : Math.max(1, Math.round(p.bossMax));
  const spoken = `${cap(p.terms.heroHp)} còn ${Math.max(0, Math.round(p.hp))} trên ${Math.max(1, Math.round(p.hpMax))}; ${
    teamFish ? `${TEAM_NAMES[focusTeam]} đã câu được ${teamFish.caught} ${p.terms.boss}, con tiếp theo được ${Math.round(teamFish.progress * 100)} phần trăm` : `${p.terms.boss} còn ${bossBarHp} trên ${bossBarMax} sức`
  }; giỏ có ${bag.small} cá Thường, ${bag.medium} cá Hiếm, ${bag.big} cá Quý`;
  const guide = lake && dialogs.guide ? classGuide(dialogs.guide) : dialogs.guide;
  const catchFish = step === 'reveal' && fish && !lake ? { species: fish.species, key: answered } : null;

  return (
    <GameFrame
      bg="bg-[#285966]"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={guide} idPrefix="fl" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={lake ? W.leaveClass : W.leaveSolo} idPrefix="fl" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + POND_SCENE_CSS + FISHING_FIELD_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-fishing-fight data-kit-screen={screen} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined} data-boss-hp={Math.round(cur.bossHp)} data-line-hp={Math.round(p.hp)}>
        <ParallaxScene
          layers={layers}
          sky={POND_SKY}
          skyArt={<FishingVietnamSky still={fx.level !== 'full'} />}
          fx={fx.level}
          shakeKey={strong && fx.level === 'full' ? act!.n : 0}
          zoom={ending?.down ? { scale: 1.08, x: ending.kind === 'snapped' ? (spots.anglerX / Math.max(1, box.w)) * 100 : (fishX(spots, reeled) / Math.max(1, box.w)) * 100, y: (waterY / box.h) * 100 } : null}
          leafColors={TRANGAN_LEAVES}
          ground={{ px: waterY, share: POND_GROUND, floor: TRANGAN_FLOOR }}
          stage={
            <FishingField
              width={box.w}
              height={box.h}
              waterY={waterY}
              topY={HUD_ROOM}
              heroId={p.heroId}
              pose={anglerPose}
              poseKey={act?.n ?? (ending ? 10_000 : undefined)}
              fish={fishPose}
              fishKey={teamLanding ? 20_000 + (cheer ?? 0) : (act?.n ?? undefined)}
              reeled={reeled}
              mad={mad}
              inNet={inNet}
              snapped={snapped}
              shadow={intro === 0}
              streak={streakLook(streakNow)}
              cheer={reelWord(answered)}
              catchFish={catchFish}
              fx={fx.level}
              slow={!!ending && !ending.down}
            />
          }
        >
          {strong && fx.level === 'full' && <div key={act!.n} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
          <div className="absolute inset-0 flex flex-col">
            {/* The HUD: leave, the question number, the guide and the sound; the two bars and the basket under them */}
            <div className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-2 focus-visible:ring-white" aria-label="Thoát trận câu cá">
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
              <div className="mx-auto mt-1.5 flex max-w-3xl items-end gap-2" role="group" aria-label={spoken}>
                <HpBar name={cap(p.terms.heroHp)} hp={Math.max(0, Math.round(p.hp))} max={Math.max(1, Math.round(p.hpMax))} side="me" tone="bg-emerald-400" />
                {/* The basket: fish landed so far, by the card's rank (small → Thường, medium → Hiếm, big → Quý) */}
                <div className="flex shrink-0 flex-col items-center rounded-2xl bg-slate-950/80 px-2 py-1 ring-2 ring-amber-300/70" title={lake ? 'Số cá em đã câu được theo hạng' : 'Số cá đã câu được theo hạng'} data-basket-chip={fishCount}>
                  <span className="text-[10px] font-black uppercase leading-none tracking-wider text-amber-200">{lake ? 'Cá của em' : 'Giỏ cá'}</span>
                  <span className="mt-0.5 flex gap-1.5 text-xs font-black leading-none tabular-nums" aria-hidden>
                    <span className="text-slate-100">{bag.small}</span>
                    <span className="text-sky-300">{bag.medium}</span>
                    <span className="text-amber-300">{bag.big}</span>
                  </span>
                </div>
                <HpBar name={teamFish ? `${bossName} · ${teamFish.caught}` : bossName} hp={bossBarHp} max={bossBarMax} side="foe" tone={mad ? 'bg-pink-400' : 'bg-amber-400'} />
              </div>
            </div>

            {step === 'scene' && !introOn && !ending && (
              <>
                {lake && <TeamBaskets lake={lake} myTeam={myTeam} boss={p.terms.boss} />}
                {cheer !== null && (
                  <p role="status" data-team-cheer className="relative z-10 mx-3 mt-2 rounded-xl bg-amber-300 px-3 py-2 text-center text-sm font-black text-slate-950 sm:mx-auto sm:w-full sm:max-w-xl">
                    {TEAM_NAMES[focusTeam]} câu được {p.terms.boss} thứ {cheer}!
                  </p>
                )}
                {p.beats.length > 0 && <BeatList beats={p.beats} overScene />}
              </>
            )}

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
                ) : !p.tapFlow && !p.casting && !p.question ? (
                  <WaitNote>{steps.waitNext}</WaitNote>
                ) : null}
              </div>
            )}

            {showPanel && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-fishing-panel>
                {step === 'card' && fish ? (
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-3">
                    <FishCard fish={fish} terms={steps} />
                  </div>
                ) : p.question ? (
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
                        <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-fish-next>
                          {step === 'reveal' ? `Chuỗi: ${streakNow}` : fishNextMark(streakNow)}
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
                ) : null}
                {(step === 'reveal' || step === 'card') && (
                  <StepFooter
                    mark={step === 'reveal' && p.question ? { marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) } : null}
                    ctaRef={cta}
                    onContinue={p.tapFlow ? advance : null}
                    label={step === 'card' ? (lastOne ? 'Xem kết quả' : steps.cardCta) : lastOne && !fish ? 'Xem kết quả' : steps.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && <StreakBadge streak={streakNow} markKey={streakNow} />}
          {intro <= 1 && (
            // Under the dock (the kit's card sits at 16 % of this box), so the angler and the shadow show.
            <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top: waterY + 16 }}>
              <MatchingStatus found={intro === 1} foeName={p.terms.boss} />
            </div>
          )}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {ending?.down && <EndWord kind={ending.kind} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The end's big word (in place of the fight's K.O.): "CÂU ĐƯỢC!", "ĐỨT DÂY!", "CÁ THOÁT". */
function EndWord({ kind }: { kind: FishEnd }) {
  const text = FISH_END[kind];
  return (
    // Over the sky, not over the dock and Cá khủng (the pond is large at the end).
    <div className="pointer-events-none absolute inset-0 z-20 flex items-start justify-center px-2 pt-[max(7.5rem,22vh)]" data-screen="ko" role="status" aria-live="assertive">
      <span
        className={`kf-ko text-center font-black italic leading-none tracking-tight [paint-order:stroke] [-webkit-text-stroke:10px_#2e1065] ${kind === 'landed' ? 'text-6xl sm:text-9xl' : 'text-6xl sm:text-8xl'}`}
        style={{ fontFamily: 'var(--font-display)', color: kind === 'landed' ? '#fde047' : kind === 'snapped' ? '#fda4af' : '#e0f2fe', textShadow: '0 8px 0 #3b0764' }}
        data-ko={text}
        data-fish-end={kind}
      >
        {text}
      </span>
    </div>
  );
}

const TEAM_LOOK: Record<TeamId, { border: string; text: string }> = {
  A: { border: 'border-sky-400', text: 'text-sky-200' },
  B: { border: 'border-orange-400', text: 'text-orange-200' },
};

/** The two teams' baskets: fish in each basket and the Cá khủng each team landed. */
function TeamBaskets({ lake, myTeam, boss }: { lake: LakeTeams; myTeam: TeamId | null; boss: string }) {
  return (
    <ul aria-label="Giỏ cá hai đội" className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-2 sm:mx-auto sm:w-full sm:max-w-xl">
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
                <b className="text-sm tabular-nums text-white">{team.fish}</b> cá
              </span>
              <span className="truncate" title={`${boss} đã câu được`}>
                {boss} <b className="tabular-nums text-amber-300">{team.bigFish.caught}</b>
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
    goal: 'Cả lớp câu chung một khúc sông, chia hai đội. Mỗi câu em trả lời đúng thêm một con cá vào giỏ của đội. Cá khủng là của cả đội: khi trung bình mỗi bạn trong đội đúng thêm 5 câu, đội câu được một con Cá khủng, rồi con tiếp theo cắn câu. Đội có số câu đúng trung bình mỗi bạn cao hơn thắng.',
    controls: ['Câu hỏi đến theo đồng hồ của cả lớp: chờ trên bến, câu hỏi tự hiện.', ...g.controls.slice(1)],
    tips: [
      'Thanh "Cá khủng đội em" cho biết đội còn cách con Cá khủng tiếp theo bao xa. Hai giỏ cá ở dưới là của hai đội.',
      '"Độ bền dây" là của riêng em: dây đứt thì em có dây mới ngay, chuỗi về 0, em vẫn chơi tiếp.',
      ...g.tips.filter((t) => !t.startsWith('Cá khủng') && !t.startsWith('"Độ bền dây"')),
    ],
  };
}
