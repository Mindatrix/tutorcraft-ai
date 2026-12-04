import type { Metadata } from 'next';
import { Suspense } from 'react';
import LearnView from '../../../../../src/components/flashcard/LearnView';

export const metadata: Metadata = {
  title: 'Học khó dần | TutorCraft',
  description:
    'Học từ vựng theo 2 bậc (nhận diện → gõ từ), có chế độ không cần gõ chữ cho trẻ nhỏ.',
};

async function LearnLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  const { id } = await params;
  const { assignmentId } = await searchParams;
  return <LearnView deckId={id} assignmentId={assignmentId ?? null} />;
}

export default function LearnPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#6E6E73]">
          Đang mở chế độ Học khó dần...
        </div>
      }
    >
      <LearnLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
