import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import TutorMatchPage from '../../../src/components/tutor/TutorMatch';

// The tutor's class match screen for one battle: /tutor/match?battle=<battle id>.
async function Match({ searchParams }: { searchParams: Promise<{ battle?: string | string[] }> }) {
  const raw = (await searchParams).battle;
  const battleId = (Array.isArray(raw) ? raw[0] : raw) ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(battleId)) redirect('/tutor/battles');
  return <TutorMatchPage key={battleId} battleId={battleId} />;
}

export default function TutorMatchRoute({ searchParams }: { searchParams: Promise<{ battle?: string | string[] }> }) {
  return (
    <Suspense fallback={<div data-tutor-shell data-tc-h1 data-tc-zone="tutor" className="min-h-screen bg-tc-paper" />}>
      <Match searchParams={searchParams} />
    </Suspense>
  );
}
