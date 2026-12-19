import type { Metadata } from 'next';
import { Suspense } from 'react';
import SoloPlayView from '../../../../../src/components/flashcard/home-practice/SoloPlayView';

// Chơi một mình từ Bài (PR S2): the page behind the "Chơi một mình" button on "Bài của tôi".
// Cache Components: the path param is read inside <Suspense> (same pattern as app/student/[id]).
export const metadata: Metadata = { title: 'Chơi một mình | TutorCraft', robots: { index: false } };

async function SoloLesson({ params }: { params: Promise<{ lid: string }> }) {
  const { lid } = await params;
  return <SoloPlayView key={lid} lessonId={lid} />;
}

export default function SoloLessonPlayPage({ params }: PageProps<'/student/lessons/[lid]/play'>) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center bg-[#F5F5F7] px-4 text-base text-[#3A3A3C]" style={{ colorScheme: 'light' }}>
          Đang mở trận của bài…
        </main>
      }
    >
      <SoloLesson params={params} />
    </Suspense>
  );
}
