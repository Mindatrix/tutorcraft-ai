'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

// The hero's buttons move a little toward the pointer (Đạt's design, My Design MagneticFramelessCta):
// at most 8 px across and 6 px up or down, back in 420 ms when the pointer leaves. A mouse only:
// never on touch, never with "reduce motion". Transform only.

export const MAGNET_MAX = { x: 8, y: 6 } as const;

/** The pull for a pointer at (dx, dy) from the centre, each in -1…1 of the half size. */
export function magnetPull(dx: number, dy: number): { x: number; y: number } {
  const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v * m));
  return { x: clamp(dx, MAGNET_MAX.x), y: clamp(dy, MAGNET_MAX.y) };
}

export default function HomeMagneticLink({ href, className, children, ...data }: { href: string; className: string; children: ReactNode } & Record<`data-${string}`, string>) {
  const [pull, setPull] = useState({ x: 0, y: 0, on: false });

  return (
    <Link
      href={href}
      {...data}
      className={`group ${className}`}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = e.currentTarget.getBoundingClientRect();
        const p = magnetPull((e.clientX - (r.left + r.width / 2)) / (r.width / 2), (e.clientY - (r.top + r.height / 2)) / (r.height / 2));
        setPull({ ...p, on: true });
      }}
      onPointerLeave={() => setPull({ x: 0, y: 0, on: false })}
      style={{
        transform: `translate3d(${pull.x.toFixed(1)}px, ${pull.y.toFixed(1)}px, 0)`,
        // translate: the 2px press of the main button (TcButton, Hướng 1), kept at its 120ms.
        transition: `transform ${pull.on ? 160 : 420}ms cubic-bezier(0.22, 1, 0.36, 1), translate 120ms ease-out`,
      }}
    >
      {children}
      <ArrowRight className="h-5 w-5 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:translate-x-1.5" aria-hidden="true" />
    </Link>
  );
}
