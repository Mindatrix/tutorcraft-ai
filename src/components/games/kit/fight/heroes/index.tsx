'use client';

import type { ComponentType } from 'react';
import { useSvgId } from '../../../stageKit';
import FighterShell, { type FighterShellProps } from '../FighterShell';
import { HEROES, heroById, type HeroId } from './heroData';
import { HeroFigure, type HeroSpec } from './heroRig';
import { KIEM_CHAM } from './kiemCham';
import { THUONG_DO } from './thuongDo';
import { CUNG_XANH } from './cungXanh';
import { QUYEN_VANG } from './quyenVang';

// Game kit, the four characters as components (11/12/2026). Each takes the same props as the kit's
// Fighter (place, facing, state, streak, shadow) plus `lite` (the light effects mode: the small
// details are left out). Their portraits for the selection screen are drawn from the same figure.

export const HERO_SPECS: Record<HeroId, HeroSpec> = {
  'kiem-cham': KIEM_CHAM,
  'thuong-do': THUONG_DO,
  'cung-xanh': CUNG_XANH,
  'quyen-vang': QUYEN_VANG,
};

export type HeroFighterProps = Omit<FighterShellProps, 'children' | 'tall' | 'lunge' | 'hero'> & { lite?: boolean };

/** A shadow is one dark colour (no filter: cheap on a phone). */
const SHADOW = '#1e2436';

function makeHero(id: HeroId): ComponentType<HeroFighterProps> {
  const info = heroById(id)!;
  const spec = HERO_SPECS[id];
  function Hero({ lite, ...p }: HeroFighterProps) {
    const k = p.height / 100;
    return (
      <FighterShell {...p} tall={info.tall} lunge={info.lunge} hero={id}>
        <g transform={`scale(${k})`}>
          <HeroFigure spec={spec} pose={p.shadow ? 'idle' : p.pose} mono={p.shadow ? SHADOW : undefined} lite={lite} />
        </g>
      </FighterShell>
    );
  }
  Hero.displayName = info.name;
  return Hero;
}

export const KiemCham = makeHero('kiem-cham');
export const ThuongDo = makeHero('thuong-do');
export const CungXanh = makeHero('cung-xanh');
export const QuyenVang = makeHero('quyen-vang');

export const HERO_COMPONENTS: Record<HeroId, ComponentType<HeroFighterProps>> = {
  'kiem-cham': KiemCham,
  'thuong-do': ThuongDo,
  'cung-xanh': CungXanh,
  'quyen-vang': QuyenVang,
};

/** The portrait for the selection screen: head and shoulders on a disc of the character's colour. */
export function HeroPortrait({ id, size = 88, lite }: { id: HeroId; size?: number; lite?: boolean }) {
  const info = heroById(id)!;
  const b = HERO_SPECS[id].body;
  const top = b.headY - b.headR * 2.4;
  const span = b.shoulderY + 30 - top;
  const cx = 4;
  const clip = useSvgId('hp');
  return (
    <svg width={size} height={size} viewBox={`${cx - span / 2} ${top} ${span} ${span}`} role="img" aria-label={`Chân dung ${info.name}`} data-portrait={id}>
      <defs>
        <clipPath id={clip}>
          <circle cx={cx} cy={top + span / 2} r={span / 2 - 1} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={top + span / 2} r={span / 2 - 1} fill={info.trail} />
      <g clipPath={`url(#${clip})`}>
        <HeroFigure spec={HERO_SPECS[id]} pose="idle" lite={lite} />
      </g>
      <circle cx={cx} cy={top + span / 2} r={span / 2 - 1 - span * 0.025} fill="none" stroke={info.color} strokeWidth={span * 0.05} />
    </svg>
  );
}

export { HEROES };
