import type { Metadata } from 'next';
import IpaChartView from '../../src/components/ipa/IpaChartView';

export const metadata: Metadata = {
  title: 'Bảng 44 âm IPA | TutorCraft',
  description:
    'Bảng 44 âm IPA tiếng Anh với nguyên âm đơn, nguyên âm đôi, phụ âm, mẹo đặt miệng, 3 từ ví dụ giọng US/UK và tự ghi âm so sánh tại chỗ.',
};

export default function IpaDemoPage() {
  return <IpaChartView />;
}
