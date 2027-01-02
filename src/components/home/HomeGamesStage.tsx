'use client';

import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type FocusEvent, type ReactNode } from 'react';

// "Trò chơi", the band right after the hero (trang bìa v2, 23/12/2026). Three ways to show it:
//   scroll  (≥ 768 px, no "reduce motion"): the band is 300svh tall; its frame stays pinned in the
//           middle of the screen (sticky) while the 9 cards climb a diagonal staircase from bottom
//           left to top right with the scroll. Three depths: near cards drift faster than far ones.
//           The frame shrinks a little; the card in focus comes to the centre. The next band then
//           scrolls up as usual.
//   slide   (< 768 px, no "reduce motion"): a plain list; each card slides in as it reaches the screen.
//   static  ("reduce motion", or before the page's script runs): a still grid of three columns.
// Only transform and opacity move. The scroll is read by one requestAnimationFrame loop, running only
// while the band is on screen; it writes one CSS variable (--p, 0…1) on the band. Every card's
// position is computed from --p by CSS. DOM and tab order are the catalog's; a "Sắp có" card is
// not a link and takes no focus.

export const STAGE_SCROLL_QUERY = '(min-width: 768px) and (prefers-reduced-motion: no-preference)';
export const STAGE_SLIDE_QUERY = '(max-width: 767.98px) and (prefers-reduced-motion: no-preference)';
/** The band's height in scroll mode. */
export const STAGE_HEIGHT = '300svh';

/** Depths, far → near: how fast a card drifts, and how big it is. */
export const STAGE_DEPTHS = [
  { speed: 0.78, scale: 0.88 },
  { speed: 1, scale: 1 },
  { speed: 1.26, scale: 1.08 },
] as const;

/** Where card i of n sits on the scroll (0…1) and its depth (far, middle, near in turn). */
export function stageCard(i: number, n: number): { at: number; depth: (typeof STAGE_DEPTHS)[number] } {
  return { at: n > 1 ? i / (n - 1) : 0, depth: STAGE_DEPTHS[[1, 0, 2][i % 3]] };
}

/** How far through the band the page has scrolled (0 when its top reaches the top of the screen). */
export function stageProgress(top: number, height: number, viewport: number): number {
  const run = height - viewport;
  if (run <= 0) return 0;
  return Math.min(1, Math.max(0, -top / run));
}

/** The CSS of card i in scroll mode: everything from --p, so only the variable changes. */
export function stageCardStyle(i: number, n: number): CSSProperties {
  const { at, depth } = stageCard(i, n);
  const rel = `((var(--p, 0) - ${at.toFixed(4)}) * ${n - 1})`;
  return {
    transform: `translate(-50%, -50%) translate3d(calc(${rel} * ${depth.speed} * var(--sx)), calc(${rel} * ${depth.speed} * var(--sy) * -1), 0) scale(max(0.6, calc((1 - ${rel} * ${rel} * 0.05) * ${depth.scale})))`,
    opacity: `max(0, calc(1 - ${rel} * ${rel} * 0.11))`,
    zIndex: `calc(1000 - ${rel} * ${rel} * 10)` as unknown as number,
  };
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export interface StageCard {
  id: string;
  on: boolean;
  node: ReactNode;
}

export default function HomeGamesStage({ id, labelledBy, heading, cards }: { id: string; labelledBy: string; heading: ReactNode; cards: StageCard[] }) {
  const scroll = useMedia(STAGE_SCROLL_QUERY);
  const slide = useMedia(STAGE_SLIDE_QUERY);
  const mode = scroll ? 'scroll' : slide ? 'slide' : 'static';
  const root = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement | null>(null);

  // scroll: one rAF loop while the band is on screen, writing --p.
  useEffect(() => {
    const el = root.current;
    if (mode !== 'scroll' || !el) return;
    let raf = 0;
    let last = -1;
    const tick = () => {
      const r = el.getBoundingClientRect();
      const p = stageProgress(r.top, r.height, window.innerHeight);
      if (Math.abs(p - last) > 0.0005) {
        el.style.setProperty('--p', p.toFixed(4));
        last = p;
      }
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (e?.isIntersecting) raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.style.removeProperty('--p');
    };
  }, [mode]);

  // slide: each card waits below until it reaches the screen, then slides in.
  useEffect(() => {
    const ul = list.current;
    if (mode !== 'slide' || !ul) return;
    const items = [...ul.querySelectorAll<HTMLElement>(':scope > li')];
    for (const li of items) li.dataset.in = 'false';
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.in = 'true';
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    for (const li of items) io.observe(li);
    return () => {
      io.disconnect();
      for (const li of items) delete li.dataset.in;
    };
  }, [mode]);

  // scroll: a card reached with the keyboard is brought to the centre of the frame.
  const onFocus = (e: FocusEvent<HTMLUListElement>) => {
    const el = root.current;
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-stage-index]');
    if (mode !== 'scroll' || !el || !li) return;
    const { at } = stageCard(Number(li.dataset.stageIndex), cards.length);
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + at * (el.offsetHeight - window.innerHeight) });
  };

  const items = cards.map((c, i) => (
    <li
      key={c.id}
      data-home-game={c.id}
      data-soon={c.on ? undefined : 'true'}
      data-stage-index={i}
      className={
        mode === 'scroll'
          ? 'absolute left-1/2 top-1/2 flex w-[min(340px,30vw)] will-change-transform'
          : 'flex min-w-0 motion-safe:transition-[transform,opacity] motion-safe:duration-[420ms] data-[in=false]:translate-y-8 data-[in=false]:opacity-0'
      }
      style={mode === 'scroll' ? stageCardStyle(i, cards.length) : undefined}
    >
      {c.node}
    </li>
  ));

  return (
    <section
      ref={root}
      id={id}
      aria-labelledby={labelledBy}
      data-home-band="games"
      data-stage={mode}
      className={`scroll-mt-16 bg-tc-paper ${mode === 'scroll' ? 'relative' : 'py-16 sm:py-24'}`}
      style={mode === 'scroll' ? { height: STAGE_HEIGHT } : undefined}
    >
      {mode === 'scroll' ? (
        <div className="sticky top-0 flex h-[100svh] flex-col overflow-hidden pt-24">
          <div className="mx-auto w-full max-w-6xl px-6">{heading}</div>
          <div data-stage-frame className="relative flex-1" style={{ transform: 'scale(calc(1 - var(--p, 0) * 0.08))' }}>
            <ul ref={list} aria-label="Các trò chơi" className="absolute inset-0" style={{ '--sx': 'min(24vw, 320px)', '--sy': '15svh' } as CSSProperties} onFocus={onFocus}>
              {items}
            </ul>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          {heading}
          <ul ref={list} aria-label="Các trò chơi" className="mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {items}
          </ul>
        </div>
      )}
    </section>
  );
}
