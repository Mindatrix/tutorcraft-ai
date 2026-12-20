import type { Metadata } from 'next';
import ToolsHub from '../../src/components/tools/ToolsHub';

export const metadata: Metadata = {
  title: 'Công cụ | TutorCraft',
  description: 'Luyện nghe, luyện viết, từ điển, IPA và bài của học sinh ở một chỗ.',
};

// N4 (21/12/2026): open without signing in.
export default function ToolsPage() {
  return <ToolsHub />;
}
