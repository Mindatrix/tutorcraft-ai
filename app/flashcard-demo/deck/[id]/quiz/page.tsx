import type { Metadata } from 'next';
import TcSiteBar from '../../../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import QuizView from '../../../../../src/components/flashcard/QuizView';

export const metadata: Metadata = {
  title: 'Kiểm tra Flashcard | TutorCraft',
  description:
    'Bài kiểm tra từ vựng 4 dạng câu (Đúng/Sai, Trắc nghiệm, Nghe, Gõ từ), ẩn ảnh mặc định và xem đáp án cuối bài.',
};

async function QuizLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  const { id } = await params;
  const { assignmentId } = await searchParams;
  return <QuizView deckId={id} assignmentId={assignmentId ?? null} />;
}

export default function QuizPage({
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
        <div className="flex h-[100dvh] items-center justify-center bg-tc-paper px-4 text-sm text-tc-ash">
          Đang mở bài kiểm tra...
        </div>
      }
    >
      <QuizLoader params={params} searchParams={searchParams} />
    </Suspense>
    </div>
  );
}
