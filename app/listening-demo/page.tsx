import type { Metadata } from 'next';
import ListeningDemoView from '../../src/components/listening/ListeningDemoView';

export const metadata: Metadata = {
  title: 'Luyện nghe A1–A2 | TutorCraft',
  description:
    'Luyện nghe tiếng Anh cấp độ A1 và A2 với lời thoại ngắn đời thường, 3 tốc độ đọc và câu hỏi trắc nghiệm.',
};

export default function ListeningDemoPage() {
  return <ListeningDemoView />;
}
