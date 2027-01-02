'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { HOME_HERO_VIDEO } from './homeData';

// The hero's living sea (trang bìa v2, 23/12/2026), as in Đạt's design (My Design,
// LivingCinemaHeroBackdrop): in both themes, on every screen. Two players take turns ("dual deck"):
// 1.2 s before one reaches its end the other starts from 0 and the two cross-fade (opacity only), so
// the loop never jumps. Playback rate 0.92. The poster under them shows at once and stays when the
// video cannot play (autoplay blocked, "reduce motion", data saver). Paused off screen and while the
// tab is hidden. No particles, glow or parallax.

export const HERO_PLAYBACK_RATE = 0.92;
export const HERO_CROSSFADE_SEC = 1.2;
/** The first frame fades in over the poster in about this long (seconds). */
export const HERO_REVEAL_SEC = 0.55;
export const HERO_REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

/** The video plays unless the visitor asked for less motion or for less data. */
export function heroVideoAllowed(reducedMotion: boolean, saveData: boolean): boolean {
  return !reducedMotion && !saveData;
}

/** How far the cross-fade is (0…1, smooth S-curve) with `remaining` seconds left in the current deck. */
export function heroCrossfade(remaining: number, crossfadeSec = HERO_CROSSFADE_SEC): number {
  const t = Math.min(1, Math.max(0, (crossfadeSec - remaining) / crossfadeSec));
  return t * t * (3 - 2 * t);
}

function saveData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(c?.saveData);
}

function allowedNow(): boolean {
  const reduced = window.matchMedia(HERO_REDUCED_QUERY).matches || document.documentElement.getAttribute('data-reduced-motion') === 'true';
  return heroVideoAllowed(reduced, saveData());
}

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(HERO_REDUCED_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export default function HomeHeroVideo() {
  const allowed = useSyncExternalStore(subscribe, allowedNow, () => false);
  const box = useRef<HTMLDivElement | null>(null);
  const deckA = useRef<HTMLVideoElement | null>(null);
  const deckB = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const root = box.current;
    const a = deckA.current;
    const b = deckB.current;
    if (!allowed || !root || !a || !b) return;

    let active = a;
    let other = b;
    let crossfading = false;
    let shown = false;
    let reveal = 0;
    let raf = 0;
    let onScreen = true;
    let disposed = false;
    for (const v of [a, b]) {
      v.playbackRate = HERO_PLAYBACK_RATE;
      v.style.opacity = '0';
    }

    const tick = () => {
      if (disposed) return;
      if (shown && reveal < 1 && !crossfading) {
        reveal = Math.min(1, reveal + 1 / (HERO_REVEAL_SEC * 60));
        active.style.opacity = (reveal * reveal * (3 - 2 * reveal)).toFixed(3);
      }
      const dur = active.duration;
      if (shown && Number.isFinite(dur) && dur > HERO_CROSSFADE_SEC + 1) {
        const remaining = dur - 0.08 - active.currentTime;
        if (remaining <= HERO_CROSSFADE_SEC && !crossfading) {
          crossfading = true;
          try {
            other.currentTime = 0;
          } catch {
            /* not seekable yet */
          }
          other.playbackRate = HERO_PLAYBACK_RATE;
          void other.play().catch(() => undefined);
        }
        if (crossfading) {
          const k = heroCrossfade(remaining);
          other.style.opacity = k.toFixed(3);
          active.style.opacity = (1 - k).toFixed(3);
          if (remaining <= 0.05 || k >= 0.99) {
            active.pause();
            try {
              active.currentTime = 0;
            } catch {
              /* ignore */
            }
            active.style.opacity = '0';
            other.style.opacity = '1';
            [active, other] = [other, active];
            crossfading = false;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (disposed || !onScreen || document.hidden) return;
      active.playbackRate = HERO_PLAYBACK_RATE;
      void active
        .play()
        .then(() => {
          shown = true;
        })
        .catch(() => undefined); // autoplay blocked: the poster stays
      if (crossfading) void other.play().catch(() => undefined);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      a.pause();
      b.pause();
    };

    const io = new IntersectionObserver(([e]) => {
      onScreen = Boolean(e?.isIntersecting);
      if (onScreen) start();
      else stop();
    });
    io.observe(root);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    if (a.readyState >= 2) start();
    else a.addEventListener('canplay', start, { once: true });

    return () => {
      disposed = true;
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      a.removeEventListener('canplay', start);
      stop();
    };
  }, [allowed]);

  if (!allowed) return null;
  return (
    <div ref={box} className="absolute inset-0" aria-hidden="true" data-home-hero-video>
      <video ref={deckA} src={HOME_HERO_VIDEO} muted playsInline autoPlay preload="auto" className="absolute inset-0 h-full w-full object-cover object-left opacity-0" />
      <video ref={deckB} src={HOME_HERO_VIDEO} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover object-left opacity-0" />
    </div>
  );
}
