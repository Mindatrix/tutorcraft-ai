import type { Metadata } from 'next';
import TcSiteBar from '../../../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import FlipStudyView from '../../../../../src/components/flashcard/FlipStudyView';

export const metadata: Metadata = {
  title: 'Lật thẻ Flashcard | TutorCraft',
  description:
    'Học lật thẻ hai mặt theo thang lặp lại 1-3-7-14 ngày với 4 mức tự chấm.',
};

async function FlipLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  const { id } = await params;
  const { assignmentId } = await searchParams;
  return <FlipStudyView deckId={id} assignmentId={assignmentId ?? null} />;
}

export default function FlipStudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
    <Suspense
      fallback={
        <div className="min-h-screen bg-tc-paper px-4 py-12 text-center text-sm text-tc-ash">
          Đang mở lượt lật thẻ...
        </div>
      }
    >
      <FlipLoader params={params} searchParams={searchParams} />
    </Suspense>
    </div>
  );
}
