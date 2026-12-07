import type { Metadata } from 'next';
import ListeningView from '../../../src/components/ipa/ListeningView';

export const metadata: Metadata = {
  title: 'Luyện nghe IPA | TutorCraft',
  description:
    'Luyện nghe phân biệt cặp âm tối thiểu và nghe chọn từ kết nối trực tiếp với bảng 44 âm IPA.',
};

export default function IpaListeningPage() {
  return <ListeningView />;
}
