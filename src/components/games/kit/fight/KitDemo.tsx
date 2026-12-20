'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import {
  DEFAULT_SECONDS,
  KO_HOLD_MS,
  KO_SLOW_MS,
  answerStep,
  countdownBeat,
  countdownMs,
  formatClock,
  kitReduce,
  kitStart,
  loserOf,
  secondsLeft,
  streakLook,
  type KitEvent,
  type KitState,
} from '../../../../engine/gameKit';
import { initAudio, setMusicEnabled, setSfxEnabled, useSoundSwitches } from '../../../../client/audio';
import { play } from '../../../../client/sfx';
import { load, save } from '../../../../client/storage';
import { GameFrame, LeaveDialog } from '../GameFrame';
import { useSize } from '../../stageKit';
import { FIGHT_CSS } from './fightCss';
import ParallaxScene from './ParallaxScene';
import { MEADOW_GROUND, MEADOW_LEAVES, MEADOW_SKY, MeadowSun, meadowLayers } from './meadowScene';
import FightStage, { StrongFlash, fighterSpots, type FightAct } from './FightStage';
import FightHud, { CornerButtons, StreakBadge } from './FightHud';
import QuestionPanel from './QuestionPanel';
import LobbyScreen, { type KitBoardRow } from './LobbyScreen';
import { CountdownBeat, KoOverlay, MatchingStatus, ResultScreen } from './FlowOverlays';
import { useActPoses, useElapsed, useFxLevel, useHeight } from './useFightKit';
import { useKitMusic } from './kitMusic';
import { DEMO_BOARD_BOTS, DEMO_LEVELS, DEMO_QUESTIONS, DEMO_RULES, DEMO_THEME } from './demoContent';
import HeroGallery from './HeroGallery';
import { HeroPortrait } from './heroes';
import { HEROES, heroById, pickFoeHero, readLastHero, saveLastHero, type HeroId } from './heroes/heroData';

// The game kit's test page (/game-kit-demo, internal, 10/12/2026): the whole flow with the shared
// parts only, on the sample meadow, with sample words. 11/12/2026: the four characters of our own;
// the computer plays one of the other three; "Xem các trạng thái" shows each one's five states. The
// answers are graded here (a real game grades on the server); nothing is saved but the board's best
// and the last character picked, on this device.

const FOUND_MS = 1500;
const MATCHED_MS = 2500;
/** How long the graded answer stays before the next question. */
const REVEAL_MS = 1100;
const REVEAL_STRONG_MS = 1400;
/** Room kept for the HUD on top (px). */
const HUD_ROOM = 112;
const BOARD_KEY = 'tc:kit-demo-board';

interface Reveal {
  q: number;
  chosen: number | null;
  right: number;
  /** Seconds that were left (the bar stays there). */
  left: number;
}

interface BestRow {
  level: number;
  stars: 1 | 2 | 3;
  ms: number;
}

const noop = () => () => {};

// Võ Đài Từ Vựng (PR 2, 18/12/2026): tried here only, from the one button under the lobby's rules.
const ArenaFight = dynamic(() => import('../../arena/ArenaFight'), { ssr: false });
// Quán Bánh Mì Từ Vựng (PR 2, 18/12/2026): tried here only, from its own button under Võ Đài's.
const BanhMiShop = dynamic(() => import('../../banhmi/BanhMiShop'), { ssr: false });
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 2, 19/12/2026): tried here only, from its own button under Quán Bánh Mì's.
const CamCoDongLang = dynamic(() => import('../../chiemo/CamCoDongLang'), { ssr: false });
// Cờ vua (PR 3a, 20/12/2026): bàn và quân thử với máy, từ nút riêng dưới nút Cắm Cờ Đồng Làng.
const ChessBoardDemo = dynamic(() => import('../../chess/ChessBoardDemo'), { ssr: false });

export default function KitDemo() {
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [arena, setArena] = useState(false);
  const [banhMi, setBanhMi] = useState(false);
  if (!client) return null;
  if (arena) return <ArenaFight onExit={() => setArena(false)} />;
  if (banhMi) return <BanhMiShop onExit={() => setBanhMi(false)} />;
  return <KitDemoGame onArena={() => setArena(true)} onBanhMi={() => setBanhMi(true)} />;
}

function KitDemoGame({ onArena, onBanhMi }: { onArena: () => void; onBanhMi: () => void }) {
  const [s, setS] = useState<KitState>(() => kitStart(2, readLastHero(window.localStorage) ?? HEROES[0].id));
  const [gallery, setGallery] = useState(false);
  const [fieldClaim, setFieldClaim] = useState(false);
  const [chess, setChess] = useState(false);
  const lv = DEMO_LEVELS.find((l) => l.id === s.level) ?? DEMO_LEVELS[1];
  const cfg = lv.cfg;
  const seconds = cfg.seconds ?? DEFAULT_SECONDS;
  const dispatch = useCallback((e: KitEvent) => setS((prev) => kitReduce(prev, e, (DEMO_LEVELS.find((l) => l.id === prev.level) ?? DEMO_LEVELS[1]).cfg)), []);
  const [round, setRound] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [qAt, setQAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [best, setBest] = useState<BestRow[]>(() => load<BestRow[]>(BOARD_KEY, []));
  const sound = useSoundSwitches();
  const fx = useFxLevel(s.screen === 'play');
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();

  const hero = heroById(s.hero) ?? HEROES[0];
  const foeHero = heroById(pickFoeHero(hero.id, round)) ?? HEROES[1];
  const foeName = `${foeHero.name} (máy)`;
  const fight = s.fight;
  const qIndex = reveal ? reveal.q : (fight?.answered ?? 0);
  const q = DEMO_QUESTIONS[(qIndex + round * 3) % DEMO_QUESTIONS.length];

  // ---- the screens' clocks
  const matchingFor = useElapsed(s.screenAt, s.screen === 'matching', 100);
  const countFor = useElapsed(s.screenAt, s.screen === 'countdown', 50);
  const koFor = useElapsed(s.screenAt, s.screen === 'ko', 100);
  const asking = s.screen === 'play' && !reveal;
  const qFor = useElapsed(qAt, asking, 200);
  const left = asking ? secondsLeft(seconds, qFor) : reveal ? reveal.left : seconds;

  useKitMusic(DEMO_THEME, s.screen !== 'lobby' && s.screen !== 'result');

  useEffect(() => {
    if (s.screen !== 'matching') return;
    const t = setTimeout(() => dispatch({ type: 'matched', at: performance.now() }), MATCHED_MS);
    return () => clearTimeout(t);
  }, [s.screen, s.screenAt, dispatch]);

  const beat = s.screen === 'countdown' ? countdownBeat(countFor) : null;
  useEffect(() => {
    if (beat) play('tick');
  }, [beat?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.screen !== 'countdown') return;
    const t = setTimeout(() => {
      play('go');
      const at = performance.now();
      setQAt(at);
      setReveal(null);
      dispatch({ type: 'countdown-done', at });
    }, countdownMs());
    return () => clearTimeout(t);
  }, [s.screen, s.screenAt, dispatch]);

  // ---- answering
  const strongNow = useRef(false);
  const answer = (chosen: number | null) => {
      if (s.screen !== 'play' || reveal || !fight) return;
      const right = chosen !== null && chosen === q.right;
      const at = performance.now();
      setReveal({ q: fight.answered, chosen, right: q.right, left: secondsLeft(seconds, at - qAt) });
      if (chosen === null) dispatch({ type: 'timeout', at });
      else dispatch({ type: 'answer', right, at });
      // A streak mark or the last blow is a strong one: its sound, and the reveal stays a little longer.
      const strong = !!answerStep(fight, right, cfg, at).lastHit?.strong;
      strongNow.current = strong;
      play(right ? 'correct' : 'wrong');
      setTimeout(() => play(right ? (strong ? 'heavy' : 'hit') : cfg.wrongCost ? 'hit' : 'wrong'), 90);
  };
  const answerNow = useRef(answer);
  useEffect(() => {
    answerNow.current = answer;
  });

  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => answerNow.current(null), Math.max(0, seconds * 1000 - (performance.now() - qAt)));
    return () => clearTimeout(t);
  }, [asking, qAt, seconds]);

  useEffect(() => {
    if (!reveal || s.screen !== 'play') return;
    const t = setTimeout(
      () => {
        setReveal(null);
        setQAt(performance.now());
      },
      strongNow.current ? REVEAL_STRONG_MS : REVEAL_MS,
    );
    return () => clearTimeout(t);
  }, [reveal, s.screen]);

  // ---- the K.O. and the result
  const loser = loserOf(s);
  useEffect(() => {
    if (s.screen !== 'ko') return;
    const a = setTimeout(() => play(s.result === 'won' ? 'victory' : s.result === 'lost' ? 'defeat' : 'skill'), KO_SLOW_MS);
    const b = setTimeout(() => {
      // The board keeps the best results on this device (stars, then the shorter time).
      if (fight && s.stars) {
        const row: BestRow = { level: s.level, stars: s.stars, ms: (fight.endedAt ?? fight.startedAt) - fight.startedAt };
        setBest((prev) => {
          const next = [...prev, row].sort((x, y) => y.stars - x.stars || x.ms - y.ms).slice(0, 12);
          save(BOARD_KEY, next);
          return next;
        });
      }
      dispatch({ type: 'ko-done', at: performance.now() });
    }, KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [s.screen, s.screenAt, s.result, s.level, s.stars, fight, dispatch]);

  // ---- what the stage shows
  const act: FightAct | null = useMemo(() => {
    const h = fight?.lastHit;
    return fight && h ? { n: fight.answered, target: h.target, amount: h.amount, strong: h.strong, ko: h.ko } : null;
  }, [fight]);
  const actPoses = useActPoses(act);
  const koDown = s.screen === 'ko' && koFor >= KO_SLOW_MS;
  // After the slow last blow: the loser falls (and stays down on the result), the other cheers.
  const poses = (koDown || s.screen === 'result') && loser ? (loser === 'me' ? ({ me: 'fall', foe: 'win' } as const) : ({ me: 'win', foe: 'fall' } as const)) : actPoses;
  const layers = useMemo(() => meadowLayers(), []);

  const reserve = (panelH || 250) + 26;
  const floorY = Math.round(Math.min(size.h * 0.74, size.h - reserve));
  const spots = fighterSpots(size.w, floorY, HUD_ROOM);
  // The camera moves in a little on the one who falls (about the middle of where they lie).
  const zoom = koDown && loser ? { scale: 1.1, x: (spots[loser].x / size.w) * 100, y: (floorY / size.h) * 100 } : null;

  const board: KitBoardRow[] = [
    ...DEMO_BOARD_BOTS.map((b) => ({ name: b.name, stars: b.stars, time: formatClock(b.ms), ms: b.ms })),
    ...best.filter((b) => b.level === s.level).slice(0, 3).map((b) => ({ name: `${hero.name} (em)`, stars: b.stars, time: formatClock(b.ms), ms: b.ms, me: true })),
  ].sort((a, b) => b.stars - a.stars || a.ms - b.ms);

  const start = () => {
    initAudio();
    setRound((r) => r + 1);
    dispatch({ type: 'start', at: performance.now() });
  };

  const inFight = s.screen === 'countdown' || s.screen === 'play' || s.screen === 'ko';
  const corner = <CornerButtons music={sound.music} sfx={sound.sfx} onMusic={() => setMusicEnabled(!sound.music)} onSfx={() => setSfxEnabled(!sound.sfx)} onLeave={s.screen === 'lobby' ? undefined : () => setLeaving(true)} />;

  if (fieldClaim) return <CamCoDongLang onExit={() => setFieldClaim(false)} />;
  if (chess) return <ChessBoardDemo onExit={() => setChess(false)} />;
  return (
    <GameFrame
      bg="bg-[#69b043]"
      label="Thử bộ khung game"
      dialogs={
        leaving && (
          <LeaveDialog
            title="Thoát trận?"
            body="Trận này dừng lại và em về sảnh. Trang thử không lưu gì ngoài bảng xếp hạng trên máy này."
            idPrefix="kf"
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
      <style>{FIGHT_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-kit-screen={s.screen} data-fx={fx.level} data-fps={fx.measuredFps ?? undefined}>
        <ParallaxScene
          layers={layers}
          sky={MEADOW_SKY}
          skyArt={<MeadowSun />}
          fx={fx.level}
          shakeKey={act?.strong && fx.level === 'full' ? act.n : 0}
          zoom={zoom}
          leafColors={MEADOW_LEAVES}
          ground={{ px: floorY - 6, share: MEADOW_GROUND, floor: '#69b043' }}
          stage={
            <FightStage
              width={size.w}
              height={size.h}
              floorY={floorY}
              topY={HUD_ROOM}
              me={hero.id}
              foe={foeHero.id}
              poses={poses}
              poseKeys={{ me: act?.n, foe: act?.n }}
              streak={fight ? streakLook(fight.streak) : undefined}
              act={inFight ? act : null}
              fx={fx.level}
              foeShadow={s.screen === 'matching' && matchingFor < FOUND_MS}
              slow={s.screen === 'ko' && koFor < KO_SLOW_MS}
            />
          }
        >
          <StrongFlash act={inFight ? act : null} fx={fx.level} />
          <div className="absolute inset-0 flex flex-col">
            {s.screen !== 'lobby' && s.screen !== 'result' ? (
              <FightHud me={{ name: hero.name, hp: fight?.hp.me ?? 100 }} foe={{ name: foeName, hp: fight?.hp.foe ?? 100 }} maxHp={fight?.maxHp ?? 100} seconds={left} clockDone={!!reveal || s.screen !== 'play'} corner={corner} />
            ) : (
              <div className="relative z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">{corner}</div>
            )}
            <div className="min-h-0 flex-1" />
            {(s.screen === 'play' || s.screen === 'ko' || s.screen === 'countdown') && fight && (
              <QuestionPanel
                question={q}
                number={Math.min(cfg.total, qIndex + 1)}
                total={cfg.total}
                correct={fight.correct}
                chosen={reveal?.chosen ?? null}
                rightIdx={reveal ? reveal.right : null}
                locked={!asking}
                onPick={(i) => answer(i)}
                seconds={seconds}
                left={left}
                running={asking}
                qKey={`${round}-${qIndex}-${qAt}`}
                still={fx.level === 'still'}
                panelRef={panelRef}
                hidden={s.screen !== 'play'}
              />
            )}
          </div>
          {inFight && fight && <StreakBadge streak={fight.streak} markKey={fight.streak} />}
          {s.screen === 'matching' && <MatchingStatus found={matchingFor >= FOUND_MS} foeName={foeName} />}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {s.screen === 'ko' && s.ending && s.result && <KoOverlay ending={s.ending} result={s.result} />}
          {s.screen === 'result' && fight && s.result && s.stars && s.ending && (
            <ResultScreen
              result={s.result}
              stars={s.stars}
              correct={fight.correct}
              answered={fight.answered}
              total={cfg.total}
              timeMs={(fight.endedAt ?? fight.startedAt) - fight.startedAt}
              best={fight.best}
              ending={s.ending}
              onAgain={() => {
                setRound((r) => r + 1);
                setReveal(null);
                dispatch({ type: 'again', at: performance.now() });
              }}
              onChangeLevel={() => dispatch({ type: 'change-level', at: performance.now() })}
            />
          )}
          {s.screen === 'lobby' && (
            <LobbyScreen
              title="Đấu chữ"
              subtitle="Trang thử bộ khung game: bốn nhân vật, câu hỏi mẫu."
              levels={DEMO_LEVELS}
              level={s.level}
              onLevel={(id) => dispatch({ type: 'pick-level', level: id })}
              heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
              hero={s.hero}
              onHero={(id) => {
                saveLastHero(window.localStorage, id as HeroId);
                dispatch({ type: 'pick-hero', hero: id });
              }}
              onGallery={() => setGallery(true)}
              rules={DEMO_RULES}
              extra={
                <div className="space-y-2">
                <button type="button" onClick={onArena} className="min-h-11 w-full rounded-2xl bg-amber-300 px-3 text-sm font-black text-slate-950 outline-none ring-2 ring-amber-100 focus-visible:ring-white" data-try-arena>
                  Thử Võ Đài Từ Vựng
                </button>
                <button type="button" onClick={onBanhMi} className="min-h-11 w-full rounded-2xl bg-orange-200 px-3 text-base font-black text-slate-950 outline-none ring-2 ring-orange-50 focus-visible:ring-white" data-try-banh-mi>
                  Thử Quán Bánh Mì Từ Vựng
                </button>
                <button type="button" onClick={() => setFieldClaim(true)} className="min-h-11 w-full rounded-2xl bg-lime-200 px-3 text-base font-black text-slate-950 outline-none ring-2 ring-lime-50 focus-visible:ring-white" data-try-field-claim>
                  Thử Cắm Cờ Đồng Làng
                </button>
                <button type="button" onClick={() => setChess(true)} className="min-h-11 w-full rounded-2xl bg-sky-200 px-3 text-base font-black text-slate-950 outline-none ring-2 ring-sky-50 focus-visible:ring-white" data-try-chess>
                  Thử bàn cờ vua
                </button>
                </div>
              }
              board={board}
              onStart={start}
              lite={fx.lite}
              onLite={fx.setLite}
            />
          )}
          {s.screen === 'lobby' && gallery && (
            <HeroGallery
              hero={hero.id}
              onHero={(id) => {
                saveLastHero(window.localStorage, id);
                dispatch({ type: 'pick-hero', hero: id });
              }}
              onClose={() => setGallery(false)}
              fx={fx.level}
            />
          )}
        </ParallaxScene>
      </div>
    </GameFrame>
  );
}
