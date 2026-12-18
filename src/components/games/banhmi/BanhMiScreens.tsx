'use client';

import { useMemo, type ReactNode } from 'react';
import { banhMiPraise, banhMiStars, type BanhMiState } from '../../../engine/banhmi';
import { formatClock } from '../../../engine/gameKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen, { type KitLevel } from '../kit/fight/LobbyScreen';
import { ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import { BANH_MI_CSS, BANH_MI_FLOOR, BANH_MI_GROUND, BANH_MI_SKY, BanhMiSun, banhMiLayers } from './banhMiScene';
import { BANH_MI_PLAY_WORDS as P, BANH_MI_RULES, BANH_MI_WORDS as W } from './banhMiWords';

// Quán Bánh Mì Từ Vựng in a real session (PR 3): the lobby (the cấp độ the tutor set, the character,
// the rules) and the result card (from the server's shift: "Đắt khách!" or "Hết ca", never "thua").

/** The street and the cart behind the lobby and the result. */
function BanhMiBackdrop({ children }: { children: ReactNode }) {
  const fx = useFxLevel(false);
  const layers = useMemo(() => banhMiLayers(), []);
  return (
    <>
      <style>{FIGHT_CSS + BANH_MI_CSS}</style>
      <div className="absolute inset-0 overflow-hidden" data-fx={fx.level}>
        <ParallaxScene layers={layers} sky={BANH_MI_SKY} skyArt={<BanhMiSun />} fx={fx.level} ground={{ px: 420, share: BANH_MI_GROUND, floor: BANH_MI_FLOOR }}>
          {children}
        </ParallaxScene>
      </div>
    </>
  );
}

export interface BanhMiLobbyProps {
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
}

export function BanhMiLobby(p: BanhMiLobbyProps) {
  const fx = useFxLevel(false);
  return (
    <GameFrame bg="bg-[#7c4a2a]" label={`${W.frame}: sảnh`}>
      <BanhMiBackdrop>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <div data-lobby="banh_mi_shop">
          <LobbyScreen
            title={W.title}
            subtitle={P.lobbySubtitle}
            levels={[p.level]}
            level={p.level.id}
            onLevel={() => {}}
            heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
            hero={p.heroId}
            onHero={(id) => {
              if (isHeroId(id)) p.onHero(id);
            }}
            rules={BANH_MI_RULES}
            extra={p.extra}
            startLabel={W.start}
            busy={p.busy}
            onStart={p.onStart}
            lite={fx.lite}
            onLite={fx.setLite}
          />
        </div>
      </BanhMiBackdrop>
    </GameFrame>
  );
}

export interface BanhMiResultCardProps {
  shift: BanhMiState;
  timeMs: number;
  onAgain: (() => void) | null;
  onDetails: () => void;
  note?: ReactNode;
}

export function BanhMiResultCard(p: BanhMiResultCardProps) {
  const won = p.shift.ending === 'won';
  const stars = banhMiStars(p.shift) ?? 1;
  const hearts = banhMiPraise(p.shift).map((x) => x.hearts);
  return (
    <GameFrame bg="bg-[#7c4a2a]" label={`${W.frame}: kết quả, ${p.shift.correct} trên ${p.shift.items.length} món đúng, ${formatClock(p.timeMs)}`}>
      <BanhMiBackdrop>
        <div data-banh-mi-result={won ? 'won' : 'shift-over'}>
          <ResultScreen
            result={won ? 'won' : 'lost'}
            title={won ? W.won : W.shiftOver}
            stars={stars}
            correct={p.shift.correct}
            answered={p.shift.items.length}
            total={p.shift.items.length}
            timeMs={p.timeMs}
            best={p.shift.best}
            ending="out"
            onAgain={p.onAgain}
            againLabel={W.again}
            onChangeLevel={p.onDetails}
            changeLabel={P.details}
            note={
              <>
                <div className="space-y-1 text-center text-base font-bold text-white">
                  {hearts.length > 0 && <p data-result-hearts>{W.heartsLine(hearts)}</p>}
                  {!won && <p>{W.shiftOverNote}</p>}
                </div>
                {p.note}
              </>
            }
          />
        </div>
      </BanhMiBackdrop>
    </GameFrame>
  );
}
