'use client';

import Fighter, { FighterDefs } from '../kit/fight/Fighter';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import { BOSS_FIGURE_CSS, bossLook } from './bossFigure';
import { STORM_SKY, StormGlow } from './stormScene';

// Đại chiến Boss's card on the home page (11/12/2026): Kiếm Chàm facing Bông Sấm on the storm hill,
// still (no motion on the home page), the card's text below it.
export default function BossCardArt() {
  return (
    <div className="kf-root kf-still absolute inset-0 overflow-hidden" style={{ background: STORM_SKY }} aria-hidden data-boss-card-art>
      <style>{FIGHT_CSS + BOSS_FIGURE_CSS}</style>
      <StormGlow />
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <FighterDefs />
        <path d="M0 250 Q110 214 210 230 T400 222 V300 H0Z" fill="#4d6b2f" />
        <path d="M0 270 Q160 246 400 262 V300 H0Z" fill="#3f5a26" />
        <Fighter side="me" look="kiem-cham" x={118} y={258} height={128} facing={1} pose="attack" lite />
        <Fighter side="foe" look={bossLook(2)} x={286} y={256} height={128} facing={-1} pose="hit" lite />
      </svg>
    </div>
  );
}
