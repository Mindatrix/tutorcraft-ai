'use client';

import type { ReactNode } from 'react';
import { fieldClaimCount, fieldClaimResult, fieldClaimStars, type FieldClaimState } from '../../../engine/fieldclaim';
import { formatClock } from '../../../engine/gameKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen, { type KitLevel } from '../kit/fight/LobbyScreen';
import { ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import { FIELD_CSS, FieldBackdrop } from './fieldClaimScene';
import { FIELD_RULES, FIELD_WORDS as W } from './fieldClaimWords';
import { FIELD_PLAY_WORDS as P } from './fieldClaimPlay';

// Cắm Cờ Đồng Làng in a real session (PR 3): the lobby (the cấp độ the tutor set, the match's length,
// the character, the rules) and the result card (from the server's field: won, draw or "Mùa sau nhé").

function FieldScreenBackdrop({ children }: { children: ReactNode }) {
  const fx = useFxLevel(false);
  return (
    <>
      <style>{FIGHT_CSS + FIELD_CSS}</style>
      <div className="absolute inset-0 overflow-hidden" data-fx={fx.level}>
        <FieldBackdrop fx={fx.level} />
        {children}
      </div>
    </>
  );
}

export interface FieldClaimLobbyProps {
  level: KitLevel;
  minutes: number;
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

export function FieldClaimLobby(p: FieldClaimLobbyProps) {
  const fx = useFxLevel(false);
  return (
    <GameFrame bg="bg-[#6fa35a]" label={`${W.frame}: sảnh`}>
      <FieldScreenBackdrop>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <div data-lobby="field_claim">
          <LobbyScreen
            title={W.title}
            subtitle={P.lobbySubtitle(p.minutes)}
            levels={[p.level]}
            level={p.level.id}
            onLevel={() => {}}
            heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
            hero={p.heroId}
            onHero={(id) => {
              if (isHeroId(id)) p.onHero(id);
            }}
            rules={FIELD_RULES}
            extra={p.extra}
            startLabel={W.start}
            busy={p.busy}
            onStart={p.onStart}
            lite={fx.lite}
            onLite={fx.setLite}
          />
        </div>
      </FieldScreenBackdrop>
    </GameFrame>
  );
}

export interface FieldClaimResultCardProps {
  field: FieldClaimState;
  timeMs: number;
  onAgain: (() => void) | null;
  onDetails: () => void;
  note?: ReactNode;
}

export function FieldClaimResultCard(p: FieldClaimResultCardProps) {
  const result = fieldClaimResult(p.field) ?? 'lost';
  const stars = fieldClaimStars(p.field) ?? 1;
  const me = fieldClaimCount(p.field, 0);
  const bot = fieldClaimCount(p.field, 1);
  const title = result === 'won' ? W.won : result === 'draw' ? W.draw : W.lost;
  return (
    <GameFrame bg="bg-[#6fa35a]" label={`${W.frame}: kết quả, ${W.resultCells(me.cells, bot.cells)}, ${formatClock(p.timeMs)}`}>
      <FieldScreenBackdrop>
        <div data-field-claim-result={result}>
          <ResultScreen
            result={result}
            title={title}
            stars={stars}
            correct={p.field.correct[0]}
            answered={p.field.answered[0]}
            total={p.field.answered[0]}
            timeMs={p.timeMs}
            best={p.field.best[0]}
            ending="out"
            onAgain={p.onAgain}
            againLabel={W.again}
            onChangeLevel={p.onDetails}
            changeLabel={P.details}
            note={
              <>
                <div className="space-y-1 text-center text-base font-bold text-white">
                  <p data-result-cells>{W.resultCells(me.cells, bot.cells)}</p>
                  <p data-result-forts>{W.resultForts(me.fortresses)}</p>
                </div>
                {p.note}
              </>
            }
          />
        </div>
      </FieldScreenBackdrop>
    </GameFrame>
  );
}
