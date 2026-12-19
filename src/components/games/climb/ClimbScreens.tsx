'use client';

import { useMemo, type ReactNode } from 'react';
import { climbStations } from '../../../engine/climb';
import { formatClock, starsFor } from '../../../engine/gameKit';
import { useSize } from '../stageKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import MountainScene, { type MountainMark } from './MountainScene';
import type { ClimbPose } from './climbHero';
import { climbKitResult } from './climbFlow';
import { CLIMB_PETALS, CLIMB_SKY, ClimbSun, climbLayers } from './climbScene';
import { CLIMB_RESULT, CLIMB_WORDS as W, climbResultTitle, climbRules } from './climbWords';

// Leo núi on the game kit (owner, 15/12/2026): the lobby and the result card, over the mountain with
// the student's character on it. BattleArena keeps everything that is not the picture: the session,
// the name, the class, the grading, the best climb on this device, the board.

export interface ClimbBackdropProps {
  heroId: HeroId | null;
  steps: number;
  height: number;
  /** The best climb on this device (steps), shown as its small flag. */
  best?: number | null;
  /** Leo núi cả lớp: the class's flags. */
  marks?: MountainMark[];
  pose: ClimbPose;
  /** Room kept on top and below for the screen over the mountain (shares of the height). */
  safe?: { top: number; bottom: number };
  children?: ReactNode;
}

/** The mountain under the kit's sky (behind the lobby and the result card). */
export function ClimbBackdrop({ heroId, steps, height, best = null, marks, pose, safe = { top: 0.1, bottom: 0.08 }, children }: ClimbBackdropProps) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const layers = useMemo(() => climbLayers(), []);
  const level = fx.level === 'full' ? 'lite' : fx.level;
  return (
    <div ref={ref} className="absolute inset-0" data-fx={fx.level}>
      <style>{FIGHT_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={CLIMB_SKY}
        skyArt={<ClimbSun />}
        fx={level}
        leafColors={fx.level === 'full' ? CLIMB_PETALS : undefined}
        stage={
          <MountainScene
            hero={heroId}
            steps={steps}
            height={height}
            stations={climbStations(height)}
            best={best}
            marks={marks}
            pose={pose}
            sky={false}
            fx={level}
            safeTop={Math.round(size.h * safe.top)}
            safeBottom={Math.round(size.h * safe.bottom)}
          />
        }
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

export interface ClimbLobbyProps {
  classMatch: boolean;
  /** The mountain's height in steps (the server's mountainHeight). */
  height: number;
  questions: number;
  minutes: number;
  /** The level the tutor set ("Dễ") and its note: the student does not change it. */
  level: { id: number; label: string; note?: string };
  /** The best climb of this mountain on this device (steps), or null; a class match keeps none. */
  best: number | null;
  heroId: HeroId;
  onHero: (id: HeroId) => void;
  /** The student's name, the class notes, the errors (BattleArena's). */
  extra: ReactNode;
  startLabel: string;
  busy: boolean;
  onStart: () => void;
  onLeave: () => void;
  music: boolean;
  onToggleMusic: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function ClimbLobby(p: ClimbLobbyProps) {
  const fx = useFxLevel(false);
  const best = p.classMatch ? null : p.best;
  return (
    <GameFrame bg="bg-sky-900" label={`${W.title}: sảnh`}>
      <ClimbBackdrop heroId={p.heroId} steps={0} height={p.height} best={best} pose="idle">
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <LobbyScreen
          title={W.title}
          subtitle={p.classMatch ? 'Cả lớp leo chung một ngọn núi theo đội. Chọn nhân vật rồi vào trận.' : 'Núi mây buổi sớm: trả lời đúng để leo từng bậc lên đỉnh. Chọn nhân vật rồi bắt đầu leo.'}
          levels={[p.level]}
          level={p.level.id}
          onLevel={() => {}}
          heroes={HEROES.map((h) => ({ id: h.id, name: h.name, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
          hero={p.heroId}
          onHero={(id) => {
            if (isHeroId(id)) p.onHero(id);
          }}
          rules={climbRules({ classMatch: p.classMatch, height: p.height, level: p.level.label, best })}
          extra={
            <>
              <section aria-labelledby="cl-peak" className="flex items-center gap-3 rounded-2xl bg-slate-950/50 p-2.5 ring-1 ring-white/10" data-climb-peak={p.height}>
                <svg viewBox="0 0 48 48" className="h-14 w-14 shrink-0" aria-hidden>
                  <circle cx="24" cy="24" r="22" fill="#0c4a6e" />
                  <path d="M8 38 L24 12 L40 38 Z" fill="#8a9a7b" />
                  <path d="M19 20 L24 12 L29 20 L26 19 L24 22 L22 19 Z" fill="#f8fafc" />
                  <line x1="24" y1="12" x2="24" y2="4" stroke="#fde68a" strokeWidth="2" />
                  <path d="M24 4 L33 7 L24 10 Z" fill="#ef4444" />
                </svg>
                <div className="min-w-0">
                  <h2 id="cl-peak" className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Ngọn núi
                  </h2>
                  <p className="text-lg font-black leading-tight">Đỉnh cao {p.height} bậc</p>
                  <p className="text-sm text-slate-200">
                    {p.questions} câu · ~{p.minutes} phút{best !== null ? ` · Kỷ lục ${best} bậc` : ''}
                  </p>
                </div>
              </section>
              {p.extra}
            </>
          }
          startLabel={p.startLabel}
          busy={p.busy}
          onStart={p.onStart}
          lite={fx.lite}
          onLite={fx.setLite}
        />
      </ClimbBackdrop>
    </GameFrame>
  );
}

export interface ClimbResultProps {
  heroId: HeroId;
  /** The server's climb. */
  steps: number;
  height: number;
  /** The best climb on this device before this one (steps), or null. */
  bestBefore: number | null;
  /** This climb is a new best on this device. */
  record: boolean;
  correct: number;
  answered: number;
  total: number;
  timeMs: number;
  /** The longest run of right answers. */
  bestStreak: number;
  /** null: no other climb here (the tutor did not allow it). */
  onAgain: (() => void) | null;
  /** The full result (the server's grading, the review list) under this card. */
  onDetails: () => void;
  /** The server has not graded yet, or could not. */
  note?: ReactNode;
}

export function ClimbResult(p: ClimbResultProps) {
  const result = climbKitResult(p.steps, p.height);
  const won = result === 'won';
  const stars = starsFor({ correct: p.correct, answered: p.answered, won });
  const title = won ? CLIMB_RESULT.summit : climbResultTitle(p.steps, p.height);
  return (
    <GameFrame bg="bg-sky-900" label={`${W.title}: kết quả, ${title}, ${p.correct} trên ${p.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <ClimbBackdrop heroId={p.heroId} steps={p.steps} height={p.height} best={p.record ? null : p.bestBefore} pose={won ? 'summit' : 'idle'}>
        <div data-climb-result-card={won ? 'summit' : 'done'}>
          <ResultScreen
            result={result}
            title={title}
            stars={stars}
            correct={p.correct}
            answered={p.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.bestStreak}
            ending="out"
            earlyNote="Trận dừng"
            onAgain={p.onAgain}
            againLabel={CLIMB_RESULT.again}
            onChangeLevel={p.onDetails}
            changeLabel={CLIMB_RESULT.details}
            note={
              <>
                <p data-climb-record={p.record ? 'new' : 'kept'} className={`text-sm font-bold ${p.record ? 'text-violet-200' : 'text-slate-200'}`}>
                  {p.record
                    ? `🏅 Kỷ lục mới: ${p.steps}/${p.height} bậc${p.bestBefore !== null ? ` (lần trước ${p.bestBefore})` : ''}!`
                    : p.bestBefore !== null
                      ? `Kỷ lục của em vẫn là ${p.bestBefore}/${p.height} bậc.`
                      : `Em leo được ${p.steps}/${p.height} bậc.`}
                </p>
                {p.note}
              </>
            }
          />
        </div>
      </ClimbBackdrop>
    </GameFrame>
  );
}
