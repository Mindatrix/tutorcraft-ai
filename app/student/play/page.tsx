import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { normalizeBattleCode } from '../../../src/engine/code';
import BattleLoader from '../../../src/components/BattleLoader';
import JoinForm from '../../../src/components/JoinForm';
import Scenery from '../../../src/components/scenery/Scenery';
import { KICKED_MESSAGE } from '../../../src/engine/match';
import { TcSiteBar } from '../../../src/components/ui/TcSiteBar';
import { tcCardClasses } from '../../../src/components/ui/TcCard';

type PlayParams = { code?: string | string[]; out?: string | string[] };

async function Play({ searchParams }: { searchParams: Promise<PlayParams> }) {
  const params = await searchParams;
  const raw = params.code;
  // The tutor asked this student to leave a class match (owner, 06/12/2026): say so here too.
  const out = params.out === '1';
  const code = normalizeBattleCode(Array.isArray(raw) ? raw[0] : raw);
  if (!code) {
    // On the theme like Góc học sinh (Đạt, 23/12/2026): the site bar, one card, the code box.
    return (
      <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen overflow-x-clip bg-tc-paper text-tc-ink">
        <TcSiteBar current="student" />
        <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
          <Link href="/student" className="inline-flex min-h-12 items-center gap-1 self-start rounded-tc-button text-base font-semibold text-tc-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
            <ArrowLeft size={18} aria-hidden /> Góc học sinh
          </Link>
          <div data-game-scene aria-hidden className="h-28 overflow-hidden rounded-tc-card border border-tc-line">
            <Scenery id="boat_race" className="h-full w-full" />
          </div>
          <section aria-labelledby="play-join-title" className={tcCardClasses('default', 'space-y-3')}>
            <h1 id="play-join-title" className="font-display text-2xl font-extrabold leading-tight text-tc-ink">
              Nhập mã trận
            </h1>
            {out && (
              <p role="status" className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 text-base font-semibold text-tc-danger">
                {KICKED_MESSAGE}
              </p>
            )}
            {raw && (
              <p role="alert" className="text-base font-semibold text-tc-danger">
                Mã “{String(raw).slice(0, 12)}” chưa đúng. Mã có 6 chữ và số.
              </p>
            )}
            <p className="text-base text-tc-ash">Mã gồm 6 ký tự, gia sư gửi cho em.</p>
            <JoinForm themed />
          </section>
        </main>
      </div>
    );
  }
  return <BattleLoader key={code} code={code} />;
}

export default function PlayPage({ searchParams }: { searchParams: Promise<PlayParams> }) {
  return (
    <Suspense fallback={<div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy />}>
      <Play searchParams={searchParams} />
    </Suspense>
  );
}
