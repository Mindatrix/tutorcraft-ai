'use client';

import { useMemo, type ReactNode } from 'react';
import { formatClock, starsFor } from '../../../engine/gameKit';
import { useSize } from '../stageKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { ResultExitLink, ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { heroById, isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import RaceField, { KAYAK_ROWER_CSS, raceSpots, waterTop, type RowPose } from './kayakRowers';
import { KAYAK_BAY_FLOOR, KAYAK_GROUND, KAYAK_LEAVES, KAYAK_SCENE_CSS, KAYAK_SKY, KayakVietnamSky, kayakLayers } from './kayakScene';
import { racePan } from './kayakLayout';
import { KAYAK_RESULT, KAYAK_WORDS as W, kayakRules } from './kayakWords';

// Đua thuyền on the game kit (owner, 12/12/2026, step 3C): the lobby and the result card, over the
// jungle river with the two boats on it. BattleArena keeps everything that is not the picture: the
// session, the name, the class, the grading, the board.

/** The river with the two boats (behind the lobby and the result card). */
export function KayakBackdrop({ heroId, foeId, poses, me = 0, foe = 0, total = 10, children }: { heroId: HeroId; foeId: HeroId; poses: Record<'me' | 'foe', RowPose>; me?: number; foe?: number; total?: number; children?: ReactNode }) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const floorY = Math.round(size.h * 0.8);
  const topY = Math.round(size.h * 0.34);
  const layers = useMemo(() => kayakLayers('bay'), []);
  const level = fx.level === 'full' ? 'lite' : fx.level;
  const spots = raceSpots(size.w, floorY, topY, 2);
  const foeHero = heroById(foeId);
  const meHero = heroById(heroId);
  return (
    <div ref={ref} className="absolute inset-0" data-fx={fx.level}>
      <style>{FIGHT_CSS + KAYAK_SCENE_CSS + KAYAK_ROWER_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={KAYAK_SKY}
        skyArt={<KayakVietnamSky still />}
        fx={level}
        leafColors={fx.level === 'full' ? KAYAK_LEAVES : undefined}
        ground={{ px: Math.round(waterTop(floorY, spots.size, spots.gap, 2)), share: KAYAK_GROUND, floor: KAYAK_BAY_FLOOR }}
        pan={racePan(me, total)}
        stage={
          <RaceField
            width={size.w}
            height={size.h}
            floorY={floorY}
            topY={topY}
            total={total}
            me={me}
            boats={[
              { key: 'foe', id: foeId, side: 'foe', legs: foe, pose: poses.foe, hull: foeHero?.color ?? '#c2362f' },
              { key: 'me', id: heroId, side: 'me', legs: me, pose: poses.me, hull: meHero?.color ?? '#2f4b8f' },
            ]}
            fx={level}
          />
        }
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

export interface KayakLobbyProps {
  classMatch: boolean;
  questions: number;
  minutes: number;
  /** The level the tutor set ("Dễ") and its note: the student does not change it. */
  level: { id: number; label: string; note?: string };
  heroId: HeroId;
  foeId: HeroId;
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

export function KayakLobby(p: KayakLobbyProps) {
  const fx = useFxLevel(false);
  const foe = heroById(p.foeId);
  const foeName = foe ? `${foe.name} (máy)` : 'Máy';
  return (
    <GameFrame bg="bg-[#1f7593]" label={`${W.title}: sảnh`}>
      <KayakBackdrop heroId={p.heroId} foeId={p.foeId} poses={{ me: 'idle', foe: 'idle' }} total={p.questions}>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <LobbyScreen
          title={W.title}
          subtitle={p.classMatch ? 'Cả lớp chia hai đội đua thuyền trên sông rừng lúc bình minh.' : 'Sông rừng lúc bình minh: chèo xa hơn thuyền máy để về nhất. Chọn nhân vật rồi xuất phát.'}
          levels={[p.level]}
          level={p.level.id}
          onLevel={() => {}}
          heroes={HEROES.map((h) => ({ id: h.id, name: h.name, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
          hero={p.heroId}
          onHero={(id) => {
            if (isHeroId(id)) p.onHero(id);
          }}
          rules={kayakRules({ classMatch: p.classMatch, legs: p.questions, foe: foe?.name ?? 'Máy', level: p.level.label })}
          extra={
            <>
              {!p.classMatch && (
                <section aria-labelledby="kk-foe" className="flex items-center gap-3 rounded-2xl bg-slate-950/50 p-2.5 ring-1 ring-white/10" data-race-foe={p.foeId}>
                  <HeroPortrait id={p.foeId} size={72} lite={fx.level !== 'full'} />
                  <div className="min-w-0">
                    <h2 id="kk-foe" className="text-xs font-black uppercase tracking-wider text-slate-300">
                      Đối thủ
                    </h2>
                    <p className="text-lg font-black leading-tight">{foeName}</p>
                    <p className="text-sm text-slate-200">
                      {p.questions} chặng · {p.questions} câu · ~{p.minutes} phút
                    </p>
                  </div>
                </section>
              )}
              {p.extra}
            </>
          }
          startLabel={p.startLabel}
          busy={p.busy}
          onStart={p.onStart}
          lite={fx.lite}
          onLite={fx.setLite}
        />
      </KayakBackdrop>
    </GameFrame>
  );
}

export interface KayakResultProps {
  heroId: HeroId;
  foeId: HeroId;
  /** The server's verdict; null until it has graded (or could not). */
  result: 'win' | 'lose' | 'draw' | null;
  /** Legs at the end (the server's distances once graded). */
  me: number;
  foe: number;
  correct: number;
  answered: number;
  total: number;
  timeMs: number;
  best: number;
  /** null: no other race here (the tutor did not allow it). */
  onAgain: (() => void) | null;
  /** The full result (the server's grading, the board, the review list) under this card. */
  onDetails: () => void;
  /** Nút quay về (02/01/2027): the way out when not played alone ("Về Góc học sinh", a text button). */
  onExit?: () => void;
  /** The server has not graded yet, or could not. */
  note?: ReactNode;
}

export function KayakResult(p: KayakResultProps) {
  const won = p.result === 'win';
  const stars = starsFor({ correct: p.correct, answered: p.answered, won });
  const title = p.result ? KAYAK_RESULT[p.result] : KAYAK_RESULT.done;
  const poses: Record<'me' | 'foe', RowPose> = won ? { me: 'finish', foe: 'lose' } : p.result === 'lose' ? { me: 'lose', foe: 'finish' } : { me: 'finish', foe: 'finish' };
  return (
    <GameFrame bg="bg-[#1f7593]" label={`${W.title}: kết quả, ${title}, ${p.correct} trên ${p.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <KayakBackdrop heroId={p.heroId} foeId={p.foeId} poses={poses} me={p.me} foe={p.foe} total={p.total}>
        <div data-race-result-card={p.result ?? 'pending'}>
          <ResultScreen
            result={won ? 'won' : p.result === 'lose' ? 'lost' : 'draw'}
            title={title}
            stars={stars}
            correct={p.correct}
            answered={p.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.best}
            ending="out"
            onAgain={p.onAgain}
            againLabel={KAYAK_RESULT.again}
            onChangeLevel={p.onDetails}
            changeLabel={KAYAK_RESULT.details}
            note={
              <>
                {p.note}
                {p.onExit && <ResultExitLink onClick={p.onExit} />}
              </>
            }
          />
        </div>
      </KayakBackdrop>
    </GameFrame>
  );
}
