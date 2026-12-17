'use client';

// Võ Đài Từ Vựng (PR 2): the match on the game kit, for now only on the kit's test page
// (/game-kit-demo, "Thử Võ Đài Từ Vựng"). Sample questions graded here; nothing is saved but the
// character picked last (the kit's own). The rules are engine/arena.ts, the flow arenaFlow.ts
// (both pure, tested); this file wires them to the kit's parts, the timers and the sounds.
//   - 3 rounds of 100 HP; right: the student's fighter strikes, wrong or time-out: the computer
//     strikes back; a K.O. ("RẦM!") wins the round, "HIỆP n" shows, the streak goes on;
//   - the time per question by cấp độ (Q5); the streak's badge, gems and rings (the kit's, Q8);
//   - "Máy chơi thử": the computer answers for the student to see a whole match of 3 rounds;
//   - effects step down under 45 fps (the kit) and nothing moves with prefers-reduced-motion.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { arenaBot, arenaRng, arenaSeconds } from '../../../engine/arena';
import { KO_HOLD_MS, KO_SLOW_MS, countdownBeat, countdownMs, secondsLeft, streakLook } from '../../../engine/gameKit';
import { initAudio, setMusicEnabled, setSfxEnabled, useSoundSwitches } from '../../../client/audio';
import { play } from '../../../client/sfx';
import { GameFrame, LeaveDialog } from '../kit/GameFrame';
import { useSize } from '../stageKit';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import FightStage, { StrongFlash, fighterSpots } from '../kit/fight/FightStage';
import FightHud, { CornerButtons, StreakBadge } from '../kit/fight/FightHud';
import QuestionPanel from '../kit/fight/QuestionPanel';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { CountdownBeat, KoOverlay, MatchingStatus, ResultScreen } from '../kit/fight/FlowOverlays';
import { useActPoses, useElapsed, useFxLevel, useHeight } from '../kit/fight/useFightKit';
import { useKitMusic } from '../kit/fight/kitMusic';
import { DEMO_QUESTIONS } from '../kit/fight/demoContent';
import HeroGallery from '../kit/fight/HeroGallery';
import { HeroPortrait } from '../kit/fight/heroes';
import { HEROES, HERO_IDS, heroById, readLastHero, saveLastHero, type HeroId } from '../kit/fight/heroes/heroData';
import {
  ARENA_LEVELS,
  ROUND_BANNER_MS,
  arenaAct,
  arenaEnd,
  arenaFlowReduce,
  arenaFlowStart,
  arenaHitWord,
  autoPick,
  nextQuestionAt,
  questionIndex,
  roundDots,
  roundsLine,
  shownHp,
  type ArenaEvent,
  type ArenaFlow,
} from './arenaFlow';
import { ARENA_FLOOR, ARENA_GROUND, ARENA_LEAVES, ARENA_SKY, ArenaSun, arenaLayers } from './arenaScene';
import { ARENA_THEME } from './arenaMusic';
import { ARENA_RULES, ARENA_WORDS as W } from './arenaWords';

const FOUND_MS = 1200;
const MATCHED_MS = 2000;
/** How long the graded answer stays before the next question. */
const REVEAL_MS = 1100;
const REVEAL_STRONG_MS = 1400;
/** "Máy chơi thử" answers after this long. */
const AUTO_MS = 900;
/** Room kept for the HUD on top (px). */
const HUD_ROOM = 112;

// The kit's FightStage says "K.O.!" over a knock-out blow; Võ Đài says "RẦM!" (Q7): the kit's word is
// hidden on that blow only and ours shows instead. The round dots and the banner are ours too.
const ARENA_CSS = `
[data-arena-ko="1"] [data-hit-word]{visibility:hidden}
`;

interface Reveal {
  q: number;
  chosen: number | null;
  right: number;
  left: number;
  at: number;
}

export default function ArenaFight({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<ArenaFlow>(() => arenaFlowStart(undefined, readLastHero(window.localStorage) ?? HEROES[0].id));
  const dispatch = useCallback((e: ArenaEvent) => setS((prev) => arenaFlowReduce(prev, e)), []);
  const [gallery, setGallery] = useState(false);
  const [round, setRound] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [qAt, setQAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [auto, setAuto] = useState(false);
  const sound = useSoundSwitches();
  const fx = useFxLevel(s.screen === 'play');
  const [frameRef, size] = useSize({ w: 375, h: 700 });
  const [panelRef, panelH] = useHeight<HTMLDivElement>();

  const hero = heroById(s.hero) ?? HEROES[0];
  // The computer (engine/arena.ts arenaBot): a fighter that is not the student's, the time per question.
  const bot = useMemo(() => arenaBot({ level: s.level, rng: arenaRng(`vo-dai-demo:${round}`), heroes: HERO_IDS, myHero: hero.id }), [s.level, round, hero.id]);
  const foeHero = heroById(bot.foe) ?? HEROES[1];
  const foeName = W.foe(foeHero.name);
  const seconds = arenaSeconds(s.level);
  const m = s.match;
  const qNo = reveal ? reveal.q : (m?.answered ?? 0);
  const q = DEMO_QUESTIONS[questionIndex(qNo, round, DEMO_QUESTIONS.length)];

  // ---- the screens' clocks
  const matchingFor = useElapsed(s.screenAt, s.screen === 'matching', 100);
  const countFor = useElapsed(s.screenAt, s.screen === 'countdown', 50);
  const koFor = useElapsed(s.screenAt, s.screen === 'ko', 100);
  const bannerFor = useElapsed(s.banner?.at ?? 0, s.banner !== null && s.screen === 'play', 100);
  const bannerOn = s.banner !== null && s.screen === 'play' && bannerFor < ROUND_BANNER_MS;
  const asking = s.screen === 'play' && !reveal;
  const qFor = useElapsed(qAt, asking, 200);
  const left = asking ? secondsLeft(seconds, qFor) : reveal ? reveal.left : seconds;

  useKitMusic(ARENA_THEME, s.screen !== 'lobby' && s.screen !== 'result');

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
    if (s.screen !== 'play' || reveal || !m) return;
    const right = chosen !== null && chosen === q.right;
    const at = performance.now();
    setReveal({ q: m.answered, chosen, right: q.right, left: secondsLeft(seconds, at - qAt), at });
    dispatch(chosen === null ? { type: 'timeout', at } : { type: 'answer', right, at });
    play(right ? 'correct' : 'wrong');
  };
  const answerNow = useRef(answer);
  useEffect(() => {
    answerNow.current = answer;
  });

  // The blow's sound once the rules have said how strong it was.
  const act = useMemo(() => arenaAct(m), [m]);
  useEffect(() => {
    if (!act) return;
    strongNow.current = act.strong;
    const t = setTimeout(() => play(act.target === 'foe' ? (act.strong ? 'heavy' : 'hit') : act.ko ? 'heavy' : 'hit'), 90);
    return () => clearTimeout(t);
  }, [act]);

  // Time up: a time-out.
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => answerNow.current(null), Math.max(0, seconds * 1000 - (performance.now() - qAt)));
    return () => clearTimeout(t);
  }, [asking, qAt, seconds]);

  // "Máy chơi thử": the computer answers for the student (right about 4 times in 5).
  const autoRng = useMemo(() => arenaRng(`vo-dai-auto:${round}`), [round]);
  useEffect(() => {
    if (!asking || !auto) return;
    const t = setTimeout(() => answerNow.current(autoPick(q.right, q.options.length, autoRng)), AUTO_MS);
    return () => clearTimeout(t);
  }, [asking, auto, qAt, q, autoRng]);

  // The next question: after the reveal, and after "HIỆP n" when a round ended.
  useEffect(() => {
    if (!reveal || s.screen !== 'play') return;
    const due = nextQuestionAt(s, reveal.at, strongNow.current ? REVEAL_STRONG_MS : REVEAL_MS);
    const t = setTimeout(() => {
      setReveal(null);
      setQAt(performance.now());
    }, Math.max(0, due - performance.now()));
    return () => clearTimeout(t);
  }, [reveal, s]);

  // ---- the K.O. and the result
  const end = arenaEnd(s);
  useEffect(() => {
    if (s.screen !== 'ko') return;
    const a = setTimeout(() => play(end?.result === 'won' ? 'victory' : end?.result === 'lost' ? 'defeat' : 'skill'), KO_SLOW_MS);
    const b = setTimeout(() => dispatch({ type: 'ko-done', at: performance.now() }), KO_HOLD_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [s.screen, s.screenAt, end?.result, dispatch]);

  // ---- what the stage shows
  const actPoses = useActPoses(act);
  const koDown = s.screen === 'ko' && koFor >= KO_SLOW_MS;
  const loser = end ? (end.result === 'won' ? 'foe' : end.result === 'lost' ? 'me' : null) : null;
  const roundLoser = bannerOn && m?.roundWinner ? (m.roundWinner === 'me' ? 'foe' : 'me') : null;
  const down = (koDown || s.screen === 'result') && loser ? loser : roundLoser;
  const poses = down ? (down === 'me' ? ({ me: 'fall', foe: 'win' } as const) : ({ me: 'win', foe: 'fall' } as const)) : actPoses;
  const layers = useMemo(() => arenaLayers(), []);

  const reserve = (panelH || 250) + 26;
  const floorY = Math.round(Math.min(size.h * 0.74, size.h - reserve));
  const spots = fighterSpots(size.w, floorY, HUD_ROOM);
  const zoom = koDown && loser ? { scale: 1.1, x: (spots[loser].x / size.w) * 100, y: (floorY / size.h) * 100 } : null;
  const hp = shownHp(s, bannerOn);
  const dots = roundDots(s);
  const inFight = s.screen === 'countdown' || s.screen === 'play' || s.screen === 'ko';
  const koWord = act?.ko && inFight ? arenaHitWord(act.target === 'foe' ? hero.id : foeHero.id, act) : null;

  const start = () => {
    initAudio();
    setRound((r) => r + 1);
    setReveal(null);
    dispatch({ type: 'start', at: performance.now() });
  };
  const pickHero = (id: string) => {
    saveLastHero(window.localStorage, id as HeroId);
    dispatch({ type: 'pick-hero', hero: id });
  };

  const corner = <CornerButtons music={sound.music} sfx={sound.sfx} onMusic={() => setMusicEnabled(!sound.music)} onSfx={() => setSfxEnabled(!sound.sfx)} onLeave={s.screen === 'lobby' ? undefined : () => setLeaving(true)} />;

  return (
    <GameFrame
      bg="bg-[#8a5a32]"
      label={W.frame}
      dialogs={
        leaving && (
          <LeaveDialog
            title={W.leaveTitle}
            body={W.leaveBody}
            idPrefix="vd"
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
      <style>{FIGHT_CSS + ARENA_CSS}</style>
      <div ref={frameRef} className="absolute inset-0" data-arena data-kit-screen={s.screen} data-fx={fx.level} data-arena-ko={koWord ? '1' : '0'}>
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
              me={hero.id}
              foe={foeHero.id}
              poses={poses}
              poseKeys={{ me: act?.n, foe: act?.n }}
              streak={m ? streakLook(m.streak) : undefined}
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
              <FightHud me={{ name: hero.name, hp: hp.me }} foe={{ name: foeName, hp: hp.foe }} maxHp={100} seconds={left} clockDone={!!reveal || s.screen !== 'play'} corner={corner} />
            ) : (
              <div className="relative z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">{corner}</div>
            )}
            {inFight && m && (
              <div className="relative z-10 mt-1 flex justify-center gap-2" role="img" aria-label={W.dotsLabel(m.roundsWon.me, m.roundsWon.foe)} data-round-dots={dots.join(',')}>
                {dots.map((d, i) => (
                  <span
                    key={i}
                    className={`h-3.5 w-3.5 rounded-full ring-2 ${d === 'me' ? 'bg-emerald-400 ring-white' : d === 'foe' ? 'bg-sky-400 ring-white' : d === 'now' ? 'bg-amber-300 ring-amber-100' : 'bg-slate-900/60 ring-white/70'}`}
                  />
                ))}
              </div>
            )}
            <div className="min-h-0 flex-1" />
            {inFight && m && (
              <QuestionPanel
                question={q}
                number={Math.min(m.total, qNo + 1)}
                total={m.total}
                correct={m.correct}
                chosen={reveal?.chosen ?? null}
                rightIdx={reveal ? reveal.right : null}
                locked={!asking || auto}
                onPick={(i) => answer(i)}
                seconds={seconds}
                left={left}
                running={asking}
                qKey={`${round}-${qNo}-${qAt}`}
                still={fx.level === 'still'}
                panelRef={panelRef}
                hidden={s.screen !== 'play'}
              />
            )}
          </div>
          {inFight && m && <StreakBadge streak={m.streak} markKey={m.streak} />}
          {koWord && act && (
            <div key={act.n} className="pointer-events-none absolute inset-x-0 top-[30%] z-20 flex justify-center" aria-hidden data-arena-word>
              <span className="kf-pop text-6xl font-black italic [paint-order:stroke] [-webkit-text-stroke:8px_#7c2d12] sm:text-7xl" style={{ fontFamily: 'var(--font-display)', color: '#fde047' }}>
                {koWord}
              </span>
            </div>
          )}
          {bannerOn && s.banner && (
            <div className="pointer-events-none absolute inset-x-0 top-[42%] z-20 flex justify-center" role="status" aria-live="polite" data-round-banner={s.banner.round}>
              <span className="kf-pop rounded-2xl bg-slate-950/85 px-6 py-2 text-4xl font-black tracking-wide text-amber-200 ring-2 ring-amber-300 sm:text-5xl" style={{ fontFamily: 'var(--font-display)' }}>
                {W.round(s.banner.round)}
              </span>
            </div>
          )}
          {s.screen === 'matching' && <MatchingStatus found={matchingFor >= FOUND_MS} foeName={foeName} />}
          {beat && <CountdownBeat label={beat.label} index={beat.index} />}
          {s.screen === 'ko' && end && <KoOverlay ending={end.ending} result={end.result} />}
          {s.screen === 'result' && m && end && (
            <ResultScreen
              result={end.result}
              stars={end.stars}
              correct={m.correct}
              answered={m.answered}
              total={m.total}
              timeMs={(s.endedAt ?? s.startedAt) - s.startedAt}
              best={m.best}
              ending={end.ending}
              note={<p className="text-center text-sm font-bold text-white">{roundsLine(m)}</p>}
              earlyNote={end.ending === 'ko' ? 'Em đã đánh đủ 3 hiệp.' : undefined}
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
              title={W.title}
              subtitle={W.subtitle}
              levels={ARENA_LEVELS}
              level={s.level}
              onLevel={(id) => dispatch({ type: 'pick-level', level: id })}
              heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
              hero={s.hero}
              onHero={pickHero}
              onGallery={() => setGallery(true)}
              rules={ARENA_RULES}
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
                    className={`min-h-11 w-full rounded-2xl px-3 text-sm font-bold outline-none ring-2 focus-visible:ring-white ${auto ? 'bg-amber-300 text-slate-950 ring-amber-100' : 'bg-slate-800 text-white ring-white/15'}`}
                    data-arena-auto
                  >
                    {auto ? W.autoOn : W.autoOff}
                  </button>
                  <p className="text-xs text-slate-200">{W.autoNote}</p>
                  <button type="button" onClick={onExit} className="min-h-11 w-full rounded-2xl bg-slate-800 px-3 text-sm font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white" data-arena-exit>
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
