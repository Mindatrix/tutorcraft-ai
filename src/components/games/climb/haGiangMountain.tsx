'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FxLevel, StreakLook } from '../../../engine/gameKit';
import type { HeroId } from '../kit/fight/heroes/heroData';
import { round2 } from '../kit/svgNum';
import type { SceneApi } from '../kit/vietnam-scenes/index';
import { ClimbHero, type ClimbPose } from './climbHero';
import { ROAD_SAMPLES, cameraShift, roadClimberHeight, roadPoint, roadWalk, type Pt } from './climbFlow';
import { CLIMB_WORDS as W } from './climbWords';
import HaGiangMarkers from './haGiangMarkers';
import type { MountainMark } from './MountainScene';

// Cảnh Việt Nam, Bước 5 (Đạt, 01/01/2027): Leo núi on the Hà Giang pass road (hagiang, by day:
// the old scene was a highland morning). The mountain and the sky of the old scene give way to the
// picture; the road is the scene's own (pointAt, read once the picture is in and again on each resize),
// and the climber walks along it. The camera (Đạt's choice A) slides the whole picture up, with the
// stations and the flags on it, so the climber always stands on the road just above the question card;
// under the picture's bottom edge a fill of the edge's own colour goes on, with a soft blend, so no cut
// shows when the card hides between questions. With "reduce motion" on, the camera and the climber move
// at once; in the light mode the picture stands still. A picture that does not load: the scene is drawn
// in code (the set does it), and the road is the same.

const VietnamScene = dynamic(() => import('../kit/vietnam-scenes/VietnamScene').then((m) => m.VietnamScene), { ssr: false });

export const CLIMB_VN_SCENE = 'hagiang' as const;
/** The fill under the picture before its bottom edge is read (the forest at the foot of the road). */
export const CLIMB_FILL = '#1f3327';
/** The scene is wider than the screen by this much on each side: the stage sways ±10 px. */
const PAD = 14;
/** The climb along the road (ms), as long as the camera's slide. */
const WALK_MS = 700;

const CSS = `
.hg-cam{transition:transform .7s cubic-bezier(.3,.7,.4,1)}
.hg-rest{animation:hg-rest 2.4s ease-out both}
@keyframes hg-rest{0%{opacity:0;transform:translateY(6px)}15%,75%{opacity:1;transform:translateY(0)}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.hg-cam{transition:none}.hg-rest{animation:none;opacity:1}}
`;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The mean colour of the canvas' last rows (the picture's bottom edge), or null. */
function edgeColour(canvas: HTMLCanvasElement | null): string | null {
  if (!canvas || !canvas.width || !canvas.height) return null;
  try {
    const g = canvas.getContext('2d');
    const d = g?.getImageData(0, canvas.height - 3, canvas.width, 3).data;
    if (!d) return null;
    let r = 0;
    let gr = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (d[i + 3] < 200) continue;
      r += d[i];
      gr += d[i + 1];
      b += d[i + 2];
      n += 1;
    }
    return n > 10 ? `rgb(${Math.round(r / n)},${Math.round(gr / n)},${Math.round(b / n)})` : null;
  } catch {
    return null;
  }
}

/** `c` (an rgb() or #rrggbb colour) mixed with the deep forest shade by `k` (0: c, 1: the shade). */
function shade(c: string, k: number): string {
  const m = c.match(/\d+/g);
  const rgb = c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (m ?? []).slice(0, 3).map(Number);
  if (rgb.length < 3 || rgb.some((v) => !Number.isFinite(v))) return c;
  const to = [14, 24, 19];
  return `rgb(${rgb.map((v, i) => Math.round(v + (to[i] - v) * k)).join(',')})`;
}

/**
 * The frame's real size (the kit's useSize keeps at least 240 px, taller than a 16:9 card on a phone:
 * the road would be placed for a frame that is not there).
 */
function useFrameSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 640 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(1, Math.round(e.contentRect.width)), h: Math.max(1, Math.round(e.contentRect.height)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export interface HaGiangMountainProps {
  /** The student's character; null: no climber (the projector's class mountain). */
  hero: HeroId | null;
  steps: number;
  /** Steps to the top. */
  height: number;
  stations: number[];
  best: number | null;
  pose: ClimbPose;
  /** The steps before this answer (the climber walks up from there). */
  from?: number;
  /** Changes on a wrong answer or a time-out: "Nghỉ chân" shows over the climber. */
  restKey?: number;
  marks?: MountainMark[];
  streak?: StreakLook;
  poseKey?: number | string;
  fx?: FxLevel;
  /** The camera: the lowest y seen (the question card's top, px). Left out: the frame's bottom. */
  viewBottom?: number;
  /** The HUD's bottom (px): no station or flag is drawn under it. */
  clearTop?: number;
  /** The light mode, the lobby: the picture stands still. */
  still?: boolean;
  /** The summit's y on the screen now (px), for the summit's zoom. */
  onPeak?: (y: number) => void;
}

export default function HaGiangMountain({ hero, steps, height, stations, best, pose, from, restKey = 0, marks = [], streak, poseKey, fx = 'full', viewBottom, clearTop = 0, still = false, onPeak }: HaGiangMountainProps) {
  const [ref, { w, h }] = useFrameSize();
  const boxRef = useRef<HTMLDivElement>(null);
  const walkRef = useRef<SVGGElement>(null);
  const api = useRef<SceneApi | null>(null);
  const [road, setRoad] = useState<Pt[] | null>(null);
  const [fill, setFill] = useState(CLIMB_FILL);
  // No slide for the first placing (the picture comes in where it belongs).
  const [settled, setSettled] = useState(false);
  const BW = w + PAD * 2;
  const total = Math.max(1, height);

  // The road, in px of the scene's box, read after the scene has drawn at this size (two frames: the
  // scene's own resize runs first).
  const read = useCallback(() => {
    const a = api.current;
    const box = boxRef.current;
    if (!a || !box) return;
    const bw = box.clientWidth;
    const bh = box.clientHeight;
    const pts: Pt[] = [];
    for (let i = 0; i <= ROAD_SAMPLES; i += 1) {
      const q = a.pointAt(i / ROAD_SAMPLES);
      if (!q) return;
      pts.push({ x: round2(q.x * bw), y: round2(q.y * bh) });
    }
    setRoad(pts);
    setFill((f) => edgeColour(box.querySelector('canvas')) ?? f);
  }, []);
  useEffect(() => {
    let b = 0;
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(read);
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [w, h, read]);
  useEffect(() => {
    if (!road || settled) return;
    const t = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(t);
  }, [road, settled]);

  const p = Math.max(0, Math.min(total, steps)) / total;
  const now = road ? roadPoint(road, p) : null;
  // Whole px: a slide of a fraction would leave a hairline between the picture and the fill under it.
  // With no card (the lobby, the card art): the frame's own bottom, so the climber's feet stay in it
  // (a small 16:9 card on a phone crops the picture's foot).
  const camY = now ? Math.round(cameraShift(now.y, viewBottom ?? h)) : 0;
  const FH = Math.round(roadClimberHeight(h));
  const peakY = road ? roadPoint(road, 1).y - camY : null;

  useEffect(() => {
    if (peakY !== null) onPeak?.(peakY);
  }, [peakY, onPeak]);

  // The climb: the climber walks along the road from the step before (the camera slides with it).
  const walkKey = `${from ?? steps}-${steps}`;
  const roadRef = useRef(road);
  useEffect(() => {
    roadRef.current = road;
  }, [road]);
  useEffect(() => {
    const r = roadRef.current;
    const g = walkRef.current;
    if (!r || !g || from === undefined || from === steps || fx === 'still' || reduced() || typeof g.animate !== 'function') return;
    const end = roadPoint(r, p);
    const pts = roadWalk(r, Math.max(0, Math.min(total, from)) / total, p);
    const anim = g.animate(
      pts.map((q) => ({ transform: `translate(${round2(q.x - end.x)}px, ${round2(q.y - end.y)}px)` })),
      { duration: WALK_MS, easing: 'ease-in-out' },
    );
    return () => anim.cancel();
    // replays only for a new climb, not on a resize
  }, [walkKey, !!road]); // eslint-disable-line react-hooks/exhaustive-deps

  // The blend under the picture: from its edge (12 % of the height, under the road's foot) into its own
  // colour, then down into the forest's shade, so no cut and no flat band shows when the card hides.
  const fade = Math.max(32, Math.round(h * 0.12));
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" data-mountain={`${steps}/${height}`} data-mountain-sky="hagiang" data-vn-road={road ? 'ready' : 'wait'}>
      <style>{CSS}</style>
      <div
        ref={boxRef}
        className={`absolute top-0 ${settled ? 'hg-cam' : ''}`}
        style={{ left: -PAD, width: BW, height: h, transform: camY ? `translate3d(0, ${-camY}px, 0)` : undefined, opacity: road ? 1 : 0 }}
        data-camera={camY}
      >
        <div className="absolute inset-0" data-vn-scene={CLIMB_VN_SCENE} style={{ filter: 'saturate(.88)' }}>
          <VietnamScene id={CLIMB_VN_SCENE} progress={p} paused={still} onReady={(a) => { api.current = a; read(); }} />
        </div>
        {/* Under the picture's edge: its own colour, blended in (the camera lifts the picture) */}
        <div className="absolute inset-x-0" style={{ top: h - fade, height: fade, background: `linear-gradient(180deg, transparent, ${fill})` }} aria-hidden />
        <div className="absolute inset-x-0" style={{ top: h - 2, height: h + 2, background: `linear-gradient(180deg, ${fill} 0%, ${shade(fill, 0.55)} 30%, ${shade(fill, 0.85)} 70%)` }} aria-hidden data-vn-fill={fill} />
        {road && (
          <HaGiangMarkers
            width={BW}
            height={h}
            pointAt={(q) => {
              const pt = roadPoint(road, q);
              return { x: pt.x / BW, y: pt.y / h };
            }}
            steps={steps}
            total={total}
            stations={stations}
            stationNames={W.stations}
            best={best}
            bestShort={W.bestShort}
            marks={marks}
            clearTop={clearTop + camY}
            avoid={hero && now ? { x: now.x, y: now.y, r: FH } : null}
          />
        )}
        {road && now && hero && (
          <svg width={BW} height={h} viewBox={`0 0 ${BW} ${h}`} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
            <g transform={`translate(${round2(now.x)} ${round2(now.y)})`}>
              <g ref={walkRef}>
                <ClimbHero id={hero} pose={pose} size={FH} facing={pose === 'summit' ? 1 : now.facing} poseKey={poseKey} streak={streak} fx={fx} />
              </g>
              {restKey > 0 && (
                <g transform={`translate(${Math.round(-32 + now.facing * FH * 0.1)} ${Math.round(-FH * 1.12)})`} data-rest="">
                  <g key={restKey} className="hg-rest">
                    <rect x={0} y={-16} width={64} height={20} rx={10} fill="#fff" stroke="#475569" strokeWidth={1} />
                    <text x={32} y={-2} textAnchor="middle" fontSize={11} fontWeight={800} fill="#334155">
                      {W.rest}
                    </text>
                  </g>
                </g>
              )}
            </g>
          </svg>
        )}
      </div>
    </div>
  );
}
