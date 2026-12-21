// The frame of the tutor pages (DESIGN bản 2, 22/12/2026): every colour is a tc-* token, so the
// frame is light or dark with the theme switch (no fixed dark any more). Paper page, card header
// with a 1px line, ink text, the current menu item straw behind on-straw ink (straw is never a
// text colour), a focus-blue keyboard ring. No drop shade, no colour fade, no thick side bar.

/** Kept for pages that still pass tone="light"; both values now draw the same themed frame. */
export type TutorShellTone = 'dark' | 'light';

export const SHELL = {
  page: 'relative isolate min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink px-4 py-5 md:p-8 font-sans',
  header: 'relative rounded-tc-card border border-tc-line bg-tc-card p-5 space-y-3',
  kicker: 'text-tc-ash text-sm font-semibold',
  title: 'text-2xl md:text-3xl font-bold text-tc-ink mt-1 break-words',
  account: 'text-base text-tc-ash mt-1 break-all',
  signOut:
    'inline-flex min-h-11 items-center text-base text-tc-focus underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus',
  shield:
    'grid min-h-11 min-w-11 place-items-center rounded-tc-button border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus',
} as const;

/** @deprecated the old name; the frame now follows the theme. */
export const LIGHT_SHELL = SHELL;
