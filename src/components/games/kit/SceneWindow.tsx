'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// Game kit, the question step on a phone (owner, 04/12/2026): the free space under the answers is a
// small window onto the game's scene (Câu cá: the character reeling the fish in). It only takes the
// space left over: the answers keep their size, and when the window would be shorter than MIN_H (a
// short screen, a long question) nothing is drawn. The game draws the picture at the size given.

const MIN_H = 120;

/** `marker`: the data attribute that says whether the picture is shown ('shown' / 'hidden'). */
export default function SceneWindow({ children, className = '', marker = 'scene-window' }: { children: (w: number, h: number) => ReactNode; className?: string; marker?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = size;
  const show = W > 0 && H >= MIN_H;
  const data = { [`data-${marker}`]: show ? 'shown' : 'hidden' };

  // The box is positioned absolutely inside, so the picture never adds to the height it is given.
  return (
    <div ref={ref} className={`relative min-h-0 ${className}`} {...data}>
      {show && <div className="absolute inset-0 overflow-hidden rounded-2xl ring-1 ring-white/10">{children(W, H)}</div>}
    </div>
  );
}
