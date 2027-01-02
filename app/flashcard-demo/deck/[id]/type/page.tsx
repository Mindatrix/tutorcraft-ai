import type { Metadata } from 'next';
import TcSiteBar from '../../../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import TypingPracticeView from '../../../../../src/components/flashcard/TypingPracticeView';

export const metadata: Metadata = {
  title: 'Gõ từ | TutorCraft',
  description:
    'Luyện gõ từ tiếng Anh từ nghĩa tiếng Việt, đánh dấu chỗ khác và cập nhật lịch ôn 1/3/7/14 ngày.',
};

async function TypingLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TypingPracticeView deckId={id} />;
}

export default function FlashcardTypingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper text-sm text-tc-ash">
          Đang tải chế độ Gõ từ...
        </div>
      }
    >
      <TypingLoader params={params} />
    </Suspense>
    </div>
  );
}
