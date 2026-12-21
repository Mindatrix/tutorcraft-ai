// Shared pieces of the design-token components (DESIGN.md, approved 21/12/2026).
// A plain join, not tailwind-merge: twMerge cannot tell that "text-tc-ink" is a colour and could
// drop "text-base" next to it.

export function tcJoin(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/** The keyboard focus ring, the same on every control. */
export const TC_FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
