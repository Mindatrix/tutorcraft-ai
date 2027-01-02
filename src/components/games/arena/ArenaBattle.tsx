'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { ARENA_ROUNDS, arenaResult, arenaStart, type ArenaState } from '../../../engine/arena';
import type { AnswerReveal, BattleState, PublicQuestion } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS, KO_HOLD_MS, KO_SLOW_MS, streakLook, streakMarkReached } from '../../../engine/gameKit';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { useSize } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, questionNumber } from '../kit/GameFrame';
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
import { HEROES, heroById, type HeroId } from '../kit/fight/heroes/heroData';
import { ARENA_FLOOR, ARENA_GROUND, ARENA_LEAVES, ARENA_SKY, ArenaSun, arenaLayers } from './arenaScene';
import { ARENA_THEME } from './arenaMusic';
import { arenaHitWord } from './arenaFlow';
import { ARENA_PLAY_WORDS as P, ARENA_WORDS as W } from './arenaWords';

// Võ Đài Từ Vựng in a real session (PR 3): the same scene as the kit demo (ArenaFight), but every
// number comes from the server (state.arena, src/engine/arena.ts through battleState) and the
// questions are the lesson's own. The flow follows BossFight:
//  - a fresh match: "Đang tìm đối thủ" → the foe found → "Chuẩn bị, 3, 2, 1" → the fight;
//  - the next question comes by itself (the server serves it and starts its clock then);
//  - a right answer: the student's blow; a wrong answer or a time-out: the foe's blow (the
//    student's bar goes down, nothing else is lost: the score is the lesson's usual one);
//  - a round won or lost: "HIỆP n" between two rounds, the streak goes on;
//  - the last answer: the slow last blow, "K.O." (or "HẾT CÂU" / "HÒA"), then the result.

const FOUND_AT = 1500;
const FOUND_MS = 1000;
const AUTO_CAST_MS = 700;
const ROUND_MS = 1700;
const HUD_ROOM = 104;
const STAGE_MIN = 200;
const INTRO_DONE = 2 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? FOUND_AT : s === 1 ? FOUND_MS : BEAT_MS);

/** The foe: the first of the four heroes that is not the student's own. */
export function arenaFoeOf(heroId: string): HeroId {
  return (HEROES.find((h) => h.id !== heroId) ?? HEROES[0]).id;
}

/** What one revealed answer did, from the server's arena state. */
export function arenaRevealKind(timedOut: boolean, a: Pick<ArenaState, 'lastRight'>): RevealKind {
  if (timedOut) return 'timeout';
  return a.lastRight ? 'hit' : 'miss';
}

export interface ArenaBattleProps {
  heroId: HeroId;
  state: BattleState;
  before: BattleState | null;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  total: number;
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
  netError: string | null;
  onRetry?: () => void;
  halted: string | null;
  muted: boolean;
  onToggleMute: () => void;
  music: boolean;
  onToggleMusic: () => void;
  onLeave: () => void;
  /**
   * A 1-1 room (PR 4): no intro (the room counts down), no end word guessed on the device (the
   * outcome is the server's, on the room's result screen), a wrong answer costs nothing.
   */
  room?: { foeName: string; foeIsBot: boolean };
  /** Lines under the scene (the room: names, time left). */
  subtitles?: ReactNode;
}

interface Ending {
  kind: 'ko' | 'out';
  down: boolean;
}

export default function ArenaBattle(p: ArenaBattleProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('word_arena', !p.room);
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const hero = heroById(p.heroId);
  const foe = heroById(arenaFoeOf(p.heroId));
  const foeName = p.room ? p.room.foeName : W.foe(foe?.name ?? 'Đối thủ');

  const arena = p.state.arena ?? arenaStart(p.total);
  const prev = p.before?.arena ?? arena;
  const after = p.feedback?.state.arena ?? arena;

  // ---- the intro (a fresh match only)
  const [intro, setIntro] = useState(() => (!p.room && p.state.answers.length === 0 && !p.feedback ? 0 : INTRO_DONE));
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

  // ---- the rounds: "HIỆP n" on the scene, once the round's last blow was seen
  const [announced, setAnnounced] = useState<number>(arena.round);
  const [banner, setBanner] = useState<number | null>(null);
  if (step === 'scene' && arena.round > announced && !arena.ending) {
    setAnnounced(arena.round);
    setBanner(arena.round);
  }
  useEffect(() => {
    if (!banner) return;
    play('skill');
    const t = setTimeout(() => setBanner(null), ROUND_MS);
    return () => clearTimeout(t);
  }, [banner]);

  // ---- the reveal
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const timedOut = !!last && last.chosenIdx === -1;
  const kind = arenaRevealKind(timedOut, after);
  const tooFast = !!p.feedback && after.lastRight === true && !after.lastHit;
  const terms = { hit: tooFast ? P.tooFast : P.hit, miss: P.miss, timeout: P.timeout };
  const revealText = !p.feedback ? null : p.room && kind !== 'hit' ? P.roomMiss(kind, p.room.foeIsBot) : P.line(kind, after, tooFast);
  const hit = p.feedback ? after.lastHit : null;
  const mark = p.feedback ? streakMarkReached(prev.streak, after.streak) : null;
  const blow: FightAct | null = hit ? { n: answered, target: hit.target, amount: hit.amount, strong: hit.strong || mark !== null, ko: hit.ko } : null;
  const lastOne = !!p.feedback && (!!after.ending || p.feedback.state.phase === 'result' || answered >= p.total);
  const result = arenaResult(after);

  // ---- the end: the slow last blow, the fall, "K.O.", then the result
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
  if (step === 'reveal' && !blow && !ending) poses = tooFast ? { me: 'attack', foe: 'idle' } : { me: 'idle', foe: 'idle' };
  if (banner) poses = { me: 'idle', foe: 'idle' };
  if (ending?.down) poses = result === 'won' ? { me: 'win', foe: 'fall' } : result === 'lost' ? { me: 'fall', foe: 'win' } : { me: 'idle', foe: 'idle' };

  // ---- the next question comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !banner && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused && !arena.ending;
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, arena.answered]);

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
    if (lastOne && !p.room) setEnding({ kind: after.ending === 'ko' ? 'ko' : 'out', down: false });
    else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(ARENA_THEME, !p.halted);

  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  const reserve = (panelH || size.h - STAGE_MIN) + 18;
  const floorY = Math.round(Math.max(HUD_ROOM + 96, Math.min(size.h * 0.74, size.h - reserve)));
  const spots = fighterSpots(size.w, floorY, HUD_ROOM);
  const zoomAt = result === 'lost' ? spots.me : spots.foe;
  const zoom = ending?.down && ending.kind === 'ko' ? { scale: 1.1, x: (zoomAt.x / size.w) * 100, y: (floorY / size.h) * 100 } : null;
  const layers = useMemo(() => arenaLayers(), []);

  // The bars: during the reveal, the blow just played; on the scene before "HIỆP n", the round's end.
  const shown = p.feedback ? after : arena;
  const hpNow = banner ? { me: 100, foe: 100 } : shown.hp;
  const streakNow = shown.streak;
  const screen = introOn ? (intro === 0 ? 'matching' : intro === 1 ? 'found' : 'countdown') : ending ? 'ko' : banner ? 'round' : step;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = intro >= 2 && introOn ? { index: intro - 2, label: COUNTDOWN_BEATS[intro - 2] } : null;
  const koWord = act?.ko ? arenaHitWord(act.target === 'foe' ? p.heroId : (foe?.id ?? ''), act) : null;

  return (
    <GameFrame
      bg="bg-[#3b2a6b]"
      label={`${W.title}, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.title}`} guide={dialogs.guide} idPrefix="wa" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={p.room ? P.roomLeave : P.leaveBody} idPrefix="wa" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-arena-battle data-kit-screen={screen} data-round={announced} data-fx={fx.level}>
        <ParallaxScene
          layers={layers}
          sky={ARENA_SKY}
          skyArt={<ArenaSun />}
          fx={fx.level}
          shakeKey={act?.strong && fx.level === 'full' ? act.n : 0}
          zoom={zoom}
          leafColors={ARENA_LEAVES}
          ground={{ px: floorY - 6, share: ARENA_GROUND, floor: ARENA_FLOOR }}
          stage={
            <FightStage
              width={size.w}
              height={size.h}
              floorY={floorY}
              topY={HUD_ROOM}
              me={p.heroId}
              foe={foe?.id ?? arenaFoeOf(p.heroId)}
              poses={poses}
              poseKeys={{ me: act?.n, foe: act?.n }}
              streak={streakLook(streakNow)}
              act={act}
              fx={fx.level}
              foeShadow={intro === 0}
              slow={!!ending && !ending.down}
            />
          }
        >
          <StrongFlash act={act} fx={fx.level} />
          <div className="absolute inset-0 flex flex-col">
            <div className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-4 focus-visible:ring-amber-300" aria-label="Thoát">
                  <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Thoát</span>
                </button>
                <div className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-slate-950/70 px-2.5 text-sm font-black tabular-nums text-white ring-1 ring-white/20">
                  Câu {questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, p.total)}/{p.total}
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <button type="button" onClick={() => dialogs.setGuideOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/55 text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/80 focus-visible:ring-4 focus-visible:ring-amber-300" aria-label={`Cách chơi ${W.title}`}>
                    <CircleHelp className="h-4 w-4" aria-hidden />
                  </button>
                  <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} />
                </div>
              </div>
              <div className="mx-auto mt-1.5 flex max-w-3xl items-center gap-2.5 sm:gap-4">
                <HpBar name={hero?.name ?? 'Em'} hp={hpNow.me} max={100} side="me" tone="bg-emerald-400" />
                <div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-slate-950/80 text-amber-200 ring-2 ring-amber-300/70 sm:h-14 sm:w-16" role="status" aria-label={P.roundsSpoken(announced, shown.roundsWon.me, shown.roundsWon.foe)} data-arena-round={announced}>
                  <span className="text-[10px] font-black uppercase leading-none tracking-wider">Hiệp</span>
                  <span className="text-xl font-black leading-none tabular-nums sm:text-2xl" style={{ fontFamily: 'var(--font-display)' }}>
                    {Math.min(ARENA_ROUNDS, announced)}/{ARENA_ROUNDS}
                  </span>
                </div>
                <HpBar name={foeName} hp={hpNow.foe} max={100} side="foe" tone="bg-sky-400" />
              </div>
            </div>

            <div className="min-h-0 flex-1" />

            {step === 'scene' && !introOn && !ending && p.subtitles && !p.castError && <div className="relative z-10 px-3 pb-3 text-white sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">{p.subtitles}</div>}

            {step === 'scene' && !introOn && !ending && p.castError && (
              <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
                <AlertNote>{p.castError}</AlertNote>
                <TapButton ref={cta} onClick={p.onCast} disabled={p.casting || !!p.halted}>
                  Thử lại
                </TapButton>
              </div>
            )}

            {showPanel && p.question && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/85" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-arena-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} /> : null}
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
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-arena-next>
                        {P.streak}: {streakNow}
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
                    label={lastOne ? 'Xem kết quả' : P.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && <StreakBadge streak={streakNow} markKey={streakNow} />}
          {koWord && !ending?.down && (
            <div className="pointer-events-none absolute inset-x-0 top-[30%] z-20 text-center text-5xl font-black italic text-amber-200 drop-shadow-lg" aria-hidden>
              {koWord}
            </div>
          )}
          {intro <= 1 && <MatchingStatus found={intro === 1} foeName={foeName} />}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {banner && (
            <div className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4" style={{ top: floorY + 14 }} data-screen="round" data-round-banner={banner} role="status" aria-live="assertive">
              <div className="kf-pop rounded-3xl bg-slate-950/85 px-6 py-3 text-center text-white shadow-2xl ring-2 ring-amber-300/80">
                <p className="text-5xl font-black italic leading-none text-amber-200 sm:text-6xl" style={{ fontFamily: 'var(--font-display)' }}>
                  {W.round(banner)}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-sky-200">{P.keep(streakNow)}</p>
              </div>
            </div>
          )}
          {ending?.down && <KoOverlay ending={ending.kind} result={result ?? 'lost'} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}
