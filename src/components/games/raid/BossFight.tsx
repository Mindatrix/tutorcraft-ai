'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { NO_RAID, RAID_ROUNDS, raidRound, type AnswerReveal, type BattleState, type PublicQuestion, type RaidBoard, type RaidPhase } from '../../../engine';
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
import FightStage, { StrongFlash, fighterSpots, type FightAct } from '../kit/fight/FightStage';
import { CornerButtons, HpBar, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat, KoOverlay, MatchingStatus } from '../kit/fight/FlowOverlays';
import type { FighterPose } from '../kit/fight/Fighter';
import { useActPoses, useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { heroById, type HeroId } from '../kit/fight/heroes/heroData';
import { BOSS_FIGURE_CSS, bossLook } from './bossFigure';
import { BOSS_THEME } from './bossMusic';
import { BOSS_HERO_SPREAD, BOSS_VN_SKY, BossVietnamSky, STORM_CSS, STORM_FLOOR, STORM_GROUND, STORM_LEAVES, bossNearLayers } from './stormScene';
import { RAID_WORDS as W, ROUND_WORDS, nextHitText, raidRevealLine } from './raidWords';

// Đại chiến Boss on the game kit (owner, 11/12/2026, step 3A). The same rules, the same server, the
// same answers: only the look and the flow change.
//  - Alone, a fresh match: "Đang tìm đối thủ" → Bông Sấm found → "Chuẩn bị, 3, 2, 1" → the fight.
//  - The fight: the storm hill (5 parallax layers), the student's character (one of the four) on the
//    left, Bông Sấm on the right, the two bars on top (Bông Sấm's bar is the current round's share of
//    its HP: 3 rounds = its 3 forms), the question card at the bottom. The next question comes by
//    itself (the server serves it and starts its clock then, as the old "Chạm để đánh" did).
//  - A right answer: the character's blow, the damage, sparks; a streak mark (3, 5, 8, 15), a new
//    round or the last blow is a strong one (shake, flash, its sound). A wrong answer or a time-out:
//    Bông Sấm only gloats, nothing is lost (the rules: no player HP).
//  - Between two rounds a short banner ("HIỆP 2"), the streak goes on.
//  - The last answer: the slow last blow, Bông Sấm falls, "K.O." (or "HẾT CÂU" when the questions ran
//    out first), then the result (BattleArena: BossResult).
// Every number shown comes from the server's state (state.raid; a class match: the room's board).
// Cả lớp: no intro and no K.O. here (the class's clock runs the match), the Boss is the room's.

const FOUND_AT = 1500;
const FOUND_MS = 1000;
/** The next question comes by itself this long after the scene shows (the blow plays first). */
const AUTO_CAST_MS = 700;
const ROUND_MS = 1700;
/** Room kept for the HUD on top (px). */
const HUD_ROOM = 104;
/** The question card never takes more than this (the stage keeps the rest). */
const STAGE_MIN = 200;

/** Intro steps: 0 looking, 1 found, 2..5 the countdown's beats, 6 the fight. */
const INTRO_DONE = 2 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? FOUND_AT : s === 1 ? FOUND_MS : BEAT_MS);
/** A line ends with one stop ("…15!" stays, never "…15!."). */
const stop = (t: string) => (/[.!?…]$/.test(t) ? t : `${t}.`);

export interface BossFightProps {
  heroId: HeroId;
  /** What the student sees now (the reveal: the state after the answer). */
  state: BattleState;
  /** The state before the answer being revealed (the streak mark, the round change). */
  before: BattleState | null;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
  /** Tap flow (the server waits for the next-question call). false: an older session, steps move on by themselves. */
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
  board?: RaidBoard | null;
}

interface Ending {
  kind: 'ko' | 'out';
  /** After the slow last blow: Bông Sấm is down (or gloats), the big word shows. */
  down: boolean;
}

/** Bông Sấm's bar: the round's share of its HP (empty while the next round is not announced yet). */
function roundBar(hp: number, maxHp: number, shown: number) {
  const r = raidRound(hp, maxHp);
  return r.round > shown ? { round: shown, hp: 0, max: r.max } : r;
}

export default function BossFight(p: BossFightProps) {
  const classMatch = !!p.classMatch;
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('boss_raid', !classMatch);
  const board = classMatch ? (p.board ?? null) : null;
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const hero = heroById(p.heroId);

  const raid = p.state.raid ?? NO_RAID;
  const prev = p.before?.raid ?? raid;
  const maxHp = classMatch ? (board?.maxHp ?? 0) : raid.maxHp;
  const hp = classMatch ? (board?.hp ?? 0) : raid.hp;
  const down = classMatch ? !!board?.down : raid.down;
  const nowRound = raidRound(hp, maxHp).round;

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

  // ---- the rounds: announced on the scene (alone) or as the class's Boss loses HP
  const [announced, setAnnounced] = useState<number>(nowRound);
  const [banner, setBanner] = useState<RaidPhase | null>(null);
  if ((step === 'scene' || classMatch) && nowRound > announced && !down) {
    setAnnounced(nowRound);
    setBanner(nowRound);
  }
  useEffect(() => {
    if (!banner) return;
    play('skill');
    const t = setTimeout(() => setBanner(null), ROUND_MS);
    return () => clearTimeout(t);
  }, [banner]);
  const bar = roundBar(hp, maxHp, announced);
  const form = Math.min(RAID_ROUNDS, Math.max(1, announced)) as RaidPhase;

  // ---- the reveal: what the answer did (from the server's state)
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const after = p.feedback?.state.raid ?? raid;
  const tooFast = !!p.feedback && after.lastTooFast;
  const kind: RevealKind = !p.feedback || !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : after.lastHit > 0 || tooFast ? 'hit' : 'miss';
  const terms = { hit: tooFast ? W.tooFast : W.hit, miss: W.miss, timeout: W.timeout };
  const revealText = !p.feedback
    ? null
    : classMatch
      ? `${tooFast ? W.tooFastLine : kind === 'hit' ? `Em vừa đánh ${after.lastHit} vào Hổ Ba Mươi của cả lớp.` : 'Không sao, em không bị trừ gì.'} ${board ? `Hổ Ba Mươi còn ${board.hp}/${board.maxHp} máu.` : ''} ${stop(nextHitText(after.streak))}`
      : `${raidRevealLine(kind, after)}${after.down ? '' : ` ${stop(nextHitText(after.streak))}`}`;
  const mark = p.feedback ? streakMarkReached(prev.streak, after.streak) : null;
  const roundTurn = !classMatch && !!p.feedback && raidRound(after.hp, after.maxHp).round > raidRound(prev.hp, prev.maxHp).round;
  const blow: FightAct | null = p.feedback && after.lastHit > 0 ? { n: answered, target: 'foe', amount: after.lastHit, strong: mark !== null || roundTurn || after.down, ko: after.down } : null;
  const lastOne = !classMatch && !!p.feedback && (after.down || p.feedback.state.phase === 'result' || answered >= p.total);

  // ---- the end (alone): the slow last blow, the fall, "K.O.", then the result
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
      play(endingKind === 'ko' ? 'victory' : 'skill');
    }, KO_SLOW_MS);
    const b = setTimeout(() => onContinue.current(), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [endingKind]);

  const act: FightAct | null = ending ? (ending.kind === 'ko' && blow ? { ...blow, n: blow.n + 10_000, strong: true, ko: true } : null) : blow;
  useEffect(() => {
    if (act?.strong) play('heavy');
  }, [act?.n, act?.strong]);
  const actPoses = useActPoses(act);
  let poses: Record<'me' | 'foe', FighterPose> = actPoses;
  if (step === 'reveal' && !blow && !ending) poses = tooFast ? { me: 'attack', foe: 'idle' } : { me: 'idle', foe: 'win' };
  if (banner) poses = { me: 'idle', foe: 'attack' };
  if (ending?.down) poses = ending.kind === 'ko' ? { me: 'win', foe: 'fall' } : { me: 'idle', foe: 'win' };
  if (classMatch && down) poses = { me: 'win', foe: 'fall' };

  // ---- the next question comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !banner && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused && !down;
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, raid.answered]);

  // ---- Tốc độ trả lời (01/01/2027): the answer tapped shows at once (as Leo núi, G05), before the server's verdict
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
    if (lastOne) setEnding({ kind: after.down ? 'ko' : 'out', down: false });
    else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(BOSS_THEME, !p.halted);

  // ---- where everyone stands: above the question card
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  // Before the first question, the card's room is kept already: the two of them never jump.
  const reserve = (panelH || size.h - STAGE_MIN) + 18;
  const floorY = Math.round(Math.max(HUD_ROOM + 96, Math.min(size.h * 0.74, size.h - reserve)));
  const spots = fighterSpots(size.w, floorY, HUD_ROOM, BOSS_HERO_SPREAD);
  const zoom = ending?.down && ending.kind === 'ko' ? { scale: 1.1, x: (spots.foe.x / size.w) * 100, y: (floorY / size.h) * 100 } : null;
  const layers = useMemo(() => bossNearLayers(), []);

  const streakNow = p.feedback ? after.streak : raid.streak;
  const screen = introOn ? (intro === 0 ? 'matching' : intro === 1 ? 'found' : 'countdown') : ending ? 'ko' : banner ? 'round' : step;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = intro >= 2 && introOn ? { index: intro - 2, label: COUNTDOWN_BEATS[intro - 2] } : null;
  const heroName = hero?.name ?? 'Em';

  return (
    <GameFrame
      bg="bg-[#3b2f5c]"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="rd" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={classMatch ? W.leaveClass : W.leaveSolo} idPrefix="rd" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + BOSS_FIGURE_CSS + STORM_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-boss-fight data-kit-screen={screen} data-round={announced} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined}>
        <ParallaxScene
          layers={layers}
          sky={BOSS_VN_SKY}
          skyArt={<BossVietnamSky still={fx.level !== 'full'} />}
          fx={fx.level}
          shakeKey={act?.strong && fx.level === 'full' ? act.n : 0}
          zoom={zoom}
          leafColors={STORM_LEAVES}
          ground={{ px: floorY - 6, share: STORM_GROUND, floor: STORM_FLOOR }}
          stage={
            <FightStage
              width={size.w}
              height={size.h}
              floorY={floorY}
              topY={HUD_ROOM}
              me={p.heroId}
              foe={bossLook(form)}
              poses={poses}
              poseKeys={{ me: act?.n, foe: banner ? -announced : act?.n }}
              streak={streakLook(streakNow)}
              act={act}
              fx={fx.level}
              foeShadow={intro === 0}
              slow={!!ending && !ending.down}
              heroSpread={BOSS_HERO_SPREAD}
            />
          }
        >
          <StrongFlash act={act} fx={fx.level} />
          <div className="absolute inset-0 flex flex-col">
            {/* The HUD: leave, the question number, the guide and the sound on top; the two bars and the round under them */}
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
              <div className="mx-auto mt-1.5 flex max-w-3xl items-center gap-2.5 sm:gap-4">
                <HpBar name={heroName} hp={1} max={1} side="me" tone="bg-emerald-400" />
                <div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-slate-950/80 text-amber-200 ring-2 ring-amber-300/70 sm:h-14 sm:w-16" role="status" aria-label={ROUND_WORDS.chipSpoken(announced)} data-round-chip={announced}>
                  <span className="text-[10px] font-black uppercase leading-none tracking-wider">Hiệp</span>
                  <span className="text-xl font-black leading-none tabular-nums sm:text-2xl" style={{ fontFamily: 'var(--font-display)' }}>
                    {announced}/{RAID_ROUNDS}
                  </span>
                </div>
                <HpBar name={W.boss} hp={bar.hp} max={Math.max(1, bar.max)} side="foe" tone={form === 1 ? 'bg-violet-300' : form === 2 ? 'bg-pink-300' : 'bg-amber-300'} />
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
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-boss-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} missIcon={CALM} /> : null}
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
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-raid-next>
                        {step === 'reveal' ? `${W.streak}: ${streakNow}` : nextHitText(streakNow)}
                      </p>
                    }
                    pending={p.pending}
                    blurred={p.blurred}
                    reveal={step === 'reveal' ? (p.feedback?.reveal ?? null) : null}
                    onAnswer={answer}
                    picked={pickedNow}
                    onPair={p.onPair}
                    strikeMode={strike.on}
                    onStrikeMode={strike.setMode}
                    struck={strike.struck}
                    onStrike={strike.toggle}
                    marked={p.reviewMarks.includes(p.question.index)}
                    onToggleMark={() => p.onToggleReview(p.question!.index)}
                    onCharge={p.onCharge}
                    onAdvance={p.onAdvance}
                  />
                </QuestionStep>
                {step === 'reveal' && (
                  <StepFooter
                    mark={{ marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) }}
                    ctaRef={cta}
                    onContinue={p.tapFlow ? advance : null}
                    label={lastOne ? (after.down ? 'Ra đòn cuối' : 'Xem kết quả') : W.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && <StreakBadge streak={streakNow} markKey={streakNow} />}
          {intro <= 1 && <MatchingStatus found={intro === 1} foeName={W.boss} />}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {banner && <RoundBanner round={banner} streak={streakNow} top={floorY + 14} />}
          {ending?.down && <KoOverlay ending={ending.kind} result={ending.kind === 'ko' ? 'won' : 'lost'} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

/** The short screen between two rounds: "HIỆP 2", Bông Sấm's mood, the streak kept. */
function RoundBanner({ round, streak, top }: { round: RaidPhase; streak: number; top: number }) {
  const w = ROUND_WORDS.banner[round];
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4" style={{ top }} data-screen="round" data-round-banner={round} role="status" aria-live="assertive">
      <div className="kf-pop rounded-3xl bg-slate-950/85 px-6 py-3 text-center text-white shadow-2xl ring-2 ring-amber-300/80">
        <p className="text-5xl font-black italic leading-none text-amber-200 sm:text-6xl" style={{ fontFamily: 'var(--font-display)' }}>
          {w.title}
        </p>
        <p className="mt-1.5 text-base font-bold">{w.line}</p>
        <p className="text-sm font-semibold text-sky-200">{ROUND_WORDS.keep(streak)}</p>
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
