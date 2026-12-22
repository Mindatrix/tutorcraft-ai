import type { Metadata } from 'next';
import SiteFooter from '../src/components/site/SiteFooter';
import { TcSiteBar } from '../src/components/ui/TcSiteBar';
import { HomeClosing, HomeGames, HomeHero, HomeSteps, HomeTools } from '../src/components/home/HomePage';
import { HOME_LEAD, HOME_TITLE } from '../src/components/home/homeData';

// Trang bìa (23/12/2026): on the theme like the other shared pages (data-tc-page), the site bar on top,
// the site footer at the end. The blocks are in src/components/home/.

export const metadata: Metadata = {
  title: `TutorCraft: ${HOME_TITLE}`,
  description: HOME_LEAD,
  openGraph: { title: `TutorCraft: ${HOME_TITLE}`, description: HOME_LEAD, locale: 'vi_VN', type: 'website', siteName: 'TutorCraft' },
};

export default function Home() {
  return (
    <div data-tc-page className="min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink">
      <TcSiteBar />
      <main>
        <HomeHero />
        <HomeGames />
        <HomeSteps />
        <HomeTools />
        <HomeClosing />
      </main>
      <div className="bg-tc-paper">
        <SiteFooter tone="light" />
        <p className="mx-auto w-full max-w-5xl px-4 pb-6 text-base text-tc-ash">Làm tại Việt Nam</p>
      </div>
    </div>
  );
}
