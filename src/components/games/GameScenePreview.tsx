'use client';

import type { GameMode } from '../../engine';
import { flatLookFor } from './kit/hero/flatLook';
import type { HeroLook } from './stageKit';
import KayakCardArt from './kayak/KayakCardArt';
import FishingCardArt from './fishing/FishingCardArt';
import HaGiangMountain from './climb/haGiangMountain';
import { DEFAULT_CLIMBER } from './climb/climbHero';
import { climbStations, mountainHeight, raidSoloHp, tugLine, tugSoloLine } from '../../engine';
import TugStage from './tug/TugStage';
import { classSides, soloSides } from './tug/TugClassBoard';
import { TUG_WORDS } from './tug/tugWords';
import RaidStage from './raid/RaidStage';
import { classHeroes } from './raid/RaidClassBoard';

// The scene of Đua thuyền, Câu cá, Leo núi (07/12/2026), Kéo co or Đại chiến Boss (09/12/2026) at rest (owner, 05/12/2026): Game Studio step 2 and the student's
// waiting screen show the game's own scene, drawn by the game itself, instead of the Boss arena.
// prefers-reduced-motion: the scenes keep still on their own.

export type SceneGame = Extract<GameMode, 'kayak_rush' | 'river_fishing' | 'mountain_climb' | 'tug_of_war' | 'boss_raid'>;

export function isSceneGame(game: GameMode | null | undefined): game is SceneGame {
  return game === 'kayak_rush' || game === 'river_fishing' || game === 'mountain_climb' || game === 'tug_of_war' || game === 'boss_raid';
}

export default function GameScenePreview({ game, hero, legs = 10, classMatch = false, className = '' }: { game: SceneGame; hero: HeroLook; legs?: number; classMatch?: boolean; className?: string }) {
  return (
    <div className={`relative aspect-[16/9] w-full overflow-hidden ${className}`} data-scene={game}>
      {game === 'kayak_rush' ? (
        // Đua thuyền on the game kit (12/12/2026): its own river and two of the kit's characters, still.
        <KayakCardArt wide />
      ) : game === 'boss_raid' ? (
        <RaidStage heroes={classMatch ? classHeroes() : [flatLookFor(hero)]} pose={1} hp={raidSoloHp(legs)} maxHp={raidSoloHp(legs)} showHp={!classMatch} />
      ) : game === 'tug_of_war' ? (
        <TugStage {...(classMatch ? classSides(null) : soloSides(flatLookFor(hero)))} lean={0} lineLabel={`${TUG_WORDS.line} · ${classMatch ? tugLine(legs) : tugSoloLine(legs)} nấc`} />
      ) : game === 'mountain_climb' ? (
        // Leo núi on the Hà Giang road (01/01/2027), as the game itself: the climber at the foot, still.
        <HaGiangMountain hero={DEFAULT_CLIMBER} steps={0} height={mountainHeight(legs)} stations={climbStations(mountainHeight(legs))} best={null} pose="climb" still />
      ) : (
        // Câu cá on the game kit (13/12/2026): its own lotus pond, an angler of the kit and Cá khủng, still.
        <FishingCardArt wide />
      )}
    </div>
  );
}
