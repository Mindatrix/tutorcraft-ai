import { Bricolage_Grotesque } from 'next/font/google';

// The home page's titles only (trang bìa v2, 23/12/2026, Đạt's design): Bricolage Grotesque with the
// Vietnamese subset, served by Next from this site (no call to Google from the visitor's browser).
export const homeDisplay = Bricolage_Grotesque({
  subsets: ['latin', 'vietnamese'],
  weight: ['600', '700'],
  display: 'swap',
  variable: '--font-home-display',
});
// Only app/page.tsx imports this file (it puts the variable on the page); the blocks use
// HOME_DISPLAY_FONT from homeData.ts, which only names the variable.
