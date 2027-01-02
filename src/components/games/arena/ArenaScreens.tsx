'use client';

import { useMemo, type ReactNode } from 'react';
import { arenaResult, arenaStars, type ArenaState } from '../../../engine/arena';
import { formatClock } from '../../../engine/gameKit';
import { useSize } from '../stageKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import FightStage from '../kit/fight/FightStage';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen, { type KitLevel } from '../kit/fight/LobbyScreen';
import { ResultExitLink, ResultScreen } from '../kit/fight/FlowOverlays';
import type { FighterPose } from '../kit/fight/Fighter';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import { ARENA_FLOOR, ARENA_GROUND, ARENA_LEAVES, ARENA_SKY, ArenaSun, arenaLayers } from './arenaScene';
import { arenaFoeOf } from './ArenaBattle';
import { roundsLine } from './arenaFlow';
import { ARENA_PLAY_WORDS as P, ARENA_RULES, ARENA_WORDS as W } from './arenaWords';

/** The lobby's note while the class has a class match open (Võ Đài has no class mode yet, Q14). */
export const ARENA_CLASS_NOTE = 'Lớp đang mở trận cả lớp. Võ Đài Từ Vựng chưa có trận cả lớp: bỏ chế độ thử Võ Đài để vào trận của lớp.';

// Võ Đài Từ Vựng's lobby and result card in a real session (PR 3), on the kit like BossScreens.

/** The arena behind the lobby and the result: the two fighters standing. */
function ArenaBackdrop({ heroId, poses, children }: { heroId: HeroId; poses: Record<'me' | 'foe', FighterPose>; children: ReactNode }) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const layers = useMemo(() => arenaLayers(), []);
  const floorY = Math.round(size.h * 0.78);
  return (
    <div ref={ref} className="absolute inset-0">
      <style>{FIGHT_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={ARENA_SKY}
        skyArt={<ArenaSun />}
        fx={fx.level === 'full' ? 'lite' : fx.level}
        leafColors={fx.level === 'full' ? ARENA_LEAVES : undefined}
        ground={{ px: floorY - 6, share: ARENA_GROUND, floor: ARENA_FLOOR }}
        stage={<FightStage width={size.w} height={size.h} floorY={floorY} topY={Math.round(size.h * 0.3)} me={heroId} foe={arenaFoeOf(heroId)} poses={poses} act={null} fx={fx.level === 'full' ? 'lite' : fx.level} />}
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

export interface ArenaLobbyProps {
  level: KitLevel;
  heroId: HeroId;
  onHero: (id: HeroId) => void;
  extra: ReactNode;
  busy: boolean;
  onStart: () => void;
  onLeave: () => void;
  music: boolean;
  onToggleMusic: () => void;
  muted: boolean;
  onToggleMute: () => void;
  /** The class has a class match open: Võ Đài has none yet (Q14), so it is not offered here. */
  classOpen?: boolean;
}

export function ArenaLobby(p: ArenaLobbyProps) {
  const fx = useFxLevel(false);
  return (
    <GameFrame bg="bg-[#3b2a6b]" label={`${W.title}: sảnh`}>
      <ArenaBackdrop heroId={p.heroId} poses={{ me: 'idle', foe: 'idle' }}>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <div data-lobby="word_arena">
          <LobbyScreen
            title={W.title}
            subtitle="Đấu 1 đối 1 với máy bằng câu hỏi của bài này. Chọn nhân vật rồi lên võ đài."
            levels={[p.level]}
            level={p.level.id}
            onLevel={() => {}}
            heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
            hero={p.heroId}
            onHero={(id) => {
              if (isHeroId(id)) p.onHero(id);
            }}
            rules={ARENA_RULES}
            extra={
              <>
                {p.classOpen && (
                  <p role="alert" className="rounded-xl bg-amber-950 px-3 py-2 text-sm font-bold text-amber-100 ring-1 ring-amber-400/60" data-arena-no-class>
                    {ARENA_CLASS_NOTE}
                  </p>
                )}
                {p.extra}
              </>
            }
            startLabel={p.classOpen ? 'Chưa có trận lớp' : P.start}
            busy={p.busy}
            onStart={p.classOpen ? () => {} : p.onStart}
            lite={fx.lite}
            onLite={fx.setLite}
          />
        </div>
      </ArenaBackdrop>
    </GameFrame>
  );
}

/** The full result's title and icon (BattleArena), in the words of the result card ("Em thắng rồi!"). */
export const ARENA_END_TITLE: Record<'won' | 'lost' | 'draw', string> = { won: 'Em thắng rồi!', lost: 'Thua mất rồi', draw: 'Hòa nhau' };
export const ARENA_END_ICON: Record<'won' | 'lost' | 'draw', string> = { won: '🏆', lost: '🥊', draw: '🤝' };

export interface ArenaResultCardProps {
  heroId: HeroId;
  arena: ArenaState;
  total: number;
  timeMs: number;
  onAgain: (() => void) | null;
  onDetails: () => void;
  /** Nút quay về (02/01/2027): the way out when not played alone ("Về Góc học sinh", a text button). */
  onExit?: () => void;
  note?: ReactNode;
  /** The corner buttons stay on the result (music, sound; X when there is a way out). */
  music?: boolean;
  onToggleMusic?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  /**
   * Chơi một mình từ Bài (01/01/2027): the way back ("Về Bài của em"). Given: it is the outline
   * button next to "Đấu lại" and the X in the corner; "Xem chi tiết" becomes a small text link.
   */
  onLeave?: () => void;
  leaveLabel?: string;
}

export function ArenaResultCard(p: ArenaResultCardProps) {
  const result = arenaResult(p.arena) ?? 'lost';
  const back = p.leaveLabel && p.onLeave ? p.onLeave : null;
  const stars = arenaStars(p.arena) ?? 1;
  const poses: Record<'me' | 'foe', FighterPose> = result === 'won' ? { me: 'win', foe: 'fall' } : result === 'lost' ? { me: 'idle', foe: 'win' } : { me: 'idle', foe: 'idle' };
  return (
    <GameFrame bg="bg-[#3b2a6b]" label={`${W.title}: kết quả, ${roundsLine(p.arena)}, ${p.arena.correct} trên ${p.arena.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <ArenaBackdrop heroId={p.heroId} poses={poses}>
        {p.onToggleMusic && p.onToggleMute && (
          <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4" data-arena-result-corner>
            <CornerButtons music={p.music ?? true} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.leaveLabel ? p.onLeave : undefined} />
          </div>
        )}
        <div data-arena-result={result}>
          <ResultScreen
            result={result}
            stars={stars}
            correct={p.arena.correct}
            answered={p.arena.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.arena.best}
            ending={p.arena.ending ?? 'out'}
            onAgain={p.onAgain}
            againLabel="Đấu lại"
            onChangeLevel={back ?? p.onDetails}
            changeLabel={back ? p.leaveLabel : 'Xem chi tiết'}
            note={
              <>
                <p className="text-center text-sm font-bold text-amber-100">{roundsLine(p.arena)}</p>
                {p.note}
                {!back && p.onExit && <ResultExitLink onClick={p.onExit} />}
                {back && (
                  <button type="button" onClick={p.onDetails} className="mx-auto flex min-h-12 items-center px-3 text-base font-semibold text-amber-100 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white" data-arena-details-link>
                    Xem chi tiết
                  </button>
                )}
              </>
            }
          />
        </div>
      </ArenaBackdrop>
    </GameFrame>
  );
}
