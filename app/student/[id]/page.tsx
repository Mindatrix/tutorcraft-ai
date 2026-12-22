import { Suspense } from 'react';
import BattleLoader from '../../../src/components/BattleLoader';

async function Battle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BattleLoader key={id} battleId={id} />;
}

export default function StudentBattlePage({ params }: PageProps<'/student/[id]'>) {
  return (
    <Suspense fallback={<div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy />}>
      <Battle params={params} />
    </Suspense>
  );
}
