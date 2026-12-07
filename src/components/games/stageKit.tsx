'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';

// Shared pieces of the 2D game stages (03/12/2026): Kayak Rush, Câu Cá Trại Hè and the games after.

/** Width of an element in CSS pixels (`fallback` until measured): stages draw in real pixels. */
export function useWidth(fallback = 360) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Width and height of an element in CSS pixels: a full-screen stage draws in real pixels. */
export function useSize(fallback = { w: 360, h: 640 }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(240, Math.round(e.contentRect.width)), h: Math.max(240, Math.round(e.contentRect.height)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** An id usable inside url(#…) (React's useId may hold characters CSS does not accept there). */
export function useSvgId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/** The student's character for a stage: the picked character's picture, or the class emoji. */
export interface HeroLook {
  avatar: string;
  /** /characters/thumbs/… (demo), else the emoji is drawn. */
  thumb?: string | null;
  /** The thumb is a standing person: zoom on head to mid-body. */
  bust?: boolean;
}

/**
 * The picked character in a round frame (SVG), zoomed so the face is easy to see.
 * Thumbs are 1:1 renders of the whole body, all framed alike: a person's head starts at 11 % of the
 * height and the feet end near 88 %. The figures are slim, so the crop is 8–36 %: head to mid-body,
 * with the face large enough to read. Animals and robots fill more of the frame: show most of it.
 */
export function Portrait({ hero, cx, cy, r, ring }: { hero: HeroLook; cx: number; cy: number; r: number; ring: string }) {
  const clipId = useSvgId('pt');
  if (!hero.thumb) {
    return (
      <text x={cx} y={cy + r * 0.4} textAnchor="middle" fontSize={r * 1.25}>
        {hero.avatar}
      </text>
    );
  }
  const bust = hero.bust ?? true;
  const size = bust ? (2 * r) / 0.28 : (2 * r) / 0.75;
  const top = cy - r - (bust ? 0.08 : 0.1) * size;
  return (
    <g>
      <clipPath id={clipId}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r + 1.5} fill="#f8fafc" stroke={ring} strokeWidth="2.5" />
      <image href={hero.thumb} x={cx - size / 2} y={top} width={size} height={size} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid meet" />
    </g>
  );
}
