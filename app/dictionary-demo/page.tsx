import type { Metadata } from 'next';
import DictionaryView from '../../src/components/dictionary/DictionaryView';

export const metadata: Metadata = {
  title: 'Từ điển Anh – Việt | TutorCraft',
  description:
    'Tra từ điển Anh – Việt kèm phiên âm IPA, loại từ, ví dụ, nghe phát âm và lịch sử tra cứu.',
};

export default function DictionaryDemoPage() {
  return <DictionaryView />;
}
