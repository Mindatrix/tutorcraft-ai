import type { Metadata } from 'next';
import { Suspense } from 'react';
import DeckDetailView from '../../../../src/components/flashcard/DeckDetailView';

export const metadata: Metadata = {
  title: 'Chi tiết bộ thẻ Flashcard | TutorCraft',
  description:
    'Xem thử thẻ hai mặt, nghe phát âm, gắn sao, trộn thẻ, ẩn nghĩa và bắt đầu học.',
};

async function DeckLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DeckDetailView deckId={id} />;
}

export default function DeckDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white px-4 py-12 text-center text-sm text-[#6E6E73]">
          Đang tải bộ thẻ...
        </div>
      }
    >
      <DeckLoader params={params} />
    </Suspense>
  );
}
