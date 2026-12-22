// Shared pieces of the design-token components (DESIGN.md, approved 21/12/2026).
// A plain join, not tailwind-merge: twMerge cannot tell that "text-tc-ink" is a colour and could
// drop "text-base" next to it.

export function tcJoin(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * Hướng 1 (DESIGN.md, 22/12/2026): what the shared controls add on a page with data-tc-h1 (the tc-h1:
 * variant, app/globals.css). Written out in full so Tailwind finds every class.
 */
/** Softer corners on buttons, icon buttons and inputs. */
export const TC_H1_RADIUS = 'tc-h1:rounded-[12px]';
/** Pressing sinks the control 2px in 120ms; transform only; nothing moves with "reduce motion". */
export const TC_H1_PRESS =
  'tc-h1:motion-safe:transition-transform tc-h1:motion-safe:duration-[120ms] tc-h1:motion-safe:active:translate-y-[2px] tc-h1:motion-reduce:transition-none';

/** The keyboard focus ring, the same on every control. */
export const TC_FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
