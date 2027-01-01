'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { TEAM_NAMES, type AnswerReveal, type BattleState, type PublicQuestion } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS, KO_HOLD_MS, KO_SLOW_MS, streakLook, streakMarkReached } from '../../../engine/gameKit';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { useSize } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, WaitNote, questionNumber } from '../kit/GameFrame';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat, MatchingStatus } from '../kit/fight/FlowOverlays';
import { useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { heroById, pickFoeHero, type HeroId } from '../kit/fight/heroes/heroData';
import { TEAM_COLOR } from '../tug/TugClassBoard';
import RaceField, { KAYAK_ROWER_CSS, raceSpots, waterTop, type RaceBoat, type RowPose } from './kayakRowers';
import { KAYAK_BAY_FLOOR, KAYAK_GROUND, KAYAK_LEAVES, KAYAK_SCENE_CSS, KAYAK_SKY, KayakVietnamSky, kayakLayers } from './kayakScene';
import { KAYAK_THEME } from './kayakMusic';
import { finishKind, racePan, type FinishKind } from './kayakLayout';
import { KAYAK_END, KAYAK_WORDS as W, kayakNextMark, strokeWord } from './kayakWords';
import { forwardOnly, legText, raceLine, sameLegs, TEAM_IDS, type TeamId, type TeamLegs } from './raceView';

// Đua thuyền on the game kit (owner, 12/12/2026, step 3C). The same rules, the same server, the same
// answers: only the look and the flow change.
//  - Alone, a fresh race: "Đang tìm đối thủ" → the computer's character found → "Chuẩn bị, 3, 2, 1"
//    → the race.
//  - The race: the jungle river at dawn (5 parallax layers), the student's character in its kayak in
//    the front lane, the computer's (another of the four) in the lane behind; the camera travels with
//    the student's boat (the river goes by), the buoys count the legs; on top the names, the legs of
//    both and the course bar; the question card at the bottom. The next question comes by itself (the
//    server serves it and starts its clock then, as the old "Chạm để chèo" did).
//  - The reveal: a right answer, a stroke and the boat glides one leg on (a streak mark 3, 5, 8, 15:
//    a stronger stroke, spray, speed lines, a cheer; still one leg); a wrong answer or a time-out, the
//    boat wobbles where it is (it never goes back). The computer's boat paddles on its clock while a
//    question is open, as before.
//  - The end: the boats glide in slow motion, then the big word ("VỀ NHẤT!", "VỀ NHÌ", "VỀ ĐÍCH!"
//    when the distances are level: the server weighs the time) in place of a K.O., then the result
//    (BattleArena: KayakResult).
// Every number shown comes from the server's state (state.correct) and the bot's seeded plan
// (BattleArena's race clock); a class match: the room's scores (team means, forward only).
// Cả lớp: no intro and no end word here (the class's clock runs the race); three boats, the
// student's and one per team.

const FOUND_AT = 1500;
const FOUND_MS = 1000;
/** The next question comes by itself this long after the scene shows (the stroke plays first). */
const AUTO_CAST_MS = 700;
/** A stroke's pose is held this long, then the rower sits ready again. */
const STROKE_MS = 900;
/** Room kept for the HUD on top (px): two rows and the course bar. */
const HUD_ROOM = 128;
/** The question card never takes more than this (the stage keeps the rest: the HUD and the boats). */
const STAGE_MIN = HUD_ROOM + 96;

/** Intro steps: 0 looking, 1 found, 2..5 the countdown's beats, 6 the race. */
const INTRO_DONE = 2 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? FOUND_AT : s === 1 ? FOUND_MS : BEAT_MS);
const NO_TEAMS: TeamLegs = { A: { legs: 0, members: 0 }, B: { legs: 0, members: 0 } };

export interface KayakRaceProps {
  heroId: HeroId;
  /** The computer's character (alone). */
  foeId: HeroId;
  /** What the student sees now (the reveal: the state after the answer). */
  state: BattleState;
  /** The state before the answer being revealed (did it add a leg? the streak mark). */
  before: BattleState | null;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Alone: the computer's name, its legs now (a fraction while it paddles) and at the end (its plan). null in a class match. */
  bot: { name: string; legs: number; final: number } | null;
  /** Class match: each team's mean legs per member (null until the room's scores arrive). */
  teams: TeamLegs | null;
  myTeam: TeamId | null;
  /** A solo race by battle code inside a team of the class (the team's result is on the result screen). */
  soloTeam?: TeamId | null;
  /** Tap flow (the server waits for the next-question call). false: a class match or an older session. */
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
}

interface Ending {
  kind: FinishKind;
  /** After the slow glide: the big word shows. */
  down: boolean;
}

interface Stroke {
  n: number;
  pose: RowPose;
}

/** A pose for a moment (STROKE_MS), then ready again. */
function useShown(n: number | null) {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (n === null) return;
    const t = setTimeout(() => setOver(n), STROKE_MS);
    return () => clearTimeout(t);
  }, [n]);
  return n !== null && over !== n;
}

export default function KayakRace(p: KayakRaceProps) {
  const classMatch = p.bot === null;
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('kayak_rush', !classMatch);
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const hero = heroById(p.heroId);
  const foeHero = heroById(p.foeId);

  // Team boats never move back (raceView.forwardOnly).
  const [held, setHeld] = useState<TeamLegs | null>(null);
  const nextHeld = p.teams ? forwardOnly(held, p.teams) : held;
  if (!sameLegs(nextHeld, held)) setHeld(nextHeld);
  const teams = nextHeld ?? NO_TEAMS;

  const me = p.state.correct;
  const botLegs = p.bot?.legs ?? 0;
  const meName = hero?.name ?? W.me;
  const foeName = `${foeHero?.name ?? 'Máy'} (máy)`;
  const myHull = classMatch && p.myTeam ? TEAM_COLOR[p.myTeam] : (hero?.color ?? '#2f4b8f');

  // ---- the intro (alone, a fresh race only)
  const [intro, setIntro] = useState(() => (!classMatch && p.state.answers.length === 0 && !p.feedback ? 0 : INTRO_DONE));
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

  // ---- the reveal: did the answer add a leg? (the server's state)
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : p.feedback.state.correct > (p.before?.correct ?? 0) ? 'hit' : 'miss';
  const streakNow = p.feedback ? p.feedback.state.combo : p.state.combo;
  const mark = p.feedback ? streakMarkReached(p.before?.combo ?? 0, p.feedback.state.combo) : null;
  const myTeamName = p.myTeam ? TEAM_NAMES[p.myTeam] : null;
  const revealText = p.feedback
    ? raceLine(kind, p.feedback.state.correct, p.bot ? { name: foeName, legs: botLegs } : p.myTeam && myTeamName ? { name: myTeamName, legs: teams[p.myTeam].legs, perMember: true } : null)
    : null;
  const lastOne = !classMatch && !!p.feedback && (p.feedback.state.phase === 'result' || answered >= p.total);

  // ---- the end (alone): the slow glide, the big word, then the result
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
      play(endingKind === 'first' ? 'victory' : endingKind === 'second' ? 'defeat' : 'skill');
    }, KO_SLOW_MS);
    const b = setTimeout(() => onContinue.current(), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [endingKind]);

  // ---- the student's stroke: on the reveal (right: a stroke, a mark: a strong one; else a wobble)
  const myAct: Stroke | null = ending
    ? ending.down
      ? null
      : { n: 10_000 + answered, pose: 'paddle' }
    : p.feedback
      ? { n: answered, pose: kind === 'hit' ? (mark !== null ? 'boost' : 'paddle') : 'slowed' }
      : null;
  const myOn = useShown(myAct?.n ?? null);
  const actN = myAct?.n ?? null;
  const actPose = myAct?.pose ?? null;
  useEffect(() => {
    if (actN === null || actN >= 10_000) return;
    if (actPose === 'boost') play('heavy');
    else if (actPose === 'paddle') play('hit');
  }, [actN, actPose]);
  let myPose: RowPose = myAct && myOn ? myAct.pose : 'idle';

  // The computer's boat strokes as it moves on (every half leg), while a question is open.
  const botKey = Math.floor(botLegs * 2);
  const botOn = useShown(classMatch ? null : botKey);
  let botPose: RowPose = botOn && botKey > 0 ? 'paddle' : 'idle';
  // The team boats stroke when their mean moves on.
  const keyOf = (legs: number) => Math.round(legs * 100);
  const aOn = useShown(classMatch ? keyOf(teams.A.legs) : null);
  const bOn = useShown(classMatch ? keyOf(teams.B.legs) : null);

  // At the end the computer's boat finishes its plan (the server's distance) and both stop.
  const botShown = ending ? (p.bot?.final ?? botLegs) : botLegs;
  if (ending?.down) {
    myPose = ending.kind === 'second' ? 'lose' : 'finish';
    botPose = ending.kind === 'first' ? 'lose' : 'finish';
  } else if (ending) botPose = 'paddle';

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
    if (step !== 'reveal') return;
    if (lastOne && p.bot) setEnding({ kind: finishKind(p.feedback?.state.correct ?? me, p.bot.final), down: false });
    else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(KAYAK_THEME, !p.halted);

  // ---- where the boats are: above the question card
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  const reserve = (panelH || size.h - STAGE_MIN) + 18;
  const floorY = Math.round(Math.max(HUD_ROOM + 88, Math.min(size.h * 0.74, size.h - reserve)));
  const layers = useMemo(() => kayakLayers('bay'), []);
  const lanes = classMatch ? 3 : 2;
  const spots = raceSpots(size.w, floorY, HUD_ROOM, lanes);
  const surface = Math.round(waterTop(floorY, spots.size, spots.gap, lanes));

  // Team boats: the other characters, in the teams' colours.
  const teamHero: Record<TeamId, HeroId> = { A: pickFoeHero(p.heroId, 0), B: pickFoeHero(p.heroId, 1) };
  const boats: RaceBoat[] = classMatch
    ? [
        ...TEAM_IDS.map(
          (t): RaceBoat => ({ key: t, id: teamHero[t], side: t, legs: teams[t].legs, pose: (t === 'A' ? aOn : bOn) && keyOf(teams[t].legs) > 0 ? 'paddle' : 'idle', poseKey: keyOf(teams[t].legs), hull: TEAM_COLOR[t], name: TEAM_NAMES[t] }),
        ),
        { key: 'me', id: p.heroId, side: 'me', legs: me, pose: myPose, poseKey: myAct?.n, hull: myHull, streak: streakLook(streakNow), cheer: strokeWord(answered) },
      ]
    : [
        { key: 'foe', id: p.foeId, side: 'foe', legs: botShown, pose: botPose, poseKey: ending ? 20_000 : botKey, hull: foeHero?.color ?? '#c2362f', name: foeHero?.name ?? 'Máy', shadow: intro === 0 },
        { key: 'me', id: p.heroId, side: 'me', legs: me, pose: myPose, poseKey: myAct?.n, hull: myHull, streak: streakLook(streakNow), cheer: strokeWord(answered) },
      ];

  const screen = introOn ? (intro === 0 ? 'matching' : intro === 1 ? 'found' : 'countdown') : ending ? 'ko' : step;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = intro >= 2 && introOn ? { index: intro - 2, label: COUNTDOWN_BEATS[intro - 2] } : null;
  const strong = myAct?.pose === 'boost' && myOn;

  // ---- the HUD's numbers
  const botWhole = Math.floor(botShown + 1e-9);
  const score = classMatch && p.myTeam ? `${me} · ${legText(teams[p.myTeam].legs)}` : `${me} – ${botWhole}`;
  const scoreLabel = classMatch ? (p.myTeam ? 'Em · đội TB' : 'Chặng') : 'Chặng';
  const scoreSpoken = classMatch
    ? `Em ở chặng ${me}; ${TEAM_IDS.map((t) => `${TEAM_NAMES[t]} trung bình ${legText(teams[t].legs)} chặng mỗi bạn`).join('; ')}; đường đua ${p.total} chặng`
    : `Em ở chặng ${me}, ${foeName} ở chặng ${botWhole}, đường đua ${p.total} chặng`;
  const course: CourseMark[] = classMatch
    ? [...TEAM_IDS.map((t) => ({ key: t, legs: teams[t].legs, color: TEAM_COLOR[t], label: TEAM_NAMES[t] })), { key: 'me', legs: me, color: '#fde047', label: 'Em' }]
    : [
        { key: 'foe', legs: botShown, color: foeHero?.color ?? '#c2362f', label: foeHero?.name ?? 'Máy' },
        { key: 'me', legs: me, color: '#fde047', label: 'Em' },
      ];

  return (
    <GameFrame
      bg="bg-[#1f7593]"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="kk" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="kk" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + KAYAK_SCENE_CSS + KAYAK_ROWER_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-kayak-race data-kit-screen={screen} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined} data-legs={me} data-bot-legs={classMatch ? undefined : botWhole}>
        <ParallaxScene
          layers={layers}
          sky={KAYAK_SKY}
          skyArt={<KayakVietnamSky still={fx.level !== 'full'} />}
          fx={fx.level}
          shakeKey={strong && fx.level === 'full' ? myAct!.n : 0}
          zoom={ending?.down && ending.kind !== 'level' ? { scale: 1.08, x: 38, y: (floorY / size.h) * 100 } : null}
          leafColors={KAYAK_LEAVES}
          ground={{ px: surface, share: KAYAK_GROUND, floor: KAYAK_BAY_FLOOR }}
          pan={racePan(me, p.total)}
          stage={<RaceField width={size.w} height={size.h} floorY={floorY} topY={HUD_ROOM} total={p.total} me={me} boats={boats} fx={fx.level} slow={!!ending && !ending.down} />}
        >
          {strong && fx.level === 'full' && <div key={myAct!.n} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
          <div className="absolute inset-0 flex flex-col">
            {/* The HUD: leave, the question number, the guide and the sound on top; the names, the legs and the course under them */}
            <div className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-2 focus-visible:ring-white" aria-label="Thoát cuộc đua">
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
              <div className="mx-auto mt-1.5 max-w-3xl">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm" data-race-name="me">
                      {classMatch && p.myTeam ? `${meName} · ${TEAM_NAMES[p.myTeam]}` : meName}
                    </span>
                  </span>
                  <div className="flex shrink-0 flex-col items-center rounded-2xl bg-slate-950/80 px-2.5 py-1 text-amber-200 ring-2 ring-amber-300/70" role="status" aria-label={scoreSpoken} data-race-chip>
                    <span className="text-[10px] font-black uppercase leading-none tracking-wider">{scoreLabel}</span>
                    <span className="text-lg font-black leading-none tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
                      {score}
                    </span>
                  </div>
                  <span className="min-w-0 flex-1 truncate text-right">
                    <span className="rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm" data-race-name="foe">
                      {classMatch ? `${TEAM_NAMES.A} · ${TEAM_NAMES.B}` : foeName}
                    </span>
                  </span>
                </div>
                <CourseBar total={p.total} marks={course} spoken={scoreSpoken} />
              </div>
            </div>

            <div className="min-h-0 flex-1" />

            {step === 'scene' && !introOn && !ending && (
              <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
                {p.soloTeam && (
                  <p className="rounded-xl bg-slate-950/80 px-3 py-2 text-xs font-semibold text-white" data-solo-team={p.soloTeam}>
                    Em thuộc {TEAM_NAMES[p.soloTeam]}: điểm đội là số chặng đúng trung bình mỗi bạn, xem ở cuối cuộc đua.
                  </p>
                )}
                {p.subtitles}
                {p.castError ? (
                  <>
                    <AlertNote>{p.castError}</AlertNote>
                    <TapButton ref={cta} onClick={p.onCast} disabled={p.casting || !!p.halted}>
                      Thử lại
                    </TapButton>
                  </>
                ) : classMatch && !p.casting && !p.question ? (
                  <WaitNote>{W.waitNext}</WaitNote>
                ) : null}
              </div>
            )}

            {showPanel && p.question && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-kayak-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={{ hit: W.hit, miss: W.miss, timeout: W.timeout }} missIcon={TIPPED_KAYAK} /> : null}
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
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-race-next>
                        {step === 'reveal' ? `Chuỗi: ${streakNow}` : kayakNextMark(streakNow)}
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
                    label={lastOne ? 'Xem kết quả' : W.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && <StreakBadge streak={streakNow} markKey={streakNow} />}
          {intro <= 1 && (
            // Under the boats (the kit's card sits at 16 % of this box), so both of them show.
            <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top: floorY + 16 }}>
              <MatchingStatus found={intro === 1} foeName={foeName} />
            </div>
          )}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {ending?.down && <FinishWord kind={ending.kind} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

interface CourseMark {
  key: string;
  legs: number;
  color: string;
  label: string;
}

/** The whole course in one bar: the start on the left, the finish (checked) on the right, a dot per boat. */
function CourseBar({ total, marks, spoken }: { total: number; marks: CourseMark[]; spoken: string }) {
  const at = (legs: number) => Math.max(0, Math.min(1, legs / Math.max(1, total))) * 100;
  const me = marks[marks.length - 1];
  return (
    <div className="relative mt-1.5 h-4 rounded-full bg-sky-100 ring-2 ring-slate-950/80" role="meter" aria-label={spoken} aria-valuemin={0} aria-valuemax={total} aria-valuenow={me.legs} data-course-bar>
      <span className="absolute inset-y-0 left-0 rounded-l-full bg-sky-300" style={{ width: `${at(me.legs)}%` }} aria-hidden />
      <span className="absolute inset-y-0 right-0 w-2.5 rounded-r-full" style={{ background: 'repeating-linear-gradient(180deg,#0f172a 0 4px,#ffffff 4px 8px)' }} aria-hidden />
      {marks.map((m) => (
        <span
          key={m.key}
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 transition-[left] duration-700 ease-out motion-reduce:transition-none ${m === me ? 'z-10 h-5 w-5 ring-slate-950' : 'h-3.5 w-3.5 ring-white'}`}
          style={{ left: `${at(m.legs)}%`, background: m.color }}
          aria-hidden
          data-course-dot={m.key}
        />
      ))}
    </div>
  );
}

/** The end's big word (in place of the fight's K.O.): "VỀ NHẤT!", "VỀ NHÌ", "VỀ ĐÍCH!". */
function FinishWord({ kind }: { kind: FinishKind }) {
  const text = KAYAK_END[kind];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-2" data-screen="ko" role="status" aria-live="assertive">
      <span
        className={`kf-ko text-center font-black italic leading-none tracking-tight [paint-order:stroke] [-webkit-text-stroke:10px_#082f49] ${kind === 'first' ? 'text-7xl sm:text-9xl' : 'text-6xl sm:text-8xl'}`}
        style={{ fontFamily: 'var(--font-display)', color: kind === 'first' ? '#fde047' : kind === 'second' ? '#fdba74' : '#e0f2fe', textShadow: '0 8px 0 #0c4a6e' }}
        data-ko={text}
        data-race-end={kind}
      >
        {text}
      </span>
    </div>
  );
}

/** The reveal's picture for a miss: the kayak wobbling in a splash, not going back (48×48). */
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
