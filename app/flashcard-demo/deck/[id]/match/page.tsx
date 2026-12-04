import type { Metadata } from 'next';
import { Suspense } from 'react';
import MatchGameView from '../../../../../src/components/flashcard/MatchGameView';

export const metadata: Metadata = {
  title: 'Ghép cặp Flashcard | TutorCraft',
  description:
    'Trò chơi ghép cặp thuật ngữ và nghĩa tiếng Việt, bấm giờ và lưu thành tích tốt nhất.',
};

async function MatchLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  const { id } = await params;
  const { assignmentId } = await searchParams;
  return <MatchGameView deckId={id} assignmentId={assignmentId ?? null} />;
}

export default function MatchGamePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white px-4 py-12 text-center text-sm text-[#6E6E73]">
          Đang mở bàn chơi ghép cặp...
        </div>
      }
    >
      <MatchLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
