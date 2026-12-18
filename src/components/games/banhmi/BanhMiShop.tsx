'use client';

// Quán Bánh Mì Từ Vựng (PR 2): one shift at "Xe Bánh Mì Nhà Mình", for now only on the kit's test
// page (/game-kit-demo, "Thử Quán Bánh Mì Từ Vựng"). The kit's sample words, graded here; nothing is
// saved but the character picked last (the kit's own). The rules are engine/banhmi.ts, the flow
// banhMiFlow.ts (both pure, tested); this file wires them to the kit's parts, the timers and sounds.
//   - 12 items = 4 customers × 3; each item a ticket with a word and 4 trays; right: the item goes
//     into the bread, wrong or time-out: the item stays empty and the right answer shows; nothing
//     else is taken away;
//   - HUD: "Khách n trên 4", "Mục tiêu: n trên 8", the item clock (8/6/5 s by cấp độ);
//   - streak marks 3/5/8 are looks only (steam, a longer line, "Đắt khách!", lanterns); the patience
//     bar, the fuller bread and the praise at the end are looks only too;
//   - the end: "Đắt khách!" or "Hết ca" with the stars, never the word "thua";
//   - nothing moves with prefers-reduced-motion (the kit's fx 'still'): only the states change.

import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { banhMiCustomers, banhMiPatience, banhMiPraise, banhMiSeconds } from '../../../engine/banhmi';
import { countdownBeat, countdownMs, secondsLeft } from '../../../engine/gameKit';
import { initAudio, setMusicEnabled, setSfxEnabled, useSoundSwitches } from '../../../client/audio';
import { play } from '../../../client/sfx';
import { GameFrame, LeaveDialog } from '../kit/GameFrame';
import { useSize } from '../stageKit';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { CountdownBeat, ResultScreen } from '../kit/fight/FlowOverlays';
import { useElapsed, useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { DEMO_QUESTIONS } from '../kit/fight/demoContent';
import HeroGallery from '../kit/fight/HeroGallery';
import { HeroPortrait } from '../kit/fight/heroes';
import { HEROES, heroById, readLastHero, saveLastHero, type HeroId } from '../kit/fight/heroes/heroData';
import {
  BANH_MI_LEVELS,
  CLOSING_MS,
  OPENING_MS,
  PRAISE_MS,
  autoTray,
  banhMiEnd,
  banhMiFlowReduce,
  banhMiFlowStart,
  banhMiHud,
  questionNow,
  shopLook,
  type BankQuestion,
  type BanhMiEvent,
  type BanhMiFlow,
  type TrayQuestion,
} from './banhMiFlow';
import { BANH_MI_CSS, BANH_MI_FLOOR, BANH_MI_GROUND, BANH_MI_SKY, BanhMiSun, Bread, Customer, ItemBadge, LanternGlow, PatienceBar, Steam, WaitingShape, banhMiLayers, type CustomerMood } from './banhMiScene';
import { BANH_MI_SFX, BANH_MI_THEME } from './banhMiMusic';
import { BANH_MI_CUSTOMER_NAMES, BANH_MI_PRAISE, BANH_MI_RULES, BANH_MI_WORDS as W } from './banhMiWords';

/** The kit's sample words are the shift's bank here (PR 3 brings the lesson's own). */
const BANK: readonly BankQuestion[] = DEMO_QUESTIONS;
const BANK_IDS = BANK.map((_, i) => String(i));

const REVEAL_MS = 1100;
const REVEAL_WRONG_MS = 1700;
const AUTO_MS = 900;
const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

interface Reveal {
  /** The item answered (0–11). */
  n: number;
  q: TrayQuestion;
  chosen: number | null;
  at: number;
  left: number;
}

export default function BanhMiShop({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<BanhMiFlow>(() => banhMiFlowStart(undefined, readLastHero(window.localStorage) ?? HEROES[0].id));
  const dispatch = useCallback((e: BanhMiEvent) => setS((prev) => banhMiFlowReduce(prev, e, BANK_IDS)), []);
  const [shiftNo, setShiftNo] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [qAt, setQAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [auto, setAuto] = useState(false);
  const sound = useSoundSwitches();
  const fx = useFxLevel(s.screen === 'play');
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();

  const hero = heroById(s.hero) ?? HEROES[0];
  const seconds = banhMiSeconds(s.level);
  const m = s.shift;
  const asking = s.screen === 'play' && !reveal;
  const live = questionNow(s, BANK);
  const q = reveal ? reveal.q : live;

  // ---- the screens' clocks
  const countFor = useElapsed(s.screenAt, s.screen === 'countdown', 50);
  const qFor = useElapsed(qAt, asking, 200);
  const left = asking ? secondsLeft(seconds, qFor) : reveal ? reveal.left : seconds;
  const waitFor = useElapsed(s.customerAt, s.screen === 'play', fx.level === 'still' ? 1000 : 250);

  useKitMusic(BANH_MI_THEME, s.screen !== 'lobby' && s.screen !== 'result');

  useEffect(() => {
    if (s.screen !== 'opening') return;
    const t = setTimeout(() => dispatch({ type: 'opened', at: performance.now() }), OPENING_MS);
    return () => clearTimeout(t);
  }, [s.screen, s.screenAt, dispatch]);

  const beat = s.screen === 'countdown' ? countdownBeat(countFor) : null;
  useEffect(() => {
    if (beat) play(BANH_MI_SFX.tick);
  }, [beat?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.screen !== 'countdown') return;
    const t = setTimeout(() => {
      play(BANH_MI_SFX.go);
      const at = performance.now();
      setQAt(at);
      setReveal(null);
      dispatch({ type: 'countdown-done', at });
    }, countdownMs());
    return () => clearTimeout(t);
  }, [s.screen, s.screenAt, dispatch]);

  // ---- answering
  const answer = (chosen: number | null) => {
    if (s.screen !== 'play' || reveal || !m || !live) return;
    const right = chosen !== null && chosen === live.right;
    const at = performance.now();
    const n = m.items.length;
    setReveal({ n, q: live, chosen, at, left: secondsLeft(seconds, at - qAt) });
    dispatch(chosen === null ? { type: 'timeout', at } : { type: 'answer', right, at });
    play(right ? BANH_MI_SFX.right : BANH_MI_SFX.miss);
    if (n % 3 === 2) setTimeout(() => play(BANH_MI_SFX.served), 380);
  };
  const answerNow = useRef(answer);
  useEffect(() => {
    answerNow.current = answer;
  });

  // Time up: a time-out.
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => answerNow.current(null), Math.max(0, seconds * 1000 - (performance.now() - qAt)));
    return () => clearTimeout(t);
  }, [asking, qAt, seconds]);

  // Keys 1–4 / A–D.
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

  // "Máy chơi thử": the computer plays the shift (banhMiBot by cấp độ).
  useEffect(() => {
    if (!asking || !auto || !live || !m) return;
    const t = setTimeout(() => answerNow.current(autoTray(s.seed, s.level, m.items.length, live.right, live.options.length)), AUTO_MS);
    return () => clearTimeout(t);
  }, [asking, auto, qAt, live, m, s.seed, s.level]);

  // The next item after the reveal (a wrong one stays longer, to read the right answer).
  useEffect(() => {
    if (!reveal || s.screen !== 'play') return;
    const wrong = reveal.chosen === null || reveal.chosen !== reveal.q.right;
    const due = reveal.at + (wrong ? REVEAL_WRONG_MS : REVEAL_MS);
    const t = setTimeout(() => {
      setReveal(null);
      setQAt(performance.now());
    }, Math.max(0, due - performance.now()));
    return () => clearTimeout(t);
  }, [reveal, s.screen]);

  // ---- the end: "HẾT CA!", the customers' praise, the result
  const end = banhMiEnd(s);
  useEffect(() => {
    if (s.screen !== 'closing') return;
    const a = setTimeout(() => play(end?.won ? BANH_MI_SFX.won : BANH_MI_SFX.over), 300);
    const b = setTimeout(() => dispatch({ type: 'closing-done', at: performance.now() }), CLOSING_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [s.screen, s.screenAt, end?.won, dispatch]);
  useEffect(() => {
    if (s.screen !== 'praise') return;
    const t = setTimeout(() => dispatch({ type: 'praise-done', at: performance.now() }), PRAISE_MS);
    return () => clearTimeout(t);
  }, [s.screen, s.screenAt, dispatch]);

  // ---- what the counter shows
  const layers = useMemo(() => banhMiLayers(), []);
  const customers = m ? banhMiCustomers(m) : [];
  const shownIdx = reveal ? Math.floor(reveal.n / 3) : Math.min(3, Math.floor((m?.items.length ?? 0) / 3));
  const cust = customers[shownIdx];
  const patience = banhMiPatience(waitFor, seconds);
  const lastRight = reveal ? reveal.chosen !== null && reveal.chosen === reveal.q.right : null;
  const mood: CustomerMood = reveal ? (reveal.n % 3 === 2 && cust?.hearts ? (cust.hearts >= 2 ? 'wave' : 'smile') : lastRight ? 'smile' : 'frown') : patience.mood === 'bored' ? 'bored' : 'wait';
  const look = shopLook(m?.streak ?? 0);
  const inShift = s.screen === 'countdown' || s.screen === 'play' || s.screen === 'closing';
  const hud = banhMiHud(s);

  const reserve = (panelH || 260) + 18;
  const floorY = Math.round(Math.max(size.h * 0.42, Math.min(size.h * 0.62, size.h - reserve)));
  const custW = Math.min(118, Math.max(86, size.w * 0.26));
  const breadW = Math.min(220, Math.max(140, size.w * 0.42));

  const start = () => {
    initAudio();
    setShiftNo((r) => r + 1);
    setReveal(null);
    dispatch({ type: 'start', at: performance.now(), seed: `banh-mi-demo:${shiftNo + 1}` });
  };
  const pickHero = (id: string) => {
    saveLastHero(window.localStorage, id as HeroId);
    dispatch({ type: 'pick-hero', hero: id });
  };

  const corner = <CornerButtons music={sound.music} sfx={sound.sfx} onMusic={() => setMusicEnabled(!sound.music)} onSfx={() => setSfxEnabled(!sound.sfx)} onLeave={s.screen === 'lobby' ? undefined : () => setLeaving(true)} />;

  const stage = inShift && m && cust && (
    <div className="absolute inset-0" data-counter>
      {look.lanterns && (
        <div className="absolute left-2 top-24 flex w-[calc(100%-1rem)] justify-between" data-look-lanterns>
          <LanternGlow />
          <LanternGlow />
        </div>
      )}
      {look.steam && (
        <div className="absolute" style={{ left: 12, top: floorY - 150 }} data-look-steam>
          <Steam fx={fx.level} />
        </div>
      )}
      {/* the line behind the customer: longer with the streak */}
      <div className="absolute flex items-end gap-0.5" style={{ right: 6, top: floorY - 90 }} data-queue={look.queue}>
        {Array.from({ length: look.queue }, (_, i) => (
          <WaitingShape key={i} kind={shownIdx + i + 1} size={34} />
        ))}
      </div>
      {/* the seller (the student's character in an apron) */}
      <div className="absolute flex flex-col items-center" style={{ left: 6, top: floorY - 92 }} data-seller={hero.id}>
        <HeroPortrait id={hero.id as HeroId} size={size.w < 400 ? 58 : 72} lite={fx.level !== 'full'} />
        <svg viewBox="0 0 60 30" width={size.w < 400 ? 50 : 62} height={size.w < 400 ? 25 : 31} aria-hidden className="-mt-2">
          <path d="M10 0 H50 L56 30 H4 Z" fill="#fff7ed" stroke="#7c4a2a" strokeWidth="3" />
          <rect x="24" y="8" width="12" height="9" rx="2" fill="#fdba74" />
        </svg>
      </div>
      {/* the customer at the counter, the patience bar over the head */}
      <div key={`c${shownIdx}`} className={`absolute flex flex-col items-center ${fx.level === 'still' ? '' : 'bm-step'}`} style={{ right: Math.max(8, size.w * 0.06), top: floorY - (custW * 170) / 120 + 8 }} data-customer-now={shownIdx}>
        <PatienceBar left={patience.left} label={W.patienceLabel} fx={fx.level} />
        <Customer kind={shownIdx} mood={mood} size={custW} />
      </div>
      {/* the bread on the counter */}
      <div className="absolute" style={{ left: '50%', top: floorY - (breadW * 110) / 200 + 18, transform: 'translateX(-50%)' }} data-bread-box>
        <Bread items={cust.items} filling={cust.filling} style={cust.style} flyKey={reveal && lastRight ? reveal.n % 3 : null} fx={fx.level} width={breadW} />
      </div>
      {reveal && lastRight && (
        <div key={`b${reveal.n}`} className={`absolute ${fx.level === 'still' ? '' : 'bm-pop'}`} style={{ left: '50%', top: floorY - (breadW * 110) / 200 - 30, transform: 'translateX(-50%)' }} aria-hidden>
          <ItemBadge style={cust.style} />
        </div>
      )}
    </div>
  );

  return (
    <GameFrame
      bg="bg-[#7c4a2a]"
      label={W.frame}
      dialogs={
        leaving && (
          <LeaveDialog
            title={W.leaveTitle}
            body={W.leaveBody}
            idPrefix="bm"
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
      <style>{FIGHT_CSS + BANH_MI_CSS}</style>
      <div ref={frameRef} className="absolute inset-0 overflow-hidden" data-banh-mi data-kit-screen={s.screen} data-fx={fx.level}>
        <ParallaxScene layers={layers} sky={BANH_MI_SKY} skyArt={<BanhMiSun />} fx={fx.level} ground={{ px: floorY, share: BANH_MI_GROUND, floor: BANH_MI_FLOOR }} stage={stage || undefined}>
          <div className="absolute inset-0 flex flex-col">
            <div className="relative z-30 flex items-start justify-between gap-2 px-2 pt-2 sm:px-4 sm:pt-3">
              {inShift && m ? (
                <div className="flex min-w-0 flex-wrap gap-1.5" data-hud>
                  <span className="rounded-full bg-slate-950/85 px-3 py-1 text-sm font-black text-white ring-1 ring-white/30" data-hud-customer>
                    {hud.customer}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-sm font-black ring-1 ${hud.goalMet ? 'bg-emerald-300 text-emerald-950 ring-emerald-100' : 'bg-amber-200 text-slate-950 ring-amber-50'}`} data-hud-goal>
                    {hud.goalMet ? W.goalDone : hud.goal}
                  </span>
                  {look.sign && (
                    <span className={`rounded-full bg-rose-600 px-3 py-1 text-sm font-black text-white ring-2 ring-amber-200 ${fx.level === 'still' ? '' : 'bm-pop'}`} data-look-sign>
                      {W.busy}
                    </span>
                  )}
                </div>
              ) : (
                <span />
              )}
              <div className="shrink-0">{corner}</div>
            </div>
            <div className="min-h-0 flex-1" />
            {s.screen === 'play' && m && q && (
              <TicketPanel
                q={q}
                item={hud.item}
                seconds={seconds}
                left={left}
                running={asking}
                qKey={`${shiftNo}-${m.items.length}-${qAt}`}
                reveal={reveal}
                locked={!asking || auto}
                onPick={(i) => answer(i)}
                still={fx.level === 'still'}
                panelRef={panelRef}
              />
            )}
          </div>
          {inShift && m && <StreakBadge streak={m.streak} markKey={m.streak} />}
          {s.screen === 'opening' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="polite" data-screen="opening">
              <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-3xl font-black text-amber-200 ring-2 ring-amber-300 ${fx.level === 'still' ? '' : 'bm-pop'}`} style={{ fontFamily: 'var(--font-display)' }}>
                {W.opening}
              </span>
            </div>
          )}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {s.screen === 'closing' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status" aria-live="assertive" data-screen="closing">
              <span className={`rounded-2xl bg-slate-950/85 px-6 py-3 text-5xl font-black tracking-wide text-amber-200 ring-2 ring-amber-300 ${fx.level === 'still' ? '' : 'bm-pop'}`} style={{ fontFamily: 'var(--font-display)' }}>
                {W.closing}
              </span>
            </div>
          )}
          {s.screen === 'praise' && m && <PraiseScreen s={s} onDone={() => dispatch({ type: 'praise-done', at: performance.now() })} still={fx.level === 'still'} />}
          {s.screen === 'result' && m && end && (
            <ResultScreen
              result={end.won ? 'won' : 'lost'}
              title={end.title}
              stars={end.stars}
              correct={m.correct}
              answered={m.items.length}
              total={m.items.length}
              timeMs={(s.endedAt ?? s.startedAt) - s.startedAt}
              best={m.best}
              ending="out"
              againLabel={W.again}
              changeLabel={W.changeLevel}
              note={
                <div className="space-y-1 text-center text-base font-bold text-white">
                  <p data-result-hearts>{W.heartsLine(banhMiPraise(m).map((p) => p.hearts))}</p>
                  {!end.won && <p>{W.shiftOverNote}</p>}
                </div>
              }
              onAgain={() => {
                setShiftNo((r) => r + 1);
                setReveal(null);
                dispatch({ type: 'again', at: performance.now(), seed: `banh-mi-demo:${shiftNo + 1}` });
              }}
              onChangeLevel={() => dispatch({ type: 'change-level', at: performance.now() })}
            />
          )}
          {s.screen === 'lobby' && (
            <LobbyScreen
              title={W.title}
              subtitle={W.subtitle}
              levels={BANH_MI_LEVELS}
              level={s.level}
              onLevel={(id) => dispatch({ type: 'pick-level', level: id })}
              heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
              hero={s.hero}
              onHero={pickHero}
              onGallery={() => setGallery(true)}
              rules={BANH_MI_RULES}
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
                    data-banh-mi-auto
                  >
                    {auto ? W.autoOn : W.autoOff}
                  </button>
                  <p className="text-sm text-slate-100">{W.autoNote}</p>
                  <button type="button" onClick={onExit} className="min-h-11 w-full rounded-2xl bg-slate-800 px-3 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white" data-banh-mi-exit>
                    {W.back}
                  </button>
                </div>
              }
            />
          )}
          {s.screen === 'lobby' && gallery && <HeroGallery hero={hero.id} onHero={pickHero} onClose={() => setGallery(false)} fx={fx.level} />}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}

// ------------------------------------------------------------------------- the ticket and the trays

export function TicketPanel({ panelRef, ...p }: {
  q: TrayQuestion;
  item: string;
  seconds: number;
  left: number;
  running: boolean;
  qKey: string;
  reveal: Reveal | null;
  locked: boolean;
  onPick: (i: number) => void;
  still: boolean;
  panelRef?: Ref<HTMLDivElement>;
}) {
  const graded = p.reveal !== null;
  const gotIt = graded && p.reveal!.chosen === p.q.right;
  const pct = Math.round((Math.max(0, p.left) / Math.max(1, p.seconds)) * 100);
  return (
    <div ref={panelRef} className="relative z-20 mx-auto w-full max-w-xl px-2 pb-2 sm:px-4 sm:pb-4" data-ticket>
      <div className="rounded-3xl bg-[#fff7ed] p-3 text-slate-950 shadow-xl ring-4 ring-[#7c4a2a] sm:p-4">
        <div className="flex items-center justify-between gap-2 text-sm font-black text-[#7c2d12]">
          <span>{W.kind}</span>
          <span className="tabular-nums" data-ticket-item>
            {p.item}
          </span>
          <span className="tabular-nums" aria-label={W.seconds(p.left)} data-ticket-clock>
            {W.seconds(p.left)}
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#fed7aa]" aria-hidden>
          <div key={p.qKey} className={`h-full rounded-full ${p.left <= 2 ? 'bg-rose-600' : 'bg-[#c2410c]'} ${p.still ? '' : 'transition-[width] duration-200 ease-linear'}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 break-words text-center text-2xl font-black leading-tight sm:text-3xl" lang={p.q.direction === 'vi-en' ? 'vi' : 'en'} data-ticket-word>
          {p.q.word}
        </p>
        {p.q.ipa && p.q.direction === 'en-vi' && <p className="text-center text-base font-semibold text-slate-700">{p.q.ipa}</p>}
        <p className="text-center text-base text-slate-800">{p.q.prompt}</p>
        <div className="mt-1 min-h-6 text-center text-base font-bold" role="status" aria-live="polite" data-ticket-verdict={graded ? (gotIt ? 'right' : 'wrong') : 'none'}>
          {graded &&
            (gotIt ? (
              <span className="text-emerald-800">{W.right}</span>
            ) : (
              <span className="text-rose-800">
                {p.reveal!.chosen === null ? W.timeout : W.wrong} · {W.answerWas(p.q.options[p.q.right])}
              </span>
            ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={W.kind}>
          {p.q.options.map((text, i) => {
            const isRight = graded && i === p.q.right;
            const isWrongPick = graded && p.reveal!.chosen === i && !isRight;
            const tone = isRight ? 'bg-emerald-700 text-white ring-emerald-950' : isWrongPick ? 'bg-rose-700 text-white ring-rose-950' : 'bg-white text-slate-950 ring-[#c2410c]';
            return (
              <button
                key={`${p.qKey}-${i}`}
                type="button"
                disabled={p.locked}
                onClick={() => p.onPick(i)}
                aria-label={`${W.trayLabel(i + 1)}: ${text}`}
                className={`flex min-h-12 items-center gap-2 rounded-2xl px-2.5 py-2 text-left text-base font-bold leading-snug ring-2 outline-none focus-visible:ring-4 focus-visible:ring-sky-700 disabled:cursor-default ${tone}`}
                data-tray={i}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7c2d12] text-sm font-black text-white" aria-hidden>
                  {i + 1}
                </span>
                <span className="min-w-0 break-words">{text}</span>
              </button>
            );
          })}
        </div>
        {graded && !gotIt && <p className="mt-1.5 text-center text-sm font-semibold text-slate-800">{W.emptyItem}</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------- the praise

function PraiseScreen({ s, onDone, still }: { s: BanhMiFlow; onDone: () => void; still: boolean }) {
  const praise = s.shift ? banhMiPraise(s.shift) : [];
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-slate-950/60" data-screen="praise">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-3 px-3 py-6">
        <h2 className="text-center text-2xl font-black text-white" style={{ fontFamily: 'var(--font-display)' }}>
          {W.praiseTitle}
        </h2>
        <ul className="grid grid-cols-2 gap-2">
          {praise.map((p) => (
            <li key={p.index} className={`flex flex-col items-center rounded-2xl bg-[#fff7ed] p-2 text-center text-slate-950 ring-2 ring-[#7c4a2a] ${still ? '' : 'bm-pop'}`} style={still ? undefined : { animationDelay: `${p.index * 0.15}s` }} data-praise={p.kind}>
              <Customer kind={p.index} mood={p.kind === 'cheer' ? 'smile' : 'wave'} size={60} />
              <span className="text-sm font-bold text-slate-800">{BANH_MI_CUSTOMER_NAMES[p.index]}</span>
              <span className="text-base font-black text-rose-700" aria-label={W.heartsLabel(p.hearts)}>
                {'♥'.repeat(p.hearts)}
              </span>
              <span className="text-base font-semibold leading-snug">{BANH_MI_PRAISE[p.kind][p.index % BANH_MI_PRAISE[p.kind].length]}</span>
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
