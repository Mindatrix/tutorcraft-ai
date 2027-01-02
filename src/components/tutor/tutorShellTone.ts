// The frame of the tutor pages: every colour is a tc-* token, so the frame is light or dark with the
// theme switch. Hướng 1 (DESIGN.md, 22/12/2026): the tutor accent (teal) behind the current menu item,
// hairlines instead of boxes, a focus-blue keyboard ring. No drop shade, no colour fade, no thick side bar.

/** Kept for pages that still pass tone="light"; both values now draw the same themed frame. */
export type TutorShellTone = 'dark' | 'light';

export const SHELL = {
  // Hướng 1 (22/12/2026): the page itself carries no padding; the side bar (computer) or the bottom bar
  // (phone) and the content area bring their own. Room at the bottom for the phone bar and the safe area.
  page: 'relative isolate min-h-screen overflow-x-clip bg-tc-paper text-tc-ink font-sans pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0',
  /** The head of the content: no box (Hướng 1: no card in a card), a hairline under it. */
  header: 'flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-tc-line pb-4',
  kicker: 'text-tc-ash text-base font-semibold',
  title: 'text-2xl md:text-3xl font-bold text-tc-ink mt-1 break-words',
  account: 'text-base text-tc-ash mt-1 break-all',
  signOut:
    'inline-flex min-h-11 items-center text-base text-tc-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus',
  shield:
    'grid min-h-11 min-w-11 place-items-center rounded-tc-button border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-air focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus',
} as const;

/** @deprecated the old name; the frame now follows the theme. */
export const LIGHT_SHELL = SHELL;
