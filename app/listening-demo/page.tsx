import type { Metadata } from 'next';
import TcSiteBar from '../../src/components/ui/TcSiteBar';
import ListeningDemoView from '../../src/components/listening/ListeningDemoView';

export const metadata: Metadata = {
  title: 'Luyện nghe Beginner – C2 | TutorCraft',
  description:
    'Luyện nghe tiếng Anh 7 cấp độ từ Beginner đến C2 với chế độ trắc nghiệm, nghe chép từng câu, 3 tốc độ đọc và tra nghĩa từ tĩnh.',
};

export default function ListeningDemoPage() {
  return (
    <div data-tc-page className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar />
      <ListeningDemoView />
    </div>
  );
}
