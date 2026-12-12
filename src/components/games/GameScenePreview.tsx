'use client';

import type { GameMode } from '../../engine';
import { flatLookFor } from './kit/hero/flatLook';
import type { HeroLook } from './stageKit';
import RiverScene, { type RiverBoat } from './kayak/RiverScene';
import { BOT_LOOK, teamLook } from './kayak/Kayak';
import LakeScene from './fishing/LakeScene';
import MountainScene from './climb/MountainScene';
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

/** Boats at the start: the student and the bot (solo), or the two teams (class match). */
function startBoats(hero: HeroLook, classMatch: boolean): RiverBoat[] {
  if (classMatch) {
    return [
      { id: 'sky', legs: 0, tone: 'sky', look: teamLook('sky'), name: 'Đội Xanh', stroke: 'rest' },
      { id: 'orange', legs: 0, tone: 'orange', look: teamLook('orange'), name: 'Đội Cam', stroke: 'rest' },
    ];
  }
  return [
    { id: 'me', legs: 0, tone: 'sky', look: flatLookFor(hero), name: 'Em', me: true, stroke: 'rest' },
    { id: 'bot', legs: 0, tone: 'orange', look: BOT_LOOK, name: 'Bot', stroke: 'rest' },
  ];
}

export default function GameScenePreview({ game, hero, legs = 10, classMatch = false, className = '' }: { game: SceneGame; hero: HeroLook; legs?: number; classMatch?: boolean; className?: string }) {
  return (
    <div className={`relative aspect-[16/9] w-full overflow-hidden ${className}`} data-scene={game}>
      {game === 'kayak_rush' ? (
        <RiverScene boats={startBoats(hero, classMatch)} total={Math.max(2, legs)} hero={hero} layout="across" />
      ) : game === 'boss_raid' ? (
        <RaidStage heroes={classMatch ? classHeroes() : [flatLookFor(hero)]} pose={1} hp={raidSoloHp(legs)} maxHp={raidSoloHp(legs)} showHp={!classMatch} />
      ) : game === 'tug_of_war' ? (
        <TugStage {...(classMatch ? classSides(null) : soloSides(flatLookFor(hero)))} lean={0} lineLabel={`${TUG_WORDS.line} · ${classMatch ? tugLine(legs) : tugSoloLine(legs)} nấc`} />
      ) : game === 'mountain_climb' ? (
        <MountainScene hero={hero} steps={0} height={mountainHeight(legs)} stations={climbStations(mountainHeight(legs))} best={null} pose="climb" />
      ) : (
        <LakeScene hero={hero} line="in" bossPhase={1} shield={false} />
      )}
    </div>
  );
}
