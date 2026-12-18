import type { Metadata } from 'next';
import SoloPlayView from '../../../../../src/components/flashcard/home-practice/SoloPlayView';

// Chơi một mình từ Bài (PR S2): the page behind the "Chơi một mình" button on "Bài của tôi".
export const metadata: Metadata = { title: 'Chơi một mình | TutorCraft', robots: { index: false } };

export default async function SoloLessonPlayPage({ params }: PageProps<'/student/lessons/[lid]/play'>) {
  const { lid } = await params;
  return <SoloPlayView key={lid} lessonId={lid} />;
}
