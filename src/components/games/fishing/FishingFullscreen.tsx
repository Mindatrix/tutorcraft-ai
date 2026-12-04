'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CircleHelp, Loader2, LogOut, Volume2, VolumeX } from 'lucide-react';
import type { AnswerReveal, BattleState, PublicQuestion } from '../../../engine';
import type { GameTerms } from '../../../config/gameTerms';
import { GAME_GUIDES, firstGuideVisit, markGuideSeen } from '../../../config/gameGuides';
import type { AnswerPayload } from '../../AnswerPanel';
import { landedFish, shownBasket, type FishSize } from '../fishingRules';
import { fishFor, revealLine } from '../fishCatalog';
import type { HeroLook } from '../stageKit';
import LakeScene from './LakeScene';
import QuestionScreen, { BossMeter, LineMeter } from './QuestionScreen';
import { MarkButton } from './StudyBar';
import { RevealBanner, type RevealKind } from './RevealScreen';
import FishCard from './FishCard';
import { toggleIn } from './studyTools';
import ReelWindow from './ReelWindow';

// Câu Cá Trại Hè, full screen (owner, 03/12/2026). 100dvh inside the safe area, in four steps:
//  1. the lake: the student's character on the dock, "Chạm để quăng câu";
//  2. the question on its own screen (clock and line strength on top, four large answers);
//  3. right / wrong with the right answer marked, "Chạm để tiếp tục";
//  4. a right answer: the card of the fish landed (name, rank, weight; display only).
// Solo / demo (`tapFlow`): the question is only served by the server when the student casts, so the
// time spent on steps 3, 4 and 1 is not answer time. Class match (or a session started before the
// cast flow): the server's clock does not wait, so nothing waits for a tap: step 3 shows during the
// usual feedback pause and the next question follows; no fish card (owner's condition).
// Keys: Space / Enter for the tap steps, 1–4 or A–D for an answer (or, with "Gạch đáp án" on, to
// cross it out), Esc to leave. No skills or MP here (04/12/2026): the help buttons take their place.

type Step = 'lake' | 'question' | 'reveal' | 'card';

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

const TAP_GUARD_MS = 500;
const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
const onButton = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('button, a');

export default function FishingFullscreen(p: FishingFullscreenProps) {
  const steps = p.terms.steps!;
  const answered = p.feedback?.state.answers.length ?? 0;
  const [cardFor, setCardFor] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  // How to play: opens by itself the first time on this device, like the other games.
  const [guideOpen, setGuideOpen] = useState(() => typeof window !== 'undefined' && firstGuideVisit('river_fishing'));
  useEffect(() => {
    if (guideOpen) markGuideSeen('river_fishing');
  }, [guideOpen]);
  const guide = GAME_GUIDES.river_fishing;
  const step: Step = p.feedback ? (cardFor === answered ? 'card' : 'reveal') : p.question ? 'question' : 'lake';
  // "Gạch đáp án": the mode and the crossed-out answers belong to one question and go with it.
  const [tools, setTools] = useState<{ q: number; on: boolean; struck: number[] }>({ q: -1, on: false, struck: [] });
  const qIndex = p.question?.index ?? -1;
  const strike = tools.q === qIndex ? tools : { q: qIndex, on: false, struck: [] as number[] };
  const setStrikeMode = (on: boolean) => setTools({ ...strike, on });
  const toggleStrike = (i: number) => setTools({ ...strike, struck: toggleIn(strike.struck, i) });

  // What the last answer landed (steps 3 and 4).
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const size = p.feedback ? (p.catches[p.catches.length - 1] ?? null) : null;
  const fish = p.feedback && size && last && landedFish(last) ? fishFor(p.feedback.question.id, size) : null;
  const kind: RevealKind = !last ? 'miss' : last.chosenIdx === -1 ? 'timeout' : fish ? 'hit' : 'miss';
  const revealText = p.feedback ? revealLine(p.before, p.feedback.state, p.terms) : null;

  const shownAt = useRef(0);
  const cta = useRef<HTMLButtonElement>(null);
  const questionBox = useRef<HTMLDivElement>(null);
  // Focus follows the step: the main button, or the question (so Enter cannot pick an answer).
  useEffect(() => {
    shownAt.current = performance.now();
    if (step === 'question') questionBox.current?.focus({ preventScroll: true });
    else cta.current?.focus({ preventScroll: true });
  }, [step, answered]);

  const ready = () => performance.now() - shownAt.current >= TAP_GUARD_MS;
  const advance = () => {
    if (!p.tapFlow || !ready()) return;
    if (step === 'reveal' && fish) setCardFor(answered);
    else if (step === 'reveal' || step === 'card') p.onContinue();
  };
  const cast = () => {
    if (!p.tapFlow || p.casting || p.halted) return;
    p.onCast();
  };

  const dialog = leaving || guideOpen;
  const live = useRef({ step, advance, cast, p, dialog, strikeOn: strike.on, toggleStrike });
  useEffect(() => {
    live.current = { step, advance, cast, p, dialog, strikeOn: strike.on, toggleStrike };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { step: s, advance: adv, cast: c, p: pp, dialog: open, strikeOn, toggleStrike: cross } = live.current;
      if (e.key === 'Escape') {
        if (open) {
          setGuideOpen(false);
          setLeaving(false);
        } else setLeaving(true);
        return;
      }
      if (open) return;
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.key === ' ' || e.key === 'Enter') && !onButton(e.target) && !typing(e.target)) {
        if (s === 'lake') c();
        else if (s === 'reveal' || s === 'card') adv();
        else return;
        e.preventDefault();
        return;
      }
      if (s === 'question' && pp.question?.type === 'mcq' && !pp.pending && !typing(e.target)) {
        const k = e.key.toLowerCase();
        const i = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k);
        if (i >= 0 && i < (pp.question.options?.length ?? 0) && !pp.state.removed.includes(i)) {
          e.preventDefault();
          if (strikeOn) cross(i);
          else pp.onAnswer({ chosenIdx: i });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The page behind does not scroll while the game fills the screen.
  useEffect(() => {
    const b = document.body.style;
    const before = b.overflow;
    b.overflow = 'hidden';
    return () => {
      b.overflow = before;
    };
  }, []);

  // The basket counts a fish once its card has been shown (solo), or once the next question is on
  // (class match, no card): during the reveal the fish just landed is not in it yet.
  const bossBar = { label: p.terms.boss, hp: p.bossHp, max: p.bossMax, phase2: p.state.bossPhase === 2 };
  const bag = shownBasket(p.catches, !!p.feedback && step !== 'card');
  const line = step === 'lake' ? (p.casting ? 'casting' : 'in') : 'out';
  const overlay = step !== 'lake';

  return (
    <div
      className="fixed inset-0 z-[35] flex h-[100dvh] flex-col overflow-hidden bg-sky-900 text-white"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
      role="application"
      aria-label={`Câu Cá Trại Hè, câu ${Math.min(p.total, p.state.idx + 1)} trên ${p.total}`}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        <LakeScene hero={p.hero} line={line} bossPhase={p.state.bossPhase} shield={p.state.shield} />
        {overlay && <div aria-hidden className="absolute inset-0 bg-slate-950/80 backdrop-blur-[2px]" />}

        {/* Top bar, on every step */}
        <div className="relative z-10 flex items-center gap-1.5 px-3 pt-2 sm:gap-2 sm:px-5 sm:pt-4">
          <button type="button" onClick={() => setLeaving(true)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold ring-1 ring-white/15 hover:bg-slate-900" aria-label="Thoát trận">
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Thoát</span>
          </button>
          <div className="flex h-10 shrink-0 items-center whitespace-nowrap rounded-xl bg-slate-950/70 px-2.5 text-sm font-black tabular-nums ring-1 ring-white/15 sm:px-3">
            Câu {step !== 'lake' && p.question ? p.question.index + 1 : Math.min(p.total, p.state.answers.length + 1)}/{p.total}
          </div>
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
          <button type="button" onClick={() => setGuideOpen(true)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950/70 ring-1 ring-white/15 hover:bg-slate-900" aria-label="Cách chơi">
            <CircleHelp className="h-4 w-4" />
          </button>
          <button type="button" onClick={p.onToggleMute} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950/70 ring-1 ring-white/15 hover:bg-slate-900" aria-label={p.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
            {p.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {step === 'lake' && (
          <>
            <div className="relative z-10 mx-3 mt-2 grid grid-cols-2 gap-3 rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-white/15 sm:mx-5 sm:max-w-xl">
              <LineMeter share={p.hpShare} label={cap(p.terms.heroHp)} />
              <BossMeter boss={bossBar} />
            </div>
            {p.beats.length > 0 && (
              <div className="relative z-10 mx-3 mt-2 space-y-1.5 sm:mx-5 sm:max-w-xl" aria-live="polite">
                {p.beats.slice(0, 2).map((b) => (
                  <div key={b} className="rounded-xl bg-emerald-950/95 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-500/50">
                    {b}
                  </div>
                ))}
              </div>
            )}
            {/* The whole lake is the cast button (tap anywhere) */}
            <button type="button" tabIndex={-1} aria-hidden className="relative z-0 min-h-0 flex-1 cursor-pointer" onClick={cast} disabled={!p.tapFlow} />
            <div className="relative z-10 space-y-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
              {p.subtitles}
              {p.castError && (
                <p role="alert" className="flex items-center gap-2 rounded-xl bg-amber-950/95 px-3 py-2 text-sm font-semibold text-amber-200 ring-1 ring-amber-500/60">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {p.castError}
                </p>
              )}
              {p.tapFlow ? (
                <button
                  ref={cta}
                  type="button"
                  onClick={cast}
                  disabled={p.casting || !!p.halted}
                  className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-black text-amber-950 shadow-[0_6px_0_#b45309] outline-none transition active:translate-y-1 active:shadow-[0_2px_0_#b45309] focus-visible:ring-4 focus-visible:ring-white disabled:opacity-70 motion-reduce:transition-none"
                >
                  {p.casting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> {steps.casting}
                    </>
                  ) : p.castError ? (
                    'Thử lại'
                  ) : (
                    steps.castCta
                  )}
                </button>
              ) : (
                <p className="rounded-2xl bg-slate-950/80 px-4 py-4 text-center font-bold text-slate-200 ring-1 ring-white/15">{steps.waitNext}</p>
              )}
              {p.tapFlow && !p.casting && <p className="hidden text-center text-xs text-slate-200 sm:block">{steps.castHint}</p>}
            </div>
          </>
        )}

        {(step === 'question' || step === 'reveal') && p.question && (
          <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2 sm:px-5">
            <div ref={questionBox} tabIndex={-1} className="mx-auto flex min-h-full max-w-3xl flex-col gap-3 outline-none sm:justify-center sm:py-4">
              {step === 'reveal' && <RevealBanner kind={kind} line={revealText} explanation={p.feedback?.reveal?.explanation} terms={steps} />}
              {step === 'reveal' && p.beats.length > 0 && (
                <div className="space-y-1.5">
                  {p.beats.slice(0, 2).map((b) => (
                    <div key={b} className="rounded-xl bg-emerald-950 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-500/50">
                      {b}
                    </div>
                  ))}
                </div>
              )}
              <QuestionScreen
                question={p.question}
                state={p.state}
                total={p.total}
                timeLeft={p.timeLeft}
                freezeLeft={p.freezeLeft}
                questionTime={p.questionTime}
                hpShare={p.hpShare}
                hpLabel={cap(p.terms.heroHp)}
                boss={bossBar}
                pending={p.pending}
                blurred={p.blurred}
                reveal={step === 'reveal' ? (p.feedback?.reveal ?? null) : null}
                onAnswer={p.onAnswer}
                onPair={p.onPair}
                strikeMode={strike.on}
                onStrikeMode={setStrikeMode}
                struck={strike.struck}
                onStrike={toggleStrike}
                marked={p.reviewMarks.includes(p.question.index)}
                onToggleMark={() => p.onToggleReview(p.question!.index)}
                onCharge={p.onCharge}
                onAdvance={p.onAdvance}
                scene={step === 'question' ? <ReelWindow hero={p.hero} shield={p.state.shield} className="flex-1 sm:hidden" /> : undefined}
              />
              {step === 'question' && p.netError && !p.halted && (
                <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-amber-950 p-3 text-sm text-amber-200 ring-1 ring-amber-500/60">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> {p.netError}
                  </span>
                  {p.onRetry && (
                    <button type="button" onClick={p.onRetry} className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 font-bold text-amber-950">
                      Thử lại
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 'card' && fish && (
          <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-3">
            <FishCard fish={fish} terms={steps} />
          </div>
        )}

        {(step === 'reveal' || step === 'card') && (p.tapFlow || (step === 'reveal' && p.question)) && (
          <div className="relative z-10 flex items-stretch gap-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
            {/* "Ôn lại sau" on the reveal too, the same mark as on the question */}
            {step === 'reveal' && p.question && <MarkButton marked={p.reviewMarks.includes(p.question.index)} onToggle={() => p.onToggleReview(p.question!.index)} className={p.tapFlow ? 'w-28 shrink-0 sm:w-40' : 'ml-auto w-36'} />}
            {p.tapFlow && <button
              ref={cta}
              type="button"
              onClick={advance}
              className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-2xl bg-sky-400 text-lg font-black text-sky-950 shadow-[0_6px_0_#0369a1] outline-none transition active:translate-y-1 active:shadow-[0_2px_0_#0369a1] focus-visible:ring-4 focus-visible:ring-white motion-reduce:transition-none sm:h-16"
            >
              {step === 'card' ? steps.cardCta : steps.continueCta}
            </button>}
          </div>
        )}

        {p.halted && (
          <div role="alert" className="absolute inset-x-3 bottom-24 z-20 flex items-center justify-between gap-2 rounded-xl bg-rose-950 p-3 text-sm text-rose-200 ring-1 ring-rose-500/60 sm:mx-auto sm:max-w-xl">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {p.halted} Trận này không thể chơi tiếp.
            </span>
            <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-rose-500 px-3 py-1 font-bold text-white">
              Vào lại
            </button>
          </div>
        )}
      </div>

      {guideOpen && guide && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="fl-guide-title">
          <div className="max-h-full w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-slate-900 p-5 text-sm ring-1 ring-white/15">
            <h2 id="fl-guide-title" className="text-lg font-black">
              Cách chơi Câu Cá Trại Hè
            </h2>
            <p>{guide.goal}</p>
            {(
              [
                ['Điều khiển', guide.controls],
                ['Nút trợ giúp', guide.skills],
                ['Mẹo', guide.tips],
              ] as const
            ).map(([title, list]) => (
              <div key={title}>
                <h3 className="font-bold text-sky-300">{title}</h3>
                <ul className="list-disc space-y-1 pl-5 text-slate-200">
                  {list.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
            <button type="button" autoFocus onClick={() => setGuideOpen(false)} className="w-full rounded-xl bg-sky-400 py-3 font-black text-sky-950">
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {leaving && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="fl-leave-title">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-slate-900 p-5 ring-1 ring-white/15">
            <h2 id="fl-leave-title" className="text-lg font-black">
              Thoát trận câu cá?
            </h2>
            <p className="text-sm text-slate-300">Lượt chơi dừng ở đây. Bạn có thể vào lại để chơi tiếp khi phiên còn hiệu lực.</p>
            <div className="flex gap-2">
              <button type="button" autoFocus onClick={() => setLeaving(false)} className="flex-1 rounded-xl bg-slate-700 py-3 font-bold">
                Ở lại
              </button>
              <button type="button" onClick={p.onLeave} className="flex-1 rounded-xl bg-rose-500 py-3 font-bold">
                Thoát
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

