import type { Metadata } from 'next';
import SiteFooter from '../src/components/site/SiteFooter';
import { HomeFaq, HomeGames, HomeHero, HomeStart, HomeSteps, HomeTools } from '../src/components/home/HomePage';
import HomeTopBar from '../src/components/home/HomeTopBar';
import { HOME_LEAD, HOME_TITLE } from '../src/components/home/homeData';
import { homeDisplay } from '../src/components/home/homeFont';

// Trang bìa v2 (23/12/2026): on the theme like the other shared pages (data-tc-page). Its own top bar
// (HomeTopBar: clear over the hero, frosted glass once scrolled), the full-screen hero, the bands,
// the site footer. The blocks are in src/components/home/.

export const metadata: Metadata = {
  title: `TutorCraft: ${HOME_TITLE}`,
  description: HOME_LEAD,
  openGraph: { title: `TutorCraft: ${HOME_TITLE}`, description: HOME_LEAD, locale: 'vi_VN', type: 'website', siteName: 'TutorCraft' },
};

export default function Home() {
  return (
    <div data-tc-page className={`${homeDisplay.variable} min-h-screen overflow-x-clip bg-tc-paper text-tc-ink`}>
      <HomeTopBar />
      <main>
        <HomeHero />
        <HomeGames />
        <HomeSteps />
        <HomeTools />
        <HomeStart />
        <HomeFaq />
      </main>
      <div className="bg-tc-paper">
        <SiteFooter tone="light" />
        <p className="mx-auto w-full max-w-5xl px-4 pb-6 text-base text-tc-ash">Làm tại Việt Nam</p>
      </div>
    </div>
  );
}
