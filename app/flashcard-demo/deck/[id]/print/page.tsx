import type { Metadata } from 'next';
import { Suspense } from 'react';
import DeckPrintView from '../../../../../src/components/flashcard/DeckPrintView';

export const metadata: Metadata = {
  title: 'In bộ thẻ A4 | TutorCraft',
  description:
    'In bộ thẻ từ vựng khổ A4 (8 thẻ/trang, 2 cột x 4 hàng) hỗ trợ in hai mặt lật theo cạnh dài.',
};

async function PrintLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeckPrintView deckId={id} />;
}

export default function FlashcardDeckPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#515154]">
          Đang tải bản in bộ thẻ...
        </div>
      }
    >
      <PrintLoader params={params} />
    </Suspense>
  );
}
