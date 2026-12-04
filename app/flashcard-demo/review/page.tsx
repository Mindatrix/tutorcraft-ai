import { Suspense } from 'react';
import ReviewHubView, {
  type ReviewHubMode,
} from '@/src/components/flashcard/ReviewHubView';

async function ReviewContent({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const sp = await searchParams;
  const initialMode: ReviewHubMode =
    sp.mode === 'due' || sp.mode === 'mistakes' ? sp.mode : 'hub';
  return <ReviewHubView initialMode={initialMode} />;
}

export default function FlashcardReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6E6E73]">
          Đang tải dữ liệu ôn tập...
        </div>
      }
    >
      <ReviewContent searchParams={searchParams} />
    </Suspense>
  );
}
