'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import type { FxLevel } from '../../../../engine/gameKit';
import { fxBudget } from '../../../../engine/gameKit';

// Game kit, the scene in layers (owner, 10/12/2026: 2D with depth, no 3D). A game gives its layers,
// far to near; each is drawn once as a 1600×900 tile (16:9, the height of the screen) and repeated
// three times side by side, so it covers any width. Depth is shown three ways:
//  - the camera sways slowly and each layer follows by its depth (far barely, near the most);
//  - a layer may drift on its own (clouds in the wind: `drift`, seconds per tile);
//  - a strong blow shakes the camera, each layer by its depth.
// Living details (`bits`: grass that sways, glints on the water) are small HTML pieces on top of the
// tile, so they move without redrawing it. Falling leaves fall in front of everything.
// The camera is fixed and low (the horizon is low in each game's art); at a K.O. it zooms a little
// toward the one who falls (`zoom`). fx 'lite': no sway or drift, a third of the leaves; 'still':
// nothing moves.

/** A tile is 1600 × 900 units. */
export const TILE_W = 1600;
export const TILE_H = 900;

/** A detail on a tile, placed in tile units (it moves with the tile). */
export interface SceneBit {
  x: number;
  y: number;
  w: number;
  h: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export interface ParallaxLayer {
  id: string;
  /** 0 (as far as the sky) … 1 (where the characters stand). */
  depth: number;
  /** The tile's art: SVG content in 1600 × 900 units. */
  tile: ReactNode;
  bits?: SceneBit[];
  /** Seconds to drift one tile to the left (0 or none: stays). */
  drift?: number;
}

export interface CameraZoom {
  /** 1 = none. */
  scale: number;
  /** Where to zoom, in % of the screen. */
  x: number;
  y: number;
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function Tile({ layer }: { layer: ParallaxLayer }) {
  return (
    <div className="kf-tile">
      <svg viewBox={`0 0 ${TILE_W} ${TILE_H}`} preserveAspectRatio="none" aria-hidden focusable="false">
        {layer.tile}
      </svg>
      {layer.bits?.map((b, i) => (
        <span key={i} className={`kf-bit ${b.className ?? ''}`} style={{ left: pct(b.x, TILE_W), top: pct(b.y, TILE_H), width: pct(b.w, TILE_W), height: pct(b.h, TILE_H), ...b.style }}>
          {b.children}
        </span>
      ))}
    </div>
  );
}

/** How far the camera may travel (`pan`, in tiles at depth 1): the strip of three tiles still covers the screen. */
export const PAN_MAX = 0.45;

/** One layer: the camera's sway (by depth) › the shake (by depth) › the strip of three tiles. */
export function SceneLayer({ layer, children, pan = 0 }: { layer: ParallaxLayer; children?: ReactNode; pan?: number }) {
  const drift = layer.drift ?? 0;
  // The camera travelling (a race): each layer slides by its depth, a third of the strip per tile.
  const shift = Math.max(-PAN_MAX, Math.min(PAN_MAX, pan)) * layer.depth * (100 / 3);
  return (
    <div className="kf-layer" style={{ '--d': layer.depth } as CSSProperties} data-layer={layer.id}>
      <div className="kf-layer-in">
        {children ?? (
          <div className={`kf-strip ${drift ? 'kf-drift' : pan ? 'kf-pan' : ''}`} style={drift ? ({ '--drift': `${drift}s` } as CSSProperties) : { left: '50%', transform: shift ? `translateX(calc(-50% - ${shift.toFixed(3)}%))` : 'translateX(-50%)' }}>
            <Tile layer={layer} />
            <Tile layer={layer} />
            <Tile layer={layer} />
          </div>
        )}
      </div>
    </div>
  );
}

export interface LeafLook {
  color: string;
}

/** Leaves falling in front of the scene (their number by the effects level). */
export function FallingLeaves({ fx, colors, count = 9 }: { fx: FxLevel; colors: string[]; count?: number }) {
  const n = fxBudget(fx, count);
  if (!n) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const left = (i * 37 + 11) % 100;
        const t = 9 + ((i * 7) % 6);
        return (
          <svg
            key={i}
            className="kf-leaf"
            width="14"
            height="10"
            viewBox="0 0 14 10"
            style={{ left: `${left}%`, '--t': `${t}s`, '--dl': `${-((i * 2.3) % t)}s`, '--dx': `${i % 2 ? 26 : -22}px` } as CSSProperties}
          >
            <path d="M1 5 Q7 -2 13 5 Q7 12 1 5 Z" fill={colors[i % colors.length]} />
            <path d="M2 5 L12 5" stroke="rgba(0,0,0,.25)" strokeWidth="0.8" />
          </svg>
        );
      })}
    </div>
  );
}

export interface ParallaxSceneProps {
  /** Far to near. */
  layers: ParallaxLayer[];
  /** The sky behind every layer (a CSS background). */
  sky: string;
  /** Drawn on the sky, behind the layers (a sun, a moon). */
  skyArt?: ReactNode;
  fx: FxLevel;
  /** Changes on each strong blow: the camera shakes. */
  shakeKey?: number;
  zoom?: CameraZoom | null;
  leafColors?: string[];
  /** The characters' layer (depth 1, in front of the near layer): sways, shakes and zooms with it. */
  stage?: ReactNode;
  /** In front of everything, outside the camera (no zoom): the HUD, the panels. */
  children?: ReactNode;
  /**
   * Fit the art to where the characters stand: the art's ground line (`share` of a tile's height)
   * lands at `px` from the top; under the art, the `floor` colour (hidden by the question card).
   */
  ground?: { px: number; share: number; floor: string };
  /**
   * The camera travelling sideways (12/12/2026, Đua thuyền: the river goes by as the boat moves on), in
   * tiles at depth 1, −PAN_MAX…PAN_MAX; each layer by its depth (the far hills barely). 0: still.
   */
  pan?: number;
}

/** A class that flips each time `key` changes (the shake replays even on two strong blows in a row). */
function useFlip(key: number) {
  const [seen, setSeen] = useState(key);
  const [flip, setFlip] = useState(false);
  if (key !== seen) {
    setSeen(key);
    setFlip(!flip);
  }
  return flip;
}

export default function ParallaxScene({ layers, sky, skyArt, fx, shakeKey = 0, zoom, leafColors, stage, children, ground, pan = 0 }: ParallaxSceneProps) {
  const flip = useFlip(shakeKey);
  const shake = fx === 'full' && shakeKey > 0 ? (flip ? 'kf-shake-a' : 'kf-shake-b') : '';
  const z = zoom && zoom.scale !== 1 && fx !== 'still' ? zoom : null;
  return (
    <div className={`kf-root absolute inset-0 overflow-hidden ${fx === 'lite' ? 'kf-lite' : ''} ${fx === 'still' ? 'kf-still' : ''}`} data-fx={fx}>
      <div className={`kf-cam ${shake}`} style={{ background: ground?.floor, ...(z ? { transform: `scale(${z.scale})`, transformOrigin: `${z.x}% ${z.y}%` } : null) }}>
        <div className="absolute inset-x-0 top-0" style={{ height: ground ? ground.px / ground.share : '100%' }} data-scene-art>
          <div className="absolute inset-0" style={{ background: sky }} aria-hidden>
            {skyArt}
          </div>
          {layers.map((l) => (
            <SceneLayer key={l.id} layer={l} pan={pan} />
          ))}
        </div>
        {stage && (
          <SceneLayer layer={{ id: 'stage', depth: 1, tile: null }}>
            {stage}
          </SceneLayer>
        )}
      </div>
      {leafColors && <FallingLeaves fx={fx} colors={leafColors} />}
      {children}
    </div>
  );
}
