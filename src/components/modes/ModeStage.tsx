'use client';

import { useState, type ReactNode } from 'react';
import ArenaHUD, { type ArenaHUDProps } from '../hud/ArenaHUD';
import type { GameMode } from '../../engine';
import { readTier, saveTier, type RenderTier } from './gfxTier';

// Stage of a boss-battle game (03/12/2026: 2D only). The game's HUD toolbar sits docked above the 2D
// canvas; the canvas draws its own HP bars and the skills stay under the question. The effects tier
// picked in Settings is remembered for the browser session.

type BossMode = Exclude<GameMode, 'kayak_rush'>;

/** What the in-game HUD needs from the arena (WP10); the stage adds the game, tier and layout. */
export type StageHud = Omit<ArenaHUDProps, 'game' | 'tier' | 'onTier' | 'docked'>;

export default function ModeStage({ mode, fallback, hud }: { mode: BossMode; fallback: ReactNode; hud?: StageHud }) {
  const [tier, setTier] = useState<RenderTier>(readTier);
  const pickTier = (t: RenderTier) => {
    saveTier(t);
    setTier(t);
  };
  return (
    <div className="space-y-1">
      {hud && <ArenaHUD {...hud} game={mode} tier={tier} onTier={pickTier} docked />}
      {fallback}
    </div>
  );
}
