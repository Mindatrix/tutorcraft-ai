'use client';

import { useMemo, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { banhMiPraise, banhMiStars, type BanhMiState } from '../../../engine/banhmi';
import { formatClock } from '../../../engine/gameKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen, { type KitLevel } from '../kit/fight/LobbyScreen';
import { ResultExitLink, ResultScreen } from '../kit/fight/FlowOverlays';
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
  /** Nút quay về (02/01/2027): the way out when not played alone ("Về Góc học sinh", a text button). */
  onExit?: () => void;
  note?: ReactNode;
  music?: boolean;
  onToggleMusic?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  /**
   * Chơi một mình từ Bài (01/01/2027): the way back ("Về Bài của em"). Given: an X "Đóng" in the
   * corner, the main button reads "Chơi lại", the outline button goes back to the lesson and
   * "Xem chi tiết" becomes a small text link.
   */
  onLeave?: () => void;
  leaveLabel?: string;
}

/** Main button label when playing alone from a lesson. */
export const BANH_MI_SOLO_AGAIN = 'Chơi lại';

export function BanhMiResultCard(p: BanhMiResultCardProps) {
  const won = p.shift.ending === 'won';
  const back = p.leaveLabel && p.onLeave ? p.onLeave : null;
  const stars = banhMiStars(p.shift) ?? 1;
  const hearts = banhMiPraise(p.shift).map((x) => x.hearts);
  return (
    <GameFrame bg="bg-[#7c4a2a]" label={`${W.frame}: kết quả, ${p.shift.correct} trên ${p.shift.items.length} món đúng, ${formatClock(p.timeMs)}`}>
      <BanhMiBackdrop>
        {back && (
          <div className="absolute inset-x-0 top-0 z-30 flex justify-end gap-2 px-3 pt-2 sm:px-6 sm:pt-4" data-banh-mi-result-corner>
            {p.onToggleMusic && p.onToggleMute && <CornerButtons music={p.music ?? true} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} />}
            <button
              type="button"
              onClick={back}
              aria-label="Đóng"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/55 text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/80 focus-visible:ring-2 focus-visible:ring-white"
              data-banh-mi-close
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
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
            againLabel={back ? BANH_MI_SOLO_AGAIN : W.again}
            onChangeLevel={back ?? p.onDetails}
            changeLabel={back ? p.leaveLabel : P.details}
            note={
              <>
                <div className="space-y-1 text-center text-base font-bold text-white">
                  {hearts.length > 0 && <p data-result-hearts>{W.heartsLine(hearts)}</p>}
                  {!won && <p>{W.shiftOverNote}</p>}
                </div>
                {p.note}
                {!back && p.onExit && <ResultExitLink onClick={p.onExit} />}
                {back && (
                  <button type="button" onClick={p.onDetails} className="mx-auto flex min-h-12 items-center px-3 text-base font-semibold text-amber-100 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white" data-banh-mi-details-link>
                    {P.details}
                  </button>
                )}
              </>
            }
          />
        </div>
      </BanhMiBackdrop>
    </GameFrame>
  );
}
