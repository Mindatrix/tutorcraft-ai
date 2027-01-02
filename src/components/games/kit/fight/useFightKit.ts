'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fxFromFps, type FxLevel, type KitSide } from '../../../../engine/gameKit';
import { summarizeFrames } from '../../../../engine/fpsStats';
import { readTier } from '../../../modes/gfxTier';
import type { FighterPose } from './Fighter';
import type { FightAct } from './FightStage';

// Game kit, the fight's hooks (10/12/2026).

const REDUCE = '(prefers-reduced-motion: reduce)';
const subscribeReduce = (fn: () => void) => {
  const m = window.matchMedia(REDUCE);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};

/** prefers-reduced-motion, kept up to date. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

const LITE_KEY = 'tc:kit-fx-lite';
const readLite = () => {
  try {
    const v = window.sessionStorage.getItem(LITE_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch {
    /* storage blocked */
  }
  return readTier() === '2d';
};

/**
 * The effects level: 'still' with reduced motion; 'lite' when chosen (or the effects tier in
 * Settings is "Tiêu chuẩn"), or by itself when the first seconds of a match run under 45 fps
 * (`sample` on: measured once, for 2 s).
 */
export function useFxLevel(sample: boolean) {
  const reduce = useReducedMotion();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [auto, setAuto] = useState<FxLevel>('full');
  const [measured, setMeasured] = useState<number | null>(null);
  const lite = chosen ?? (typeof window !== 'undefined' && readLite());
  const level: FxLevel = reduce ? 'still' : lite ? 'lite' : auto;
  const done = useRef(false);
  useEffect(() => {
    if (!sample || done.current || level !== 'full') return;
    const stamps: number[] = [];
    let id = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      stamps.push(t);
      if (t - t0 < 2000) id = requestAnimationFrame(step);
      else {
        done.current = true;
        const fps = summarizeFrames(stamps).avgFps;
        setMeasured(fps);
        setAuto((cur) => fxFromFps(fps, cur));
      }
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [sample, level]);
  const setLite = (v: boolean) => {
    try {
      window.sessionStorage.setItem(LITE_KEY, v ? '1' : '0');
    } catch {
      /* storage blocked */
    }
    setChosen(v);
    if (!v) setAuto('full');
  };
  return { level, lite: reduce ? null : lite || auto === 'lite', setLite, measuredFps: measured };
}

/** Milliseconds since `since`, updated every `every` ms while `on`. */
export function useElapsed(since: number, on: boolean, every = 100): number {
  const [now, setNow] = useState(since);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(performance.now()), every);
    return () => clearInterval(id);
  }, [on, every, since]);
  return on ? Math.max(0, now - since) : 0;
}

/** The poses after a blow: the attacker lunges, the other is knocked back, then both stand guard. */
export function useActPoses(act: FightAct | null, holdMs = 520): Record<KitSide, FighterPose> {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (!act) return;
    const t = setTimeout(() => setOver(act.n), holdMs);
    return () => clearTimeout(t);
  }, [act, holdMs]);
  if (!act || over === act.n) return { me: 'idle', foe: 'idle' };
  return act.target === 'foe' ? { me: 'attack', foe: 'hit' } : { me: 'hit', foe: 'attack' };
}

/**
 * An element's height in px (the question card: the characters stand above it). A callback ref, so
 * an element that comes and goes is measured each time; the last height stays when it is gone.
 */
export function useHeight<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setH(Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, h] as const;
}
