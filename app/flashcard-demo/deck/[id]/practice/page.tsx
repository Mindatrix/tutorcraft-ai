import type { Metadata } from 'next';
import TcSiteBar from '../../../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import PracticeView from '../../../../../src/components/flashcard/PracticeView';

export const metadata: Metadata = {
  title: 'Luyện tập | TutorCraft',
  description:
    'Luyện tập từ vựng theo vòng ngắn với 5 mức thuộc, lặp lại thông minh và tổng kết cuối vòng.',
};

async function PracticeLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PracticeView deckId={id} />;
}

export default function PracticePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở chế độ Luyện tập...
        </div>
      }
    >
      <PracticeLoader params={params} />
    </Suspense>
    </div>
  );
}
