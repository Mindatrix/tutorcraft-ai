import { Suspense } from 'react';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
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
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-tc-paper text-sm text-tc-ash">
          Đang tải dữ liệu ôn tập...
        </div>
      }
    >
      <ReviewContent searchParams={searchParams} />
    </Suspense>
    </div>
  );
}
