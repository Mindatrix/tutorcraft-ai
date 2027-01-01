'use client';

// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) in a real session (PR 3): the same field as the kit demo
// (CamCoDongLang), but every number comes from the server: the field (state.fieldClaim, through
// battleState), Bạn Máy's moves, the match clock (view.fieldClock) and the lesson's own questions.
// The device sends the answer and the cell it aims at; a cell against the rules is replaced by the
// server's own pick. The flow:
//  - a fresh match: "Ra đồng nào!" → "Chuẩn bị, 3, 2, 1" → the first question (the clock starts then);
//  - the next question comes by itself (the server serves it and starts its time then);
//  - the reveal shows both moves on the field and goes on by itself (or a tap);
//  - the time is up (the server's clock) or a team keeps only its home: the big word, then the result.
// With prefers-reduced-motion only the states change: nothing moves.

import { useEffect, useRef, useState } from 'react';
import { CircleHelp, LogOut } from 'lucide-react';
import { FIELD_CELLS, fieldClaimIsHome, fieldClaimStart, fieldClaimTargets } from '../../../engine/fieldclaim';
import type { AnswerReveal, BattleState, PublicQuestion } from '../../../engine';
import { BEAT_MS, COUNTDOWN_BEATS } from '../../../engine/gameKit';
import { play } from '../../../client/sfx';
import type { AnswerPayload } from '../../AnswerPanel';
import { useSize } from '../stageKit';
import { AlertNote, GameFrame, GuideDialog, HaltedAlert, LeaveDialog, TapButton } from '../kit/GameFrame';
import QuestionScreen from '../kit/QuestionScreen';
import { useBodyScrollLock, useGameDialogs, useStrike } from '../kit/useGameControls';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import { CountdownBeat } from '../kit/fight/FlowOverlays';
import { useElapsed, useFxLevel } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { HEROES, type HeroId } from '../kit/fight/heroes/heroData';
import { ENDING_MS, foeFor, myLastMove, revealLine } from './fieldClaimFlow';
import { CELL_GAP, HUD_GAP, HUD_H, PANEL_GAP, PANEL_H, fieldClaimLayout } from './fieldClaimLayout';
import { CellArt, FIELD_CSS, FieldBackdrop, TeamPatterns, teamLook } from './fieldClaimScene';
import { FIELD_DECIDER_THEME, FIELD_SFX, FIELD_THEME } from './fieldClaimMusic';
import { FIELD_WORDS as W } from './fieldClaimWords';
import { FIELD_PLAY_WORDS as P, aimFor, isFieldTray, matchNow, playHud, withCell, type HeardClock } from './fieldClaimPlay';

const AUTO_CAST_MS = 600;
const REVEAL_MS = 1100;
const REVEAL_WRONG_MS = 1700;
const OPENING_MS = 1100;
const INTRO_DONE = 1 + COUNTDOWN_BEATS.length;
const HERO_IDS = HEROES.map((h) => h.id);

export interface FieldClaimBattleProps {
  heroId: HeroId;
  state: BattleState;
  question: PublicQuestion | null;
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  /** The server's match clock in the last view (view.fieldClock). */
  clock: { elapsedMs: number; running: boolean } | null;
  tapFlow: boolean;
  casting: boolean;
  castError: string | null;
  onCast: () => void;
  onContinue: () => void;
  /** The match is over on the device's clock, or the server said so: ask the server for its end. */
  onTimeUp: () => void;
  timeLeft: number;
  freezeLeft: number;
  questionTime: number;
  pending: boolean;
  blurred: boolean;
  onAnswer: (p: AnswerPayload) => void;
  onPair: (left: number, right: number) => void;
  netError: string | null;
  onRetry?: () => void;
  halted: string | null;
  muted: boolean;
  onToggleMute: () => void;
  music: boolean;
  onToggleMusic: () => void;
  onLeave: () => void;
}

export default function FieldClaimBattle(p: FieldClaimBattleProps) {
  const dialogs = useGameDialogs('field_claim');
  const fx = useFxLevel(true);
  const still = fx.level === 'still';
  const strike = useStrike(p.question?.index ?? -1);
  const step: 'scene' | 'question' | 'reveal' = p.feedback ? 'reveal' : p.question ? 'question' : 'scene';
  const answered = p.feedback?.state.answers.length ?? p.state.answers.length;

  const field = p.state.fieldClaim ?? fieldClaimStart({ teams: 2 });
  const after = p.feedback?.state.fieldClaim ?? field;
  const shown = p.feedback ? after : field;
  // Bạn Máy flies another hero's colours (the same one for this student's hero every time).
  const looks = [teamLook(p.heroId), teamLook(foeFor(p.heroId, HERO_IDS, 'field-claim'))];

  // ---- the intro (a fresh match only): "Ra đồng nào!", then 3-2-1
  const [intro, setIntro] = useState(() => (p.state.answers.length === 0 && !p.feedback && !p.clock?.running ? 0 : INTRO_DONE));
  // The device's time a view's clock arrived (set just after it shows, outside the render).
  const [heard, setHeard] = useState<{ src: FieldClaimBattleProps['clock']; at: number }>({ src: p.clock, at: 0 });
  if (heard.src !== p.clock) setHeard({ src: p.clock, at: 0 });
  useEffect(() => {
    if (heard.at !== 0) return;
    const t = setTimeout(() => setHeard((h) => (h.at === 0 ? { ...h, at: performance.now() } : h)), 0);
    return () => clearTimeout(t);
  }, [heard.at]);
  const introOn = intro < INTRO_DONE;
  const paused = dialogs.open;
  useEffect(() => {
    if (!introOn || paused) return;
    if (intro >= 1) play(FIELD_SFX.tick);
    const t = setTimeout(() => {
      if (intro + 1 === INTRO_DONE) play(FIELD_SFX.go);
      setIntro(intro + 1);
    }, intro === 0 ? OPENING_MS : BEAT_MS);
    return () => clearTimeout(t);
  }, [intro, introOn, paused]);

  // ---- the match clock: the server's, carried on by the device between two views
  const heardClock: HeardClock | null = p.clock ? { ...p.clock, running: p.clock.running && heard.at > 0, heardAt: heard.at } : null;
  const tick = useElapsed(heard.at, !!heardClock?.running, 250);
  const now = matchNow(heardClock, heard.at + tick);
  const hud = playHud(shown, now);
  useKitMusic(hud.decider ? FIELD_DECIDER_THEME : FIELD_THEME, !p.halted);
  useEffect(() => {
    if (hud.decider) play(FIELD_SFX.decider);
  }, [hud.decider]);

  // ---- the end: the big word over the field, then the server's result
  const serverOver = p.state.phase === 'result' || p.feedback?.state.phase === 'result';
  const [ending, setEnding] = useState(false);
  const endWord = shown.ending?.reason === 'home' ? W.earlyEnd : W.timeUp;
  const clockOver = hud.over && !p.feedback && !introOn;
  const timeUp = useRef(p.onTimeUp);
  const onContinue = useRef(p.onContinue);
  useEffect(() => {
    timeUp.current = p.onTimeUp;
    onContinue.current = p.onContinue;
  });
  useEffect(() => {
    if (!ending) return;
    const won = shown.ending?.winner === 0;
    const a = setTimeout(() => play(won ? FIELD_SFX.won : FIELD_SFX.over), 250);
    const b = setTimeout(() => (p.feedback ? onContinue.current() : timeUp.current()), ENDING_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [ending]); // eslint-disable-line react-hooks/exhaustive-deps
  // Time up on the device or the server: the word, then the server's end (never the device's own).
  useEffect(() => {
    if (ending || introOn) return;
    if (!(clockOver || (serverOver && !p.feedback))) return;
    const t = setTimeout(() => setEnding(true), 0);
    return () => clearTimeout(t);
  }, [clockOver, serverOver, ending, introOn, p.feedback]);

  // ---- the reveal: sounds, then on by itself
  const move = p.feedback ? myLastMove(after) : null;
  const last = p.feedback?.state.answers[p.feedback.state.answers.length - 1];
  const timedOut = !!last && last.chosenIdx === -1;
  const right = !!move?.right;
  const rightText = p.feedback && p.feedback.reveal && p.feedback.reveal.correctIdx >= 0 ? (p.feedback.question.options?.[p.feedback.reveal.correctIdx] ?? '') : '';
  const line = p.feedback ? revealLine(move, timedOut, rightText) : null;
  useEffect(() => {
    if (!p.feedback) return;
    if (!right) play(FIELD_SFX.miss);
    else play(move?.fortress ? FIELD_SFX.fort : move?.result === 'hit' ? FIELD_SFX.hit : FIELD_SFX.took);
  }, [answered]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!p.feedback || ending) return;
    if (p.feedback.state.phase === 'result') {
      const t = setTimeout(() => setEnding(true), right ? REVEAL_MS : REVEAL_WRONG_MS);
      return () => clearTimeout(t);
    }
    if (!p.tapFlow) return;
    const t = setTimeout(() => onContinue.current(), right ? REVEAL_MS : REVEAL_WRONG_MS);
    return () => clearTimeout(t);
  }, [answered, ending]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the next question comes by itself
  const cast = useRef(p.onCast);
  useEffect(() => {
    cast.current = p.onCast;
  });
  const canCast = step === 'scene' && !introOn && !ending && p.tapFlow && !p.casting && !p.castError && !p.halted && !paused && !shown.ending && !clockOver;
  useEffect(() => {
    if (!canCast) return;
    const t = setTimeout(() => cast.current(), AUTO_CAST_MS);
    return () => clearTimeout(t);
  }, [canCast, answered]);

  // ---- aiming: the game's own pick, a tap on another allowed cell changes it (Q3)
  const [tap, setTap] = useState<{ q: number; cell: number } | null>(null);
  const asking = step === 'question' && !introOn && !ending && !p.pending;
  const qIndex = p.question?.index ?? -1;
  const tapped = tap && tap.q === qIndex ? tap.cell : null;
  const aim = asking ? aimFor(field, tapped) : null;
  const targets = asking ? fieldClaimTargets(field, 0) : [];
  // Tốc độ trả lời (01/01/2027): the tray tapped shows at once, before the server's verdict.
  const [picked, setPicked] = useState<{ q: number; i: number } | null>(null);
  const pickedNow = picked && picked.q === qIndex && !p.feedback ? picked.i : null;
  const answer = (payload: AnswerPayload) => {
    if (asking && typeof payload.chosenIdx === 'number' && payload.chosenIdx >= 0) setPicked({ q: qIndex, i: payload.chosenIdx });
    p.onAnswer(withCell(payload, aim));
  };

  useEffect(() => {
    if (!asking || !p.question || !isFieldTray(p.question)) return;
    const n = p.question.options?.length ?? 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || dialogs.open) return;
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      const i = ({ '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 } as Record<string, number>)[e.key.toLowerCase()];
      if (i === undefined || i >= n) return;
      e.preventDefault();
      answer({ chosenIdx: i });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asking, p, aim, dialogs.open]); // eslint-disable-line react-hooks/exhaustive-deps

  useBodyScrollLock();
  const [frameRef, size] = useSize({ w: 360, h: 640 });
  const layout = fieldClaimLayout(size.w, size.h);
  const fresh = new Map<number, 'took' | 'hit' | 'fort'>();
  if (p.feedback) for (const m of after.last) if (m.cell !== null) fresh.set(m.cell, m.fortress ? 'fort' : m.result === 'took' ? 'took' : 'hit');
  const beat = intro >= 1 && introOn ? { index: intro - 1, label: COUNTDOWN_BEATS[intro - 1] } : null;
  const showPanel = !introOn && !ending && (step === 'question' || step === 'reveal') && !!(p.feedback?.question ?? p.question);
  const q = p.feedback?.question ?? p.question;
  const screen = introOn ? (intro === 0 ? 'opening' : 'countdown') : ending ? 'ending' : step;

  return (
    <GameFrame
      bg="bg-[#6fa35a]"
      label={`${W.frame}: ${W.timeLeft(hud.clock)}, ${W.cells(hud.me, hud.bot)}`}
      dialogs={
        <>
          {dialogs.guideOpen && dialogs.guide && <GuideDialog title={`Cách chơi ${W.frame}`} guide={dialogs.guide} idPrefix="fc" onClose={() => dialogs.setGuideOpen(false)} />}
          {dialogs.leaving && <LeaveDialog title={W.leaveTitle} body={P.leaveBody} idPrefix="fc" onStay={() => dialogs.setLeaving(false)} onLeave={p.onLeave} />}
        </>
      }
    >
      <style>{FIGHT_CSS + FIELD_CSS}</style>
      <div ref={frameRef} className="absolute inset-0 overflow-hidden" data-field-claim-battle data-kit-screen={screen} data-fx={fx.level}>
        <FieldBackdrop fx={fx.level} />
        <TeamPatterns looks={looks} />
        <div className="absolute inset-0 flex flex-col items-center">
          <div className="relative z-30 flex w-full items-center justify-between gap-1.5 px-2" style={{ height: HUD_H }} data-field-hud>
            <div className="flex min-w-0 items-center gap-1.5">
              <button type="button" onClick={() => dialogs.setLeaving(true)} className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950/80 px-2.5 text-white ring-1 ring-white/20 outline-none focus-visible:ring-4 focus-visible:ring-amber-300" aria-label="Thoát">
                <LogOut className="h-4 w-4" aria-hidden />
              </button>
              <span className={`rounded-full px-3 py-1 text-base font-black tabular-nums ring-1 ${hud.decider ? 'bg-rose-700 text-white ring-rose-100' : 'bg-slate-950/85 text-white ring-white/30'}`} aria-label={W.timeLeft(hud.clock)} data-hud-clock>
                {hud.clock}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-1 text-base font-black text-white ring-1 ring-white/30" aria-label={W.cells(hud.me, hud.bot)} data-hud-cells>
                <i className="inline-block h-3.5 w-3.5 rounded-sm ring-1 ring-white" style={{ backgroundColor: looks[0].flag }} aria-hidden />
                {hud.me}
                <span aria-hidden className="px-0.5 text-slate-300">·</span>
                <i className="inline-block h-3.5 w-3.5 rounded-full ring-1 ring-white" style={{ backgroundColor: looks[1].flag }} aria-hidden />
                {hud.bot}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => dialogs.setGuideOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/70 text-white ring-1 ring-white/20 outline-none focus-visible:ring-4 focus-visible:ring-amber-300" aria-label={`Cách chơi ${W.frame}`}>
                <CircleHelp className="h-4 w-4" aria-hidden />
              </button>
              <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} />
            </div>
          </div>

          <div className="relative z-10 grid" role="group" aria-label={W.boardLabel} style={{ marginTop: HUD_GAP, width: layout.board, gridTemplateColumns: `repeat(6, ${layout.cell}px)`, gap: CELL_GAP }} data-board data-cell={layout.cell}>
            {Array.from({ length: FIELD_CELLS }, (_, i) => {
              const cell = shown.cells[i];
              const allowed = targets.includes(i);
              const aimed = aim === i;
              const home = fieldClaimIsHome(shown, i);
              const what = [
                cell.owner === null ? W.cellEmpty : cell.owner === 0 ? W.cellMine : W.cellBot,
                home ? W.cellHome : null,
                cell.fortress ? W.cellFort : null,
                cell.owner !== null && cell.hits > 0 ? W.cellHit : null,
                aimed ? W.cellAimed : null,
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!allowed}
                  onClick={() => setTap({ q: qIndex, cell: i })}
                  aria-label={W.cellLabel(Math.floor(i / 6) + 1, (i % 6) + 1, what)}
                  aria-pressed={aimed}
                  className="block rounded-[10px] outline-none focus-visible:ring-4 focus-visible:ring-sky-300 disabled:cursor-default"
                  style={{ width: layout.cell, height: layout.cell }}
                  data-field-cell={i}
                  data-owner={cell.owner ?? 'none'}
                >
                  <CellArt cell={cell} home={home} looks={looks} aimed={aimed} allowed={allowed} fresh={fresh.get(i) ?? null} fx={fx.level} />
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1" />

          {step === 'scene' && !introOn && !ending && p.castError && (
            <div className="relative z-20 w-full max-w-xl space-y-2 px-3 pb-3">
              <AlertNote>{p.castError}</AlertNote>
              <TapButton onClick={p.onCast} disabled={p.casting || !!p.halted}>
                Thử lại
              </TapButton>
            </div>
          )}

          {showPanel && q && isFieldTray(q) && (
            <FieldPlayTrays
              question={q}
              timeLeft={p.timeLeft}
              questionTime={p.questionTime}
              reveal={p.feedback?.reveal ?? null}
              line={line}
              right={right}
              hint={targets.length > 1 ? W.aimHint : W.prompt}
              locked={!asking || p.blurred}
              onPick={(i) => answer({ chosenIdx: i })}
              picked={pickedNow}
              still={still}
            />
          )}
          {showPanel && q && !isFieldTray(q) && (
            <div className="relative z-20 w-full max-w-xl overflow-y-auto rounded-t-3xl bg-slate-950/90 px-3 pb-3 pt-2" style={{ maxHeight: '55%' }} data-field-panel="screen">
              {line && (
                <p role="status" aria-live="polite" className={`mb-2 text-center text-base font-black ${right ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {line}
                </p>
              )}
              <QuestionScreen
                question={q}
                state={p.feedback?.state ?? p.state}
                total={Math.max(1, answered + 1)}
                timeLeft={p.timeLeft}
                freezeLeft={p.freezeLeft}
                questionTime={p.questionTime}
                meters={<span className="min-w-0 flex-1" />}
                pending={p.pending || !asking}
                blurred={p.blurred}
                reveal={p.feedback?.reveal ?? null}
                onAnswer={answer}
                picked={pickedNow}
                onPair={p.onPair}
                strikeMode={strike.on}
                onStrikeMode={strike.setMode}
                struck={strike.struck}
                onStrike={strike.toggle}
                marked={false}
                onToggleMark={() => {}}
              />
            </div>
          )}
          {step === 'question' && !p.halted && p.netError && (
            <div className="relative z-20 w-full max-w-xl space-y-2 px-3 pb-2">
              <AlertNote>{p.netError}</AlertNote>
              {p.onRetry && (
                <TapButton onClick={p.onRetry} disabled={p.pending}>
                  Thử lại
                </TapButton>
              )}
            </div>
          )}
        </div>

        {!introOn && !ending && <StreakBadge streak={shown.streak[0]} markKey={shown.streak[0]} />}
        {hud.decider && !ending && !introOn && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center" role="status" aria-live="assertive" data-decider-banner>
            <span className={`rounded-2xl bg-rose-800 px-5 py-2 text-2xl font-black tracking-wide text-white ring-4 ring-amber-200 ${still ? '' : 'fc-banner'}`} style={{ fontFamily: 'var(--font-display)', opacity: hud.leftMs > 57_500 ? 1 : 0 }}>
              {W.decider}
            </span>
          </div>
        )}
        {intro === 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="polite" data-screen="opening">
            <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-3xl font-black text-amber-200 ring-2 ring-amber-300 ${still ? '' : 'fc-banner'}`} style={{ fontFamily: 'var(--font-display)' }}>
              {P.opening}
            </span>
          </div>
        )}
        {beat && <CountdownBeat label={beat.label} index={beat.index} />}
        {ending && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3" role="status" aria-live="assertive" data-screen="ending">
            <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-5xl font-black tracking-wide text-amber-200 ring-2 ring-amber-300 ${still ? '' : 'fc-banner'}`} style={{ fontFamily: 'var(--font-display)' }}>
              {endWord}
            </span>
            <span className="rounded-xl bg-slate-950/80 px-3 py-1 text-sm font-bold text-white">{P.syncing}</span>
          </div>
        )}
        {p.halted && <HaltedAlert message={p.halted} />}
      </div>
    </GameFrame>
  );
}

/** The four trays of a multiple-choice question: 16 px words, 48 px high, a fixed height (PANEL_H). */
/** Tốc độ trả lời (01/01/2027): the hint line while the server grades the tapped tray. */
export const FIELD_SENDING = 'Đang cắm cờ…';

function FieldPlayTrays(p: { question: PublicQuestion; timeLeft: number; questionTime: number; reveal: AnswerReveal | null; line: string | null; right: boolean; hint: string; locked: boolean; onPick: (i: number) => void; still: boolean; picked?: number | null }) {
  const graded = p.reveal !== null;
  const options = p.question.options ?? [];
  const left = graded ? 0 : Math.max(0, Math.ceil(p.timeLeft));
  const pct = Math.round((Math.max(0, p.timeLeft) / Math.max(1, p.questionTime)) * 100);
  return (
    <div className="relative z-20 w-full max-w-xl px-2" style={{ height: PANEL_H, marginBottom: PANEL_GAP, marginTop: PANEL_GAP }} data-field-panel="trays">
      <div className="flex h-full flex-col rounded-3xl bg-[#fffbeb] p-2.5 text-[#1c1917] shadow-xl ring-4 ring-[#78350f]">
        <div className="flex h-[22px] items-center justify-between gap-2 text-base font-black leading-none text-[#78350f]">
          <span>{W.kind}</span>
          <span className="tabular-nums" aria-label={W.seconds(left)} data-field-clock>
            {W.seconds(left)}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-[#fde68a]" aria-hidden>
          <div className={`h-full rounded-full ${left <= 2 ? 'bg-rose-700' : 'bg-[#b45309]'} ${p.still ? '' : 'transition-[width] duration-200 ease-linear'}`} style={{ width: `${graded ? 0 : pct}%` }} />
        </div>
        <p className="h-8 truncate text-center text-2xl font-black leading-8" data-field-word>
          {p.question.question}
        </p>
        <p className="h-6 truncate text-center text-base font-bold leading-6" role="status" aria-live="polite" data-field-verdict={graded ? (p.right ? 'right' : 'wrong') : 'none'}>
          {graded ? <span className={p.right ? 'text-emerald-800' : 'text-rose-800'}>{p.line}</span> : <span className="text-slate-800">{p.picked != null && p.locked ? FIELD_SENDING : p.hint}</span>}
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label={W.kind}>
          {options.slice(0, 4).map((text, i) => {
            const isRight = graded && i === p.reveal!.correctIdx;
            const isWrongPick = graded && p.reveal!.chosenIdx === i && !isRight;
            const tapped = !graded && p.locked && p.picked === i;
            const tone = isRight ? 'bg-emerald-700 text-white ring-emerald-950' : isWrongPick ? 'bg-rose-700 text-white ring-rose-950' : tapped ? 'bg-[#fde68a] text-[#1c1917] ring-4 ring-[#78350f]' : 'bg-white text-[#1c1917] ring-[#b45309]';
            return (
              <button
                key={`${p.question.index}-${i}`}
                type="button"
                disabled={p.locked || graded}
                onClick={() => p.onPick(i)}
                aria-label={`${W.trayLabel(i + 1)}: ${text}`}
                className={`flex h-12 min-w-0 items-center gap-2 rounded-2xl px-2.5 text-left text-base font-bold leading-tight ring-2 outline-none focus-visible:ring-4 focus-visible:ring-sky-700 disabled:cursor-default ${tone}`}
                data-tray={i}
                data-picked={tapped ? '' : undefined}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#78350f] text-base font-black text-white" aria-hidden>
                  {i + 1}
                </span>
                <span className="line-clamp-2 min-w-0 break-words">{text}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
