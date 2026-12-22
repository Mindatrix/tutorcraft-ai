'use client';

// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 2: one match on the village's rice field, for now only
// on the kit's test page (/game-kit-demo, "Thử Cắm Cờ Đồng Làng"). The kit's sample words, graded
// here; nothing is saved but the character picked last (the kit's own). The rules are
// engine/fieldclaim.ts, the flow fieldClaimFlow.ts, the sizes fieldClaimLayout.ts (all pure,
// tested); this file wires them to the kit's parts, the timers and the sounds.
//   - the demo is always 5 minutes (N2); the last 60 s are the deciding round (banner, red clock, drum);
//   - the game aims at an allowed cell itself; a tap on another allowed cell changes it (Q3);
//   - multiple choice on 4 trays of its own (16 px, 48 px high, 2 × 2);
//   - HUD: the time left, both teams' cells, the streak; the corner buttons (music, sounds, leave);
//   - nothing moves with prefers-reduced-motion (the kit's fx 'still'): only the states change.

import { useCallback, useEffect, useRef, useState } from 'react';
import { countdownBeat, countdownMs, secondsLeft } from '../../../engine/gameKit';
import { FIELD_CELLS, fieldClaimIsHome, fieldClaimTargets } from '../../../engine/fieldclaim';
import { initAudio, setMusicEnabled, setSfxEnabled, useSoundSwitches } from '../../../client/audio';
import { play } from '../../../client/sfx';
import { GameFrame, LeaveDialog } from '../kit/GameFrame';
import { useSize } from '../stageKit';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { CountdownBeat, ResultScreen } from '../kit/fight/FlowOverlays';
import { useElapsed, useFxLevel } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { DEMO_QUESTIONS } from '../kit/fight/demoContent';
import type { KitQuestion } from '../kit/fight/QuestionPanel';
import HeroGallery from '../kit/fight/HeroGallery';
import { HeroPortrait } from '../kit/fight/heroes';
import { HEROES, heroById, readLastHero, saveLastHero, type HeroId } from '../kit/fight/heroes/heroData';
import {
  ENDING_MS,
  FIELD_LEVELS,
  MATCHING_MS,
  aimNow,
  autoTray,
  fieldEnd,
  fieldFlowReduce,
  fieldFlowStart,
  fieldHud,
  fieldSeconds,
  foeFor,
  myLastMove,
  questionNo,
  revealLine,
  wordAt,
  type FieldEvent,
  type FieldFlow,
} from './fieldClaimFlow';
import { CELL_GAP, HUD_GAP, HUD_H, PANEL_GAP, PANEL_H, fieldClaimLayout } from './fieldClaimLayout';
import { CellArt, FIELD_CSS, FieldBackdrop, TeamPatterns, teamLook } from './fieldClaimScene';
import { FIELD_DECIDER_THEME, FIELD_SFX, FIELD_THEME } from './fieldClaimMusic';
import { FIELD_RULES, FIELD_WORDS as W } from './fieldClaimWords';

/** A sample question with its right option (the kit's bank; PR 3 brings the lesson's own). */
type BankQuestion = KitQuestion & { right: number };
const BANK: readonly BankQuestion[] = DEMO_QUESTIONS;
const BANK_IDS = BANK.map((_, i) => String(i));
const HERO_IDS = HEROES.map((h) => h.id);

const REVEAL_MS = 1000;
const REVEAL_WRONG_MS = 1600;
const AUTO_MS = 900;
const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

interface Reveal {
  n: number;
  q: BankQuestion;
  chosen: number | null;
  at: number;
  line: string;
  right: boolean;
}

export default function CamCoDongLang({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<FieldFlow>(() => fieldFlowStart(undefined, readLastHero(window.localStorage) ?? HEROES[0].id));
  const dispatch = useCallback((e: FieldEvent) => setS((prev) => fieldFlowReduce(prev, e, BANK_IDS)), []);
  const [matchNo, setMatchNo] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [qAt, setQAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [auto, setAuto] = useState(false);
  const sound = useSoundSwitches();
  const fx = useFxLevel(s.screen === 'play');
  const [frameRef, size] = useSize({ w: 360, h: 640 });

  const hero = heroById(s.hero) ?? HEROES[0];
  const foe = heroById(s.foe) ?? HEROES[1];
  const looks = [teamLook(hero.id), teamLook(foe.id)];
  const seconds = fieldSeconds(s.level);
  const f = s.field;
  const asking = s.screen === 'play' && !reveal && !!f && !f.ending;
  const n = questionNo(s);
  const wordId = wordAt(BANK_IDS, s.seed, n);
  const live = wordId === null ? null : (BANK[Number(wordId)] ?? null);
  const q = reveal ? reveal.q : live;
  const aim = asking ? aimNow(s) : null;
  const targets = asking && f ? fieldClaimTargets(f, 0) : [];
  const layout = fieldClaimLayout(size.w, size.h);

  // ---- the clocks
  const playFor = useElapsed(s.startedAt, s.screen === 'play', 250);
  const now = s.startedAt + playFor;
  const countFor = useElapsed(s.screenAt, s.screen === 'countdown', 50);
  const qFor = useElapsed(qAt, asking, 200);
  const left = asking ? secondsLeft(seconds, qFor) : seconds;
  const hud = fieldHud(s, now);

  useKitMusic(hud?.decider ? FIELD_DECIDER_THEME : FIELD_THEME, s.screen === 'countdown' || s.screen === 'play');

  // The match's own clock: a timer for the end; the engine decides, from the time passed in.
  const endsAt = s.screen === 'play' && f ? s.startedAt + f.endsAt : null;
  useEffect(() => {
    if (endsAt === null) return;
    const id = setTimeout(() => dispatch({ type: 'tick', at: performance.now() }), Math.max(0, endsAt - performance.now()) + 20);
    return () => clearTimeout(id);
  }, [endsAt, dispatch]);
  const deciderOn = !!hud?.decider;
  useEffect(() => {
    if (deciderOn) play(FIELD_SFX.decider);
  }, [deciderOn]);

  useEffect(() => {
    if (s.screen !== 'matching') return;
    const id = setTimeout(() => dispatch({ type: 'matched', at: performance.now() }), MATCHING_MS);
    return () => clearTimeout(id);
  }, [s.screen, s.screenAt, dispatch]);

  const beat = s.screen === 'countdown' ? countdownBeat(countFor) : null;
  useEffect(() => {
    if (beat) play(FIELD_SFX.tick);
  }, [beat?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.screen !== 'countdown') return;
    const id = setTimeout(() => {
      play(FIELD_SFX.go);
      const at = performance.now();
      setQAt(at);
      setReveal(null);
      dispatch({ type: 'countdown-done', at });
    }, countdownMs());
    return () => clearTimeout(id);
  }, [s.screen, s.screenAt, dispatch]);

  // ---- answering: the reducer plays the student's move and Bạn Máy's; the line comes from the result.
  const answer = (chosen: number | null) => {
    if (!asking || !live) return;
    const at = performance.now();
    const right = chosen !== null && chosen === live.right;
    const e: FieldEvent = chosen === null ? { type: 'timeout', at } : { type: 'answer', right, at };
    const next = fieldFlowReduce(s, e, BANK_IDS);
    const move = myLastMove(next.field);
    setReveal({ n, q: live, chosen, at, right, line: revealLine(next.field?.turn !== f?.turn ? move : null, chosen === null, live.options[live.right]) });
    dispatch(e);
    if (!right) play(FIELD_SFX.miss);
    else play(move?.fortress ? FIELD_SFX.fort : move?.result === 'hit' ? FIELD_SFX.hit : FIELD_SFX.took);
  };
  const answerNow = useRef(answer);
  useEffect(() => {
    answerNow.current = answer;
  });

  useEffect(() => {
    if (!asking) return;
    const id = setTimeout(() => answerNow.current(null), Math.max(0, seconds * 1000 - (performance.now() - qAt)));
    return () => clearTimeout(id);
  }, [asking, qAt, seconds]);

  useEffect(() => {
    if (!asking || auto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      const i = KEYS[e.key.toLowerCase()];
      if (i === undefined || !live || i >= live.options.length) return;
      e.preventDefault();
      answerNow.current(i);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asking, auto, live]);

  // "Máy chơi thử": the computer answers for the student (the game's own aim).
  useEffect(() => {
    if (!asking || !auto || !live) return;
    const id = setTimeout(() => answerNow.current(autoTray(s.seed, s.level, n, live.right, live.options.length)), AUTO_MS);
    return () => clearTimeout(id);
  }, [asking, auto, qAt, live, n, s.seed, s.level]);

  useEffect(() => {
    if (!reveal || s.screen !== 'play') return;
    const due = reveal.at + (reveal.right ? REVEAL_MS : REVEAL_WRONG_MS);
    const id = setTimeout(() => {
      setReveal(null);
      setQAt(performance.now());
    }, Math.max(0, due - performance.now()));
    return () => clearTimeout(id);
  }, [reveal, s.screen]);

  // ---- the end: the big word over the field, then the result
  const end = fieldEnd(s);
  useEffect(() => {
    if (s.screen !== 'ending') return;
    const a = setTimeout(() => play(end?.result === 'won' ? FIELD_SFX.won : FIELD_SFX.over), 250);
    const b = setTimeout(() => dispatch({ type: 'ending-done', at: performance.now() }), ENDING_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [s.screen, s.screenAt, end?.result, dispatch]);

  const newSeed = () => `field-demo:${matchNo + 1}`;
  const start = () => {
    initAudio();
    const seed = newSeed();
    setMatchNo((r) => r + 1);
    setReveal(null);
    dispatch({ type: 'start', at: performance.now(), seed, foe: foeFor(s.hero, HERO_IDS, seed) });
  };
  const pickHero = (id: string) => {
    saveLastHero(window.localStorage, id as HeroId);
    dispatch({ type: 'pick-hero', hero: id });
  };

  const corner = <CornerButtons music={sound.music} sfx={sound.sfx} onMusic={() => setMusicEnabled(!sound.music)} onSfx={() => setSfxEnabled(!sound.sfx)} onLeave={s.screen === 'lobby' ? undefined : () => setLeaving(true)} />;
  const onField = s.screen === 'matching' || s.screen === 'countdown' || s.screen === 'play' || s.screen === 'ending';
  const fresh = new Map<number, 'took' | 'hit' | 'fort'>();
  if (reveal) for (const m of f?.last ?? []) if (m.cell !== null) fresh.set(m.cell, m.fortress ? 'fort' : m.result === 'took' ? 'took' : 'hit');

  return (
    <GameFrame
      bg="bg-[#6fa35a]"
      label={W.frame}
      dialogs={
        leaving && (
          <LeaveDialog
            title={W.leaveTitle}
            body={W.leaveBody}
            idPrefix="fc"
            onStay={() => setLeaving(false)}
            onLeave={() => {
              setLeaving(false);
              setReveal(null);
              dispatch({ type: 'leave', at: performance.now() });
            }}
          />
        )
      }
    >
      <style>{FIGHT_CSS + FIELD_CSS}</style>
      <div ref={frameRef} className="absolute inset-0 overflow-hidden" data-field-claim data-kit-screen={s.screen} data-fx={fx.level}>
        <FieldBackdrop fx={fx.level} />
        <TeamPatterns looks={looks} />
        <div className="absolute inset-0 flex flex-col items-center">
          {/* HUD: the time left, both teams' cells, the streak; the corner buttons */}
          <div className="relative z-30 flex w-full items-center justify-between gap-2 px-2" style={{ height: HUD_H, marginTop: 0 }}>
            {onField && hud ? (
              <div className="flex min-w-0 items-center gap-1.5" data-hud>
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
            ) : (
              <span />
            )}
            <div className="shrink-0">{corner}</div>
          </div>
          {onField && f && (
            <div className="relative z-10 grid" role="group" aria-label={W.boardLabel} style={{ marginTop: HUD_GAP, width: layout.board, gridTemplateColumns: `repeat(6, ${layout.cell}px)`, gap: CELL_GAP }} data-board data-cell={layout.cell}>
              {Array.from({ length: FIELD_CELLS }, (_, i) => {
                const cell = f.cells[i];
                const allowed = targets.includes(i);
                const aimed = aim === i;
                const home = fieldClaimIsHome(f, i);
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
                    disabled={!allowed || auto}
                    onClick={() => dispatch({ type: 'aim', cell: i })}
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
          )}
          <div className="min-h-0 flex-1" />
          {s.screen === 'play' && f && q && (
            <FieldTrays
              q={q}
              seconds={seconds}
              left={reveal ? 0 : left}
              reveal={reveal}
              locked={!asking || auto}
              onPick={(i) => answer(i)}
              hint={asking && targets.length > 1 ? W.aimHint : W.prompt}
              qKey={`${matchNo}-${n}-${qAt}`}
              still={fx.level === 'still'}
            />
          )}
        </div>
        {onField && f && <StreakBadge streak={f.streak[0]} markKey={f.streak[0]} />}
        {hud?.banner && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center" role="status" aria-live="assertive" data-decider-banner>
            <span className={`rounded-2xl bg-rose-800 px-5 py-2 text-3xl font-black tracking-wide text-white ring-4 ring-amber-200 ${fx.level === 'still' ? '' : 'fc-banner'}`} style={{ fontFamily: 'var(--font-display)' }}>
              {W.decider}
            </span>
          </div>
        )}
        {s.screen === 'matching' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/55" role="status" aria-live="polite" data-screen="matching">
            <HeroPortrait id={foe.id as HeroId} size={96} lite={fx.level !== 'full'} />
            <span className="rounded-2xl bg-slate-950/90 px-5 py-2 text-xl font-black text-white ring-2 ring-white/40">{W.matched(foe.name)}</span>
          </div>
        )}
        {beat && <CountdownBeat label={beat.label} index={beat.index} />}
        {s.screen === 'ending' && end && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="assertive" data-screen="ending">
            <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-5xl font-black tracking-wide text-amber-200 ring-2 ring-amber-300 ${fx.level === 'still' ? '' : 'fc-banner'}`} style={{ fontFamily: 'var(--font-display)' }}>
              {end.word}
            </span>
          </div>
        )}
        {s.screen === 'result' && f && end && (
          <ResultScreen
            result={end.result}
            title={end.title}
            stars={end.stars}
            correct={f.correct[0]}
            answered={f.answered[0]}
            total={f.answered[0]}
            timeMs={(s.endedAt ?? s.startedAt) - s.startedAt}
            best={f.best[0]}
            ending="out"
            againLabel={W.again}
            changeLabel={W.changeLevel}
            note={
              <div className="space-y-1 text-center text-base font-bold text-white">
                <p data-result-cells>{W.resultCells(end.me, end.bot)}</p>
                <p data-result-forts>{W.resultForts(end.forts)}</p>
              </div>
            }
            onAgain={() => {
              const seed = newSeed();
              setMatchNo((r) => r + 1);
              setReveal(null);
              dispatch({ type: 'again', at: performance.now(), seed, foe: foeFor(s.hero, HERO_IDS, seed) });
            }}
            onChangeLevel={() => dispatch({ type: 'change-level', at: performance.now() })}
          />
        )}
        {s.screen === 'lobby' && (
          <LobbyScreen
            title={W.title}
            subtitle={W.subtitle}
            levels={FIELD_LEVELS}
            level={s.level}
            onLevel={(id) => dispatch({ type: 'pick-level', level: id })}
            heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
            hero={s.hero}
            onHero={pickHero}
            onGallery={() => setGallery(true)}
            rules={FIELD_RULES}
            startLabel={W.start}
            onStart={start}
            lite={fx.lite}
            onLite={fx.setLite}
            extra={
              <div className="space-y-2">
                <button
                  type="button"
                  aria-pressed={auto}
                  onClick={() => setAuto((a) => !a)}
                  className={`min-h-11 w-full rounded-2xl px-3 text-base font-bold outline-none ring-2 focus-visible:ring-white ${auto ? 'bg-amber-300 text-slate-950 ring-amber-100' : 'bg-slate-800 text-white ring-white/15'}`}
                  data-field-auto
                >
                  {auto ? W.autoOn : W.autoOff}
                </button>
                <p className="text-sm text-slate-100">{W.autoNote}</p>
                <button type="button" onClick={onExit} className="min-h-11 w-full rounded-2xl bg-slate-800 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white" data-field-exit>
                  {W.back}
                </button>
              </div>
            }
          />
        )}
        {s.screen === 'lobby' && gallery && <HeroGallery hero={hero.id} onHero={pickHero} onClose={() => setGallery(false)} fx={fx.level} />}
      </div>
    </GameFrame>
  );
}

// ------------------------------------------------------------------------- the question and the trays

/** The question panel: a fixed height (PANEL_H) so the field always keeps its room (fieldClaimLayout). */
function FieldTrays(p: { q: BankQuestion; seconds: number; left: number; reveal: Reveal | null; locked: boolean; onPick: (i: number) => void; hint: string; qKey: string; still: boolean }) {
  const graded = p.reveal !== null;
  const pct = Math.round((Math.max(0, p.left) / Math.max(1, p.seconds)) * 100);
  return (
    <div className="relative z-20 w-full max-w-xl px-2" style={{ height: PANEL_H, marginBottom: PANEL_GAP, marginTop: PANEL_GAP }} data-field-panel>
      <div className="flex h-full flex-col rounded-3xl bg-[#fffbeb] p-2.5 text-[#1c1917] shadow-xl ring-4 ring-[#78350f]">
        <div className="flex h-[22px] items-center justify-between gap-2 text-base font-black leading-none text-[#78350f]">
          <span>{W.kind}</span>
          <span className="tabular-nums" aria-label={W.seconds(p.left)} data-field-clock>
            {W.seconds(p.left)}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-[#fde68a]" aria-hidden>
          <div key={p.qKey} className={`h-full rounded-full ${p.left <= 2 ? 'bg-rose-700' : 'bg-[#b45309]'} ${p.still ? '' : 'transition-[width] duration-200 ease-linear'}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="h-8 truncate text-center text-2xl font-black leading-8" lang="en" data-field-word>
          {p.q.word}
        </p>
        <p className="h-6 truncate text-center text-base font-bold leading-6" role="status" aria-live="polite" data-field-verdict={graded ? (p.reveal!.right ? 'right' : 'wrong') : 'none'}>
          {graded ? <span className={p.reveal!.right ? 'text-emerald-800' : 'text-rose-800'}>{p.reveal!.line}</span> : <span className="text-slate-800">{p.hint}</span>}
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label={W.kind}>
          {p.q.options.slice(0, 4).map((text, i) => {
            const isRight = graded && i === p.q.right;
            const isWrongPick = graded && p.reveal!.chosen === i && !isRight;
            const tone = isRight ? 'bg-emerald-700 text-white ring-emerald-950' : isWrongPick ? 'bg-rose-700 text-white ring-rose-950' : 'bg-white text-[#1c1917] ring-[#b45309]';
            return (
              <button
                key={`${p.qKey}-${i}`}
                type="button"
                disabled={p.locked}
                onClick={() => p.onPick(i)}
                aria-label={`${W.trayLabel(i + 1)}: ${text}`}
                className={`flex h-12 min-w-0 items-center gap-2 rounded-2xl px-2.5 text-left text-base font-bold leading-tight ring-2 outline-none focus-visible:ring-4 focus-visible:ring-sky-700 disabled:cursor-default ${tone}`}
                data-tray={i}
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
