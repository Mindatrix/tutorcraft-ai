import type { Metadata } from 'next';
import SiteFooter from '../src/components/site/SiteFooter';
import { HomeFaq, HomeGames, HomeHero, HomeStart, HomeSteps, HomeTools, HomeWave } from '../src/components/home/HomePage';
import HomeTopBar from '../src/components/home/HomeTopBar';
import { HOME_LEAD, HOME_TITLE } from '../src/components/home/homeData';

// Hướng 1 (22/12/2026, DESIGN.md): data-tc-h1 puts the page on Hướng 1's colours and fonts, and
// data-tc-zone="tutor" makes its main buttons the tutor green. Trang bìa v2 (23/12/2026): on the theme
// like the other shared pages (data-tc-page). Its own top bar
// (HomeTopBar: clear over the hero, frosted glass once scrolled), the full-screen hero, the bands,
// the site footer. The blocks are in src/components/home/.

export const metadata: Metadata = {
  title: `TutorCraft: ${HOME_TITLE}`,
  description: HOME_LEAD,
  openGraph: { title: `TutorCraft: ${HOME_TITLE}`, description: HOME_LEAD, locale: 'vi_VN', type: 'website', siteName: 'TutorCraft' },
};

export default function Home() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-screen overflow-x-clip bg-tc-paper text-tc-ink">
      <HomeTopBar />
      <main>
        <HomeHero />
        <HomeGames />
        <HomeWave from="paper" to="air" />
        <HomeSteps />
        <HomeWave from="air" to="paper" />
        <HomeTools />
        <HomeWave from="paper" to="air" />
        <HomeStart />
        <HomeWave from="air" to="paper" />
        <HomeFaq />
      </main>
      <div className="bg-tc-paper">
        <SiteFooter tone="light" />
        <p className="mx-auto w-full max-w-5xl px-4 pb-6 text-base text-tc-ash">Làm tại Việt Nam</p>
      </div>
    </div>
  );
}
