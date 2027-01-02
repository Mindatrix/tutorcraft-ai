'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { BANH_MI_QUESTIONS, BANH_MI_WIN_RIGHT, banhMiCustomers, banhMiPatience, banhMiPraise, banhMiStart, type BanhMiState } from '../../../engine/banhmi';
import type { AnswerReveal, BattleState, PublicQuestion } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS } from '../../../engine/gameKit';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { useSize } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, QuestionStep, StepFooter, TapButton, questionNumber } from '../kit/GameFrame';
import QuestionScreen from '../kit/QuestionScreen';
import { RevealBanner, type RevealKind } from '../kit/RevealBanner';
import { useBodyScrollLock, useGameDialogs, useGameKeys, useStepFocus, useStrike, type KitStep } from '../kit/useGameControls';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat } from '../kit/fight/FlowOverlays';
import { useElapsed, useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { HeroPortrait } from '../kit/fight/heroes';
import type { HeroId } from '../kit/fight/heroes/heroData';
import { CLOSING_MS, OPENING_MS, PRAISE_MS, isTrayQuestion, shopLook } from './banhMiFlow';
import { BANH_MI_CSS, BANH_MI_FLOOR, BANH_MI_GROUND, BANH_MI_SKY, BanhMiSun, Bread, Customer, ItemBadge, LanternGlow, PatienceBar, Steam, WaitingShape, banhMiLayers, type CustomerMood } from './banhMiScene';
import { BANH_MI_SFX, BANH_MI_THEME } from './banhMiMusic';
import { BANH_MI_CUSTOMER_NAMES, BANH_MI_PLAY_WORDS as P, BANH_MI_PRAISE, BANH_MI_WORDS as W } from './banhMiWords';

// Quán Bánh Mì Từ Vựng in a real session (PR 3): the same counter as the kit demo (BanhMiShop), but
// every number comes from the server (state.banhMi, src/engine/banhmi.ts through battleState) and the
// questions are the lesson's own (12, picked by the server). The flow:
//  - a fresh shift: "Mở quầy nào!" → "Chuẩn bị, 3, 2, 1" → the counter;
//  - the next item comes by itself (the server serves it and starts its clock then);
//  - a right answer: the item flies into the bread; a wrong answer or a time-out: the item stays
//    empty and the right answer shows; nothing else is lost;
//  - the 12th item: "HẾT CA!", the customers' praise (about 3 s, tap to skip), then the result.
// With prefers-reduced-motion only the states change: nothing moves.

const AUTO_CAST_MS = 700;
const STAGE_MIN = 210;
const INTRO_DONE = 1 + COUNTDOWN_BEATS.length;
const introMs = (s: number) => (s === 0 ? OPENING_MS : BEAT_MS);

/** What one revealed item did, from the server's shift. */
export function banhMiRevealKind(timedOut: boolean, b: Pick<BanhMiState, 'lastRight'>): RevealKind {
  if (timedOut) return 'timeout';
  return b.lastRight ? 'hit' : 'miss';
}

/**
 * The four trays of a multiple-choice item in the real game (PR 3b, G15): 16px words, each tray at
 * least 48px high, two columns that wrap long words instead of overflowing at 360px, and fixed colours
 * (dark brown on cream, white on emerald or rose) that keep ≥ 4.5:1 in light and dark mode alike.
 */
export function BanhMiTrays(p: {
  question: PublicQuestion;
  removed: readonly number[];
  timeLeft: number;
  streak: number;
  pending: boolean;
  reveal: AnswerReveal | null;
  onPick: (i: number) => void;
  /** Tốc độ trả lời (01/01/2027): the tray just tapped, lit at once until the server's verdict. */
  picked?: number | null;
}) {
  const options = p.question.options ?? [];
  const graded = p.reveal !== null;
  const right = graded ? p.reveal!.correctIdx : -1;
  const chosen = graded ? p.reveal!.chosenIdx : -1;
  return (
    <div className="rounded-3xl bg-[#fff7ed] p-3 text-[#1c1917] ring-4 ring-[#7c4a2a] sm:p-4" data-banh-mi-trays>
      <div className="flex items-center justify-between gap-2 text-base font-black text-[#7c2d12]">
        <span>{W.kind}</span>
        <span data-banh-mi-streak>
          {P.streak}: {p.streak}
        </span>
        <span className="tabular-nums" aria-label={W.seconds(Math.max(0, Math.ceil(p.timeLeft)))} data-banh-mi-clock>
          {W.seconds(graded ? 0 : Math.max(0, Math.ceil(p.timeLeft)))}
        </span>
      </div>
      <p className="mt-2 break-words text-center text-xl font-black leading-snug sm:text-2xl" data-banh-mi-word>
        {p.question.question}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label={W.kind}>
        {options.map((text, i) => {
          if (p.removed.includes(i)) return <span key={i} aria-hidden />;
          const isRight = graded && i === right;
          const isWrongPick = graded && i === chosen && !isRight;
          const tapped = !graded && p.picked === i;
          const tone = isRight ? 'bg-emerald-700 text-white ring-emerald-950' : isWrongPick ? 'bg-rose-700 text-white ring-rose-950' : tapped ? 'bg-[#fde68a] text-[#1c1917] ring-4 ring-[#7c2d12]' : 'bg-white text-[#1c1917] ring-[#c2410c]';
          return (
            <button
              key={`${p.question.index}-${i}`}
              type="button"
              disabled={p.pending || graded}
              onClick={() => p.onPick(i)}
              aria-label={`${W.trayLabel(i + 1)}: ${text}`}
              className={`flex min-h-12 min-w-0 items-center gap-2 rounded-2xl px-2.5 py-2 text-left text-base font-bold leading-snug ring-2 outline-none focus-visible:ring-4 focus-visible:ring-sky-700 disabled:cursor-default ${tone}`}
              data-tray={i}
              data-picked={tapped ? '' : undefined}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#7c2d12] text-base font-black text-white" aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0 break-words">{text}</span>
            </button>
          );
        })}
      </div>
      {p.pending && !graded && p.picked != null && (
        <p role="status" className="mt-2 text-center text-base font-bold text-[#7c2d12]" data-banh-mi-sending>
          {BANH_MI_SENDING}
        </p>
      )}
    </div>
  );
}

/** Tốc độ trả lời (01/01/2027): shown under the trays while the server grades the tapped one. */
export const BANH_MI_SENDING = 'Đang giao…';

export interface BanhMiBattleProps {
  heroId: HeroId;
  state: BattleState;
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
}

export default function BanhMiBattle(p: BanhMiBattleProps) {
  const answered = p.feedback?.state.answers.length ?? 0;
  const dialogs = useGameDialogs('banh_mi_shop');
  const step: KitStep = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const strike = useStrike(p.question?.index ?? -1);
  const fx = useFxLevel(true);
  const still = fx.level === 'still';

  const shift = p.state.banhMi ?? banhMiStart();
  const after = p.feedback?.state.banhMi ?? shift;
  const shown = p.feedback ? after : shift;
  const total = Math.min(BANH_MI_QUESTIONS, p.total || BANH_MI_QUESTIONS);

  // ---- the intro (a fresh shift only): "Mở quầy nào!", then 3-2-1
  const [intro, setIntro] = useState(() => (p.state.answers.length === 0 && !p.feedback ? 0 : INTRO_DONE));
  const introOn = intro < INTRO_DONE;
  const paused = dialogs.open;
  useEffect(() => {
    if (!introOn || paused) return;
    if (intro >= 1) play(BANH_MI_SFX.tick);
    const t = setTimeout(() => {
      if (intro + 1 === INTRO_DONE) play(BANH_MI_SFX.go);
      setIntro(intro + 1);
    }, introMs(intro));
    return () => clearTimeout(t);
  }, [intro, introOn, paused]);

  // ---- the reveal
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const timedOut = !!last && last.chosenIdx === -1;
  const kind = banhMiRevealKind(timedOut, after);
  const right = !!p.feedback && after.lastRight === true;
  const terms = { hit: P.hit, miss: P.miss, timeout: P.timeout };
  const revealText = !p.feedback ? null : P.line(right, timedOut, after.items.length, total);
  const lastOne = !!p.feedback && (!!after.ending || p.feedback.state.phase === 'result' || answered >= total);
  useEffect(() => {
    if (!p.feedback) return;
    play(right ? BANH_MI_SFX.right : BANH_MI_SFX.miss);
    if (after.items.length % 3 === 0) {
      const t = setTimeout(() => play(BANH_MI_SFX.served), 380);
      return () => clearTimeout(t);
    }
  }, [answered]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the end: "HẾT CA!", then the customers' praise, then the result (onContinue)
  const [ending, setEnding] = useState<'closing' | 'praise' | null>(null);
  const onContinue = useRef(p.onContinue);
  useEffect(() => {
    onContinue.current = p.onContinue;
  });
  useEffect(() => {
    if (ending === 'closing') {
      const a = setTimeout(() => play(after.ending === 'won' ? BANH_MI_SFX.won : BANH_MI_SFX.over), 300);
      const b = setTimeout(() => setEnding('praise'), CLOSING_MS);
      return () => {
        clearTimeout(a);
        clearTimeout(b);
      };
    }
    if (ending === 'praise') {
      const t = setTimeout(() => onContinue.current(), PRAISE_MS);
      return () => clearTimeout(t);
    }
  }, [ending]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the next item comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused && !shift.ending;
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, shift.items.length]);

  // ---- Tốc độ trả lời (01/01/2027): the tray tapped shows at once, before the server's verdict
  const [picked, setPicked] = useState<{ q: number; i: number } | null>(null);
  const pickedNow = picked && p.question && picked.q === p.question.index && !p.feedback ? picked.i : null;
  const answer = (a: AnswerPayload) => {
    if (p.question && !p.pending && !p.feedback && typeof a.chosenIdx === 'number' && a.chosenIdx >= 0) setPicked({ q: p.question.index, i: a.chosenIdx });
    p.onAnswer(a);
  };

  const { cta, questionBox, ready } = useStepFocus(step, answered);
  const advance = () => {
    if (!p.tapFlow || !ready() || ending) return;
    if (step !== 'reveal') return;
    if (lastOne) setEnding('closing');
    else p.onContinue();
  };
  const tapScene = () => {
    if (canCast || (step === 'scene' && p.castError && !p.casting)) p.onCast();
  };
  useGameKeys({ step, dialogs, onSceneTap: tapScene, onAdvance: advance, question: p.question, pending: p.pending, removed: p.state.removed, strikeOn: strike.on, onCross: strike.toggle, onAnswer: answer });
  useBodyScrollLock();
  useKitMusic(BANH_MI_THEME, !p.halted);

  // ---- the customer at the counter and the patience bar (a look only)
  const custIdx = Math.min(3, Math.floor((p.feedback ? Math.max(0, after.items.length - 1) : shift.items.length) / 3));
  const [stepUp, setStepUp] = useState({ idx: custIdx, at: 0 });
  if (stepUp.idx !== custIdx) setStepUp({ idx: custIdx, at: 0 });
  useEffect(() => {
    if (stepUp.at !== 0 || introOn) return;
    const t = setTimeout(() => setStepUp((s) => ({ ...s, at: performance.now() })), 0);
    return () => clearTimeout(t);
  }, [stepUp.at, introOn]);
  const waitFor = useElapsed(stepUp.at, stepUp.at > 0 && !ending && !p.halted, still ? 1000 : 250);
  const patience = banhMiPatience(waitFor, p.questionTime || 8);
  const customers = banhMiCustomers(shown);
  const cust = customers[custIdx];
  const mood: CustomerMood = p.feedback ? (after.items.length % 3 === 0 && cust?.hearts ? (cust.hearts >= 2 ? 'wave' : 'smile') : right ? 'smile' : 'frown') : patience.mood === 'bored' ? 'bored' : 'wait';
  const look = shopLook(shown.streak);

  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();
  const reserve = (panelH || size.h - STAGE_MIN) + 18;
  const floorY = Math.round(Math.max(STAGE_MIN - 40, Math.min(size.h * 0.62, size.h - reserve)));
  const custW = Math.min(118, Math.max(80, size.w * 0.24));
  const breadW = Math.min(220, Math.max(130, size.w * 0.4));
  const layers = useMemo(() => banhMiLayers(), []);
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!p.question;
  const beat = intro >= 1 && introOn ? { index: intro - 1, label: COUNTDOWN_BEATS[intro - 1] } : null;
  const goalRight = Math.min(shown.correct, BANH_MI_WIN_RIGHT);
  const flyKey = p.feedback && right ? (after.items.length - 1) % 3 : null;
  const screen = introOn ? (intro === 0 ? 'opening' : 'countdown') : (ending ?? step);

  const stage = cust && !introOn && (
    <div className="absolute inset-0" data-counter>
      {look.lanterns && (
        <div className="absolute left-2 flex w-[calc(100%-1rem)] justify-between" style={{ top: 108 }} data-look-lanterns>
          <LanternGlow />
          <LanternGlow />
        </div>
      )}
      {look.steam && (
        <div className="absolute" style={{ left: 12, top: floorY - 150 }} data-look-steam>
          <Steam fx={fx.level} />
        </div>
      )}
      <div className="absolute flex items-end gap-0.5" style={{ right: 6, top: floorY - 90 }} data-queue={look.queue}>
        {Array.from({ length: look.queue }, (_, i) => (
          <WaitingShape key={i} kind={custIdx + i + 1} size={34} />
        ))}
      </div>
      <div className="absolute flex flex-col items-center" style={{ left: 6, top: floorY - 92 }} data-seller={p.heroId}>
        <HeroPortrait id={p.heroId} size={size.w < 400 ? 58 : 72} lite={fx.level !== 'full'} />
        <svg viewBox="0 0 60 30" width={size.w < 400 ? 50 : 62} height={size.w < 400 ? 25 : 31} aria-hidden className="-mt-2">
          <path d="M10 0 H50 L56 30 H4 Z" fill="#fff7ed" stroke="#7c4a2a" strokeWidth="3" />
          <rect x="24" y="8" width="12" height="9" rx="2" fill="#fdba74" />
        </svg>
      </div>
      <div key={`c${custIdx}`} className={`absolute flex flex-col items-center ${still ? '' : 'bm-step'}`} style={{ right: Math.max(8, size.w * 0.06), top: floorY - (custW * 170) / 120 + 8 }} data-customer-now={custIdx}>
        <PatienceBar left={patience.left} label={W.patienceLabel} fx={fx.level} />
        <Customer kind={custIdx} mood={mood} size={custW} />
      </div>
      <div className="absolute" style={{ left: '50%', top: floorY - (breadW * 110) / 200 + 18, transform: 'translateX(-50%)' }} data-bread-box>
        <Bread items={cust.items} filling={cust.filling} style={cust.style} flyKey={flyKey} fx={fx.level} width={breadW} />
      </div>
      {flyKey !== null && (
        <div key={`b${answered}`} className={`absolute ${still ? '' : 'bm-pop'}`} style={{ left: '50%', top: floorY - (breadW * 110) / 200 - 30, transform: 'translateX(-50%)' }} aria-hidden>
          <ItemBadge style={cust.style} />
        </div>
      )}
    </div>
  );

  return (
    <GameFrame
      bg="bg-[#7c4a2a]"
      label={`${W.frame}, món ${Math.min(total, p.state.idx + 1)} trên ${total}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.frame}`} guide={dialogs.guide} idPrefix="bm" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={P.leaveBody} idPrefix="bm" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + BANH_MI_CSS}</style>
      <div ref={frameRef} className="absolute inset-0 overflow-hidden" data-banh-mi-battle data-kit-screen={screen} data-fx={fx.level}>
        <ParallaxScene layers={layers} sky={BANH_MI_SKY} skyArt={<BanhMiSun />} fx={fx.level} ground={{ px: floorY, share: BANH_MI_GROUND, floor: BANH_MI_FLOOR }} stage={stage || undefined}>
          <div className="absolute inset-0 flex flex-col">
            <div className="relative z-30 px-2 pt-2 sm:px-4 sm:pt-3" data-banh-mi-hud>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950/80 px-3 text-sm font-bold text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-4 focus-visible:ring-amber-300" aria-label="Thoát">
                  <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Thoát</span>
                </button>
                <div className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-slate-950/80 px-2.5 text-sm font-black tabular-nums text-white ring-1 ring-white/20">
                  Món {questionNumber(step !== 'scene', p.question?.index ?? null, p.state.answers.length, total)}/{total}
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <button type="button" onClick={() => dialogs.setGuideOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/70 text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/90 focus-visible:ring-4 focus-visible:ring-amber-300" aria-label={`Cách chơi ${W.frame}`}>
                    <CircleHelp className="h-4 w-4" aria-hidden />
                  </button>
                  <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} />
                </div>
              </div>
              {!introOn && (
                <div className="mt-1.5 flex flex-wrap gap-1.5" data-hud>
                  <span className="rounded-full bg-slate-950/85 px-3 py-1 text-sm font-black text-white ring-1 ring-white/30" data-hud-customer>
                    {W.customer(custIdx + 1, 4)}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-sm font-black ring-1 ${shown.correct >= BANH_MI_WIN_RIGHT ? 'bg-emerald-300 text-emerald-950 ring-emerald-100' : 'bg-amber-200 text-slate-950 ring-amber-50'}`} data-hud-goal>
                    {shown.correct >= BANH_MI_WIN_RIGHT ? W.goalDone : W.goal(goalRight, BANH_MI_WIN_RIGHT)}
                  </span>
                  {look.sign && (
                    <span className={`rounded-full bg-rose-600 px-3 py-1 text-sm font-black text-white ring-2 ring-amber-200 ${still ? '' : 'bm-pop'}`} data-look-sign>
                      {W.busy}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1" />

            {step === 'scene' && !introOn && !ending && p.castError && (
              <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
                <AlertNote>{p.castError}</AlertNote>
                <TapButton ref={cta} onClick={p.onCast} disabled={p.casting || !!p.halted}>
                  Thử lại
                </TapButton>
              </div>
            )}

            {showPanel && p.question && (
              <div ref={panelRef} className="relative z-10 flex flex-col rounded-t-3xl bg-slate-950/90" style={{ maxHeight: `calc(100% - ${STAGE_MIN}px)` }} data-banh-mi-panel>
                <QuestionStep
                  boxRef={questionBox}
                  banner={step === 'reveal' ? <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={terms} /> : null}
                  beats={[]}
                  netError={step === 'question' && !p.halted ? p.netError : null}
                  onRetry={p.onRetry}
                >
                  {isTrayQuestion(p.question) ? (
                    <BanhMiTrays
                      question={p.question}
                      removed={p.state.removed}
                      timeLeft={p.timeLeft}
                      streak={shown.streak}
                      pending={p.pending}
                      reveal={step === 'reveal' ? (p.feedback?.reveal ?? null) : null}
                      onPick={(i) => answer({ chosenIdx: i })}
                      picked={pickedNow}
                    />
                  ) : (
                  <QuestionScreen
                    question={p.question}
                    state={p.state}
                    total={total}
                    timeLeft={p.timeLeft}
                    freezeLeft={p.freezeLeft}
                    questionTime={p.questionTime}
                    meters={
                      <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-100" data-banh-mi-streak>
                        {P.streak}: {shown.streak}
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
                  )}
                </QuestionStep>
                {step === 'reveal' && (
                  <StepFooter
                    mark={{ marked: p.reviewMarks.includes(p.question.index), onToggle: () => p.onToggleReview(p.question!.index) }}
                    ctaRef={cta}
                    onContinue={p.tapFlow ? advance : null}
                    label={lastOne ? P.lastCta : P.continueCta}
                  />
                )}
              </div>
            )}
          </div>

          {!introOn && !ending && <StreakBadge streak={shown.streak} markKey={shown.streak} />}
          {intro === 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="polite" data-screen="opening">
              <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-3xl font-black text-amber-200 ring-2 ring-amber-300 ${still ? '' : 'bm-pop'}`} style={{ fontFamily: 'var(--font-display)' }}>
                {W.opening}
              </span>
            </div>
          )}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {ending === 'closing' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="assertive" data-screen="closing">
              <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-5xl font-black tracking-wide text-amber-200 ring-2 ring-amber-300 ${still ? '' : 'bm-pop'}`} style={{ fontFamily: 'var(--font-display)' }}>
                {W.closing}
              </span>
            </div>
          )}
          {ending === 'praise' && <BanhMiPraise shift={after} still={still} onDone={() => onContinue.current()} />}
          {p.halted && <HaltedAlert message={p.halted} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

/** The customers' praise at the end of the shift (looks only: the result is the server's). */
export function BanhMiPraise({ shift, still, onDone }: { shift: BanhMiState; still: boolean; onDone: () => void }) {
  const praise = banhMiPraise(shift);
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-slate-950/60" data-screen="praise">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-3 px-3 py-6">
        <h2 className="text-center text-2xl font-black text-white" style={{ fontFamily: 'var(--font-display)' }}>
          {W.praiseTitle}
        </h2>
        <ul className="grid grid-cols-2 gap-2">
          {praise.map((x) => (
            <li key={x.index} className={`flex flex-col items-center rounded-2xl bg-[#fff7ed] p-2 text-center text-slate-950 ring-2 ring-[#7c4a2a] ${still ? '' : 'bm-pop'}`} style={still ? undefined : { animationDelay: `${x.index * 0.15}s` }} data-praise={x.kind}>
              <Customer kind={x.index} mood={x.kind === 'cheer' ? 'smile' : 'wave'} size={60} />
              <span className="text-sm font-bold text-slate-800">{BANH_MI_CUSTOMER_NAMES[x.index]}</span>
              <span className="text-base font-black text-rose-700" aria-label={W.heartsLabel(x.hearts)}>
                {'♥'.repeat(x.hearts)}
              </span>
              <span className="text-base font-semibold leading-snug">{BANH_MI_PRAISE[x.kind][x.index % BANH_MI_PRAISE[x.kind].length]}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onDone} className="mx-auto min-h-11 rounded-2xl bg-amber-300 px-5 text-base font-black text-slate-950 outline-none ring-2 ring-amber-100 focus-visible:ring-white" data-praise-skip>
          {W.praiseSkip}
        </button>
      </div>
    </div>
  );
}
