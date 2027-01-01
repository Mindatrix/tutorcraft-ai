import type { Metadata } from 'next';
import TcSiteBar from '../../../../src/components/ui/TcSiteBar';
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
    <div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
    <Suspense
      fallback={
        <div className="min-h-screen bg-tc-paper px-4 py-12 text-center text-sm text-tc-ash">
          Đang tải bộ thẻ...
        </div>
      }
    >
      <DeckLoader params={params} />
    </Suspense>
    </div>
  );
}
