import type { Metadata } from 'next';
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
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở chế độ Luyện tập...
        </div>
      }
    >
      <PracticeLoader params={params} />
    </Suspense>
  );
}
