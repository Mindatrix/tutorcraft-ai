'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { NO_TUG, TEAM_NAMES, meanText, type AnswerReveal, type BattleState, type PublicQuestion, type TeamId, type TugBoard } from '../../../engine';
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
import { heroById, type HeroId } from '../kit/fight/heroes/heroData';
import TugField, { TUG_PULLER_CSS, type TugPose } from './tugPullers';
import { TUG_FLOOR, TUG_GROUND, TUG_LEAVES, TUG_SCENE_CSS, TUG_SKY, TugVietnamSky, tugNearLayers } from './tugScene';
import { TUG_THEME } from './tugMusic';
import { TEAM_COLOR, classLean, classRopeText } from './TugClassBoard';
import { TUG_END, TUG_WORDS as W, nextMarkText, ropeText, tugRevealLine } from './tugWords';

// Kéo co on the game kit (owner, 11/12/2026, step 3B). The same rules, the same server, the same
// answers: only the look and the flow change.
//  - Alone, a fresh match: "Đang tìm đối thủ" → the computer's character found → "Chuẩn bị, 3, 2, 1"
//    → the match.
//  - The match: the river flat on festival day (5 parallax layers), the student's character (one of
//    the four) on the left, the computer's (another of the four) on the right, one rope between them,
//    the two win lines; on top the names, both sides' pulls and the rope meter; the question card at
//    the bottom. The next question comes by itself (the server serves it and starts its clock then,
//    as the old "Chạm để kéo" did).
//  - The reveal: the rope moves as the server says (state.tug): a right answer, the student heaves
//    back; the computer's right answer, it heaves and the student is dragged a step; both right, both
//    heave and the rope stays. A wrong answer or a time-out never pulls the rope back. A streak mark
//    (3, 5, 8, 15) or the rope crossing a line is a strong pull: a yank, dust, a cheer, the shake.
//  - The end: the slow last pull, then the big word ("THẮNG!", "MÁY THẮNG", "HÒA") like a K.O., then
//    the result (BattleArena: TugResult).
// Every number shown comes from the server's state (state.tug; a class match: the room's board).
// Cả lớp: no intro and no end word here (the class's clock runs the match); the rope is the class's.

const FOUND_AT = 1500;
const FOUND_MS = 1000;
/** The next question comes by itself this long after the scene shows (the pull plays first). */
const AUTO_CAST_MS = 700;
/** A pull's pose is held this long, then both stand ready again. */
const PULL_MS = 900;
/** Room kept for the HUD on top (px): two rows and the rope meter. */
const HUD_ROOM = 128;
/** The question card never takes more than this (the stage keeps the rest: the HUD and the pullers' feet). */
const STAGE_MIN = HUD_ROOM + 104;

/** Intro steps: 0 looking, 1 found, 2..5 the countdown's beats, 6 the match. */
const INTRO_DONE = 2 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? FOUND_AT : s === 1 ? FOUND_MS : BEAT_MS);
/** A line ends with one stop. */
const stop = (t: string) => (/[.!?…]$/.test(t) ? t : `${t}.`);

export interface TugFightProps {
  heroId: HeroId;
  /** The computer's character (alone) or the other team's (a class match). */
  foeId: HeroId;
  /** The win line alone (the server's tugSoloLine): state.tug only comes with the first answer. */
  soloLine: number;
  /** What the student sees now (the reveal: the state after the answer). */
  state: BattleState;
  /** The state before the answer being revealed (the streak mark). */
  before: BattleState | null;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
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
  classMatch?: boolean;
  /** The class's rope (the room's scores; aggregate only). */
  board?: TugBoard | null;
  myTeam?: TeamId | null;
}

type EndKind = 'win' | 'lose' | 'draw';
interface Ending {
  kind: EndKind;
  /** After the slow last pull: the big word shows. */
  down: boolean;
}

interface Pull {
  n: number;
  by: 'me' | 'foe' | 'both';
  strong: boolean;
}

/** A pull's poses for a moment (PULL_MS), then both ready again. */
function usePullShown(n: number | null) {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (n === null) return;
    const t = setTimeout(() => setOver(n), PULL_MS);
    return () => clearTimeout(t);
  }, [n]);
  return n !== null && over !== n;
}

function pullPoses(act: Pull): Record<'me' | 'foe', TugPose> {
  const heave: TugPose = act.strong ? 'jerk' : 'pull';
  if (act.by === 'me') return { me: heave, foe: 'pulled' };
  if (act.by === 'foe') return { me: 'pulled', foe: heave };
  return { me: heave, foe: 'pull' };
}

export default function TugFight(p: TugFightProps) {
  const classMatch = !!p.classMatch;
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('tug_of_war', !classMatch);
  const board = classMatch ? (p.board ?? null) : null;
  const myTeam = classMatch ? (p.myTeam ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const hero = heroById(p.heroId);
  const foeHero = heroById(p.foeId);

  const tug = p.state.tug ?? NO_TUG;
  const line = classMatch ? (board?.line ?? tug.line) : p.state.tug ? tug.line : p.soloLine;
  const lean = classMatch ? classLean(board, myTeam) : line > 0 ? tug.rope / line : 0;
  const usTeam: TeamId = myTeam ?? 'A';
  const themTeam: TeamId = usTeam === 'A' ? 'B' : 'A';
  const meName = classMatch ? `${TEAM_NAMES[usTeam]}${myTeam ? ` (${W.myTeam})` : ''}` : (hero?.name ?? W.me);
  const foeName = classMatch ? TEAM_NAMES[themTeam] : `${foeHero?.name ?? W.bot} (máy)`;
  const colors = { me: TEAM_COLOR[usTeam], foe: TEAM_COLOR[themTeam] };

  // ---- the intro (alone, a fresh match only)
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

  // ---- the reveal: what the answer did (from the server's state)
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.tug ?? tug;
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : after.lastPull === 'me' || after.lastPull === 'both' ? 'hit' : 'miss';
  const terms = { hit: W.hit, miss: W.miss, timeout: W.timeout };
  const streakNow = p.feedback ? p.feedback.state.combo : p.state.combo;
  const mark = p.feedback ? streakMarkReached(p.before?.combo ?? 0, p.feedback.state.combo) : null;
  const revealText = !p.feedback
    ? null
    : classMatch
      ? `${kind === 'hit' ? `Em vừa kéo giúp ${myTeam ? TEAM_NAMES[myTeam] : 'đội em'} một nấc. ` : 'Dây không bị kéo ngược vì em. '}${board ? stop(classRopeText(board, myTeam)) : ''}`
      : tugRevealLine(kind, after);
  const lastOne = !classMatch && !!p.feedback && (!!after.winner || p.feedback.state.phase === 'result' || answered >= p.total);

  // A pull alone: on the reveal, from the server's lastPull.
  const soloPull: Pull | null =
    !classMatch && p.feedback && after.lastPull !== 'none'
      ? { n: answered, by: after.lastPull === 'me' ? 'me' : after.lastPull === 'bot' ? 'foe' : 'both', strong: !!after.winner || (mark !== null && after.lastPull !== 'bot') }
      : null;
  // A pull in a class match: the class's rope moved (toward us or toward them).
  const [seen, setSeen] = useState({ lean, n: 0, by: null as Pull['by'] | null });
  if (classMatch && seen.lean !== lean) setSeen({ lean, n: seen.n + 1, by: lean > seen.lean ? 'me' : 'foe' });
  const classPull: Pull | null = classMatch && seen.by ? { n: 100_000 + seen.n, by: seen.by, strong: false } : null;
  const pull = classMatch ? classPull : soloPull;

  // ---- the end (alone): the slow last pull, the big word, then the result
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
      play(endingKind === 'win' ? 'victory' : endingKind === 'lose' ? 'defeat' : 'skill');
    }, KO_SLOW_MS);
    const b = setTimeout(() => onContinue.current(), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [endingKind]);

  const endPull: Pull | null = ending && !ending.down ? { n: answered + 10_000, by: ending.kind === 'win' ? 'me' : ending.kind === 'lose' ? 'foe' : 'both', strong: ending.kind !== 'draw' } : null;
  const act = ending ? endPull : pull;
  const pullOn = usePullShown(act?.n ?? null);
  const actN = act?.n ?? null;
  const actStrong = !!act?.strong;
  useEffect(() => {
    if (actN === null) return;
    play(actStrong ? 'heavy' : 'hit');
  }, [actN, actStrong]);

  let poses: Record<'me' | 'foe', TugPose> = act && pullOn ? pullPoses(act) : { me: 'idle', foe: 'idle' };
  if (ending?.down) poses = ending.kind === 'win' ? { me: 'win', foe: 'lose' } : ending.kind === 'lose' ? { me: 'lose', foe: 'win' } : { me: 'idle', foe: 'idle' };
  if (classMatch && board && Math.abs(board.rope) >= board.line && board.line > 0) poses = lean > 0 ? { me: 'win', foe: 'lose' } : { me: 'lose', foe: 'win' };

  // ---- the next question comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused && !(!classMatch && tug.winner);
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, tug.answered]);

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
    if (lastOne) {
      const win = after.winner === 'me' || (!after.winner && after.rope > 0);
      const lose = after.winner === 'bot' || (!after.winner && after.rope < 0);
      setEnding({ kind: win ? 'win' : lose ? 'lose' : 'draw', down: false });
    } else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(TUG_THEME, !p.halted);

  // ---- where everyone stands: above the question card
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  const reserve = (panelH || size.h - STAGE_MIN) + 18;
  const floorY = Math.round(Math.max(HUD_ROOM + 96, Math.min(size.h * 0.74, size.h - reserve)));
  const loserX = ending?.kind === 'win' ? 0.68 : 0.32;
  const zoom = ending?.down && ending.kind !== 'draw' ? { scale: 1.08, x: loserX * 100, y: (floorY / size.h) * 100 } : null;
  const layers = useMemo(() => tugNearLayers(), []);

  const screen = introOn ? (intro === 0 ? 'matching' : intro === 1 ? 'found' : 'countdown') : ending ? 'ko' : step;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = intro >= 2 && introOn ? { index: intro - 2, label: COUNTDOWN_BEATS[intro - 2] } : null;

  // ---- the HUD's numbers
  const us = board?.teams.find((t) => t.team === usTeam);
  const them = board?.teams.find((t) => t.team === themTeam);
  const score = classMatch ? `${us ? meanText(us.mean) : '–'} – ${them ? meanText(them.mean) : '–'}` : `${tug.me} – ${tug.bot}`;
  const scoreLabel = classMatch ? 'TB đúng' : 'Lần kéo';
  const ropeLine = classMatch ? (board ? classRopeText(board, myTeam) : 'Dây đang ở giữa') : ropeText(tug.rope, line, 'em', 'máy');
  const scoreSpoken = classMatch ? `${meName} trung bình ${us ? meanText(us.mean) : 'chưa có'} câu đúng mỗi bạn, ${foeName} ${them ? meanText(them.mean) : 'chưa có'}` : `Em kéo được ${tug.me} lần, máy ${tug.bot} lần`;

  return (
    <GameFrame
      bg="bg-[#4f8a33]"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="tg" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="tg" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + TUG_SCENE_CSS + TUG_PULLER_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-tug-fight data-kit-screen={screen} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined} data-rope={classMatch ? (board?.rope ?? 0) : tug.rope} data-line={line}>
        <ParallaxScene
          layers={layers}
          sky={TUG_SKY}
          skyArt={<TugVietnamSky still={fx.level !== 'full'} />}
          fx={fx.level}
          shakeKey={act?.strong && fx.level === 'full' ? act.n : 0}
          zoom={zoom}
          leafColors={TUG_LEAVES}
          ground={{ px: floorY - 6, share: TUG_GROUND, floor: TUG_FLOOR }}
          stage={
            <TugField
              width={size.w}
              height={size.h}
              floorY={floorY}
              topY={HUD_ROOM}
              me={p.heroId}
              foe={p.foeId}
              lean={lean}
              poses={poses}
              poseKeys={{ me: act?.n, foe: act?.n }}
              streak={streakLook(streakNow)}
              act={act && pullOn ? act : null}
              fx={fx.level}
              foeShadow={intro === 0}
              colors={colors}
              slow={!!ending && !ending.down}
            />
          }
        >
          {act?.strong && fx.level === 'full' && <div key={act.n} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
          <div className="absolute inset-0 flex flex-col">
            {/* The HUD: leave, the question number, the guide and the sound on top; the names, the pulls and the rope under them */}
            <div className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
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
              <div className="mx-auto mt-1.5 max-w-3xl">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm" data-tug-name="me">
                      {meName}
                    </span>
                  </span>
                  <div className="flex shrink-0 flex-col items-center rounded-2xl bg-slate-950/80 px-2.5 py-1 text-amber-200 ring-2 ring-amber-300/70" role="status" aria-label={scoreSpoken} data-tug-score>
                    <span className="text-[10px] font-black uppercase leading-none tracking-wider">{scoreLabel}</span>
                    <span className="text-lg font-black leading-none tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
                      {score}
                    </span>
                  </div>
                  <span className="min-w-0 flex-1 truncate text-right">
                    <span className="rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm" data-tug-name="foe">
                      {foeName}
                    </span>
                  </span>
                </div>
                <RopeMeter lean={lean} line={line} colors={colors} spoken={ropeLine} />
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
                  <WaitNote>{W.waitNext}</WaitNote>
                ) : null}
              </div>
            )}

            {showPanel && p.question && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-tug-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={HOLDING} /> : null}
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
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-tug-next>
                        {step === 'reveal' ? `Chuỗi: ${streakNow}` : nextMarkText(streakNow)}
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
            // Under the pullers (the kit's card sits at 16 % of this box), so both of them show.
            <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top: floorY + 12 }}>
              <MatchingStatus found={intro === 1} foeName={foeName} />
            </div>
          )}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {ending?.down && <TugEndWord kind={ending.kind} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

/** The rope in one bar: our win line on the left, theirs on the right, the ribbon between. */
function RopeMeter({ lean, line, colors, spoken }: { lean: number; line: number; colors: { me: string; foe: string }; spoken: string }) {
  const at = 50 - Math.max(-1, Math.min(1, lean)) * 50;
  const lo = 0 - line;
  const ticks = line > 1 && line <= 20 ? Array.from({ length: line * 2 - 1 }, (_, i) => ((i + 1) / (line * 2)) * 100) : [];
  return (
    <div className="relative mt-1.5 h-4 rounded-full bg-amber-100 ring-2 ring-slate-950/80" role="meter" aria-label={spoken} aria-valuemin={lo} aria-valuemax={line} aria-valuenow={Math.round(lean * line * 10) / 10} data-rope-meter>
      <span className="absolute inset-y-0 left-0 w-2 rounded-l-full" style={{ background: colors.me }} aria-hidden />
      <span className="absolute inset-y-0 right-0 w-2 rounded-r-full" style={{ background: colors.foe }} aria-hidden />
      {ticks.map((t) => (
        <span key={t} className={`absolute top-1/2 w-px -translate-y-1/2 ${Math.abs(t - 50) < 0.01 ? 'h-4 bg-slate-900' : 'h-1.5 bg-slate-500'}`} style={{ left: `${t}%` }} aria-hidden />
      ))}
      <span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 ring-2 ring-white transition-[left] duration-700 ease-out motion-reduce:transition-none" style={{ left: `${at}%` }} aria-hidden data-rope-knot />
    </div>
  );
}

/** The end's big word (like the fight's K.O.): "THẮNG!", "MÁY THẮNG", "HÒA". */
function TugEndWord({ kind }: { kind: EndKind }) {
  const text = TUG_END[kind];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-2" data-screen="ko" role="status" aria-live="assertive">
      <span
        className={`kf-ko text-center font-black italic leading-none tracking-tight [paint-order:stroke] [-webkit-text-stroke:10px_#450a0a] ${kind === 'win' ? 'text-8xl sm:text-[10rem]' : 'text-6xl sm:text-8xl'}`}
        style={{ fontFamily: 'var(--font-display)', color: kind === 'win' ? '#fde047' : kind === 'lose' ? '#fdba74' : '#e2e8f0', textShadow: '0 8px 0 #7f1d1d' }}
        data-ko={text}
        data-tug-end={kind}
      >
        {text}
      </span>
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
