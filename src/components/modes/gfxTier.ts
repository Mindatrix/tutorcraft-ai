'use client';

import { canUseWebGL } from './gfx';

// Effects quality the player picked in Settings ("Tiêu chuẩn" = '2d', "Cao" = 'low', "Siêu cao" =
// 'high'). Every game draws on the 2D stage; the tier only decides how heavy the effects around it
// are (RainbowEdge shader, question-frame blur, sound). Remembered for the browser session.

export type RenderTier = 'high' | 'low' | '2d';

const KEY = 'tc:gfx-tier';
const OLD_LITE_KEY = 'tc:gfx-lite';

export function readTier(): RenderTier {
  if (typeof window === 'undefined') return 'high';
  if (!canUseWebGL()) return '2d';
  try {
    const v = window.sessionStorage.getItem(KEY);
    if (v === 'high' || v === 'low' || v === '2d') return v;
    if (window.sessionStorage.getItem(OLD_LITE_KEY) === '1') return '2d';
  } catch {
    /* storage blocked: decide from WebGL alone */
  }
  return 'high';
}

export function saveTier(tier: RenderTier | null): void {
  try {
    if (tier) window.sessionStorage.setItem(KEY, tier);
    else window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(OLD_LITE_KEY);
  } catch {
    /* ignore */
  }
}
