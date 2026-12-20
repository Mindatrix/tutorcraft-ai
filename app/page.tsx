import { Footer, Formats, Games, Hero, How, Numbers, Worlds } from '../src/components/landing/Landing';
import SiteFooter from '../src/components/site/SiteFooter';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <Hero />
      <Formats />
      <Games />
      <Worlds />
      <How />
      <Numbers />
      <Footer />
      <SiteFooter />
    </main>
  );
}
