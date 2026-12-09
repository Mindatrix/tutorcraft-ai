import type { Metadata } from 'next';
import ListeningDemoView from '../../src/components/listening/ListeningDemoView';

export const metadata: Metadata = {
  title: 'Luyện nghe Beginner – B2 | TutorCraft',
  description:
    'Luyện nghe tiếng Anh 5 cấp độ từ Beginner đến B2 với chế độ trắc nghiệm, nghe chép từng câu, 3 tốc độ đọc và tra nghĩa từ tĩnh.',
};

export default function ListeningDemoPage() {
  return <ListeningDemoView />;
}
