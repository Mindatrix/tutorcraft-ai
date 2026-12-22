import { Suspense } from 'react';
import StudentLogin from '../../../src/components/student/StudentLogin';

type LoginParams = { code?: string | string[]; reason?: string | string[]; next?: string | string[] };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

async function Login({ searchParams }: { searchParams: Promise<LoginParams> }) {
  const p = await searchParams;
  return <StudentLogin initialCode={one(p.code)} reason={one(p.reason)} next={one(p.next)} />;
}

// Student sign-in: class code + nickname + PIN. ?code= fills in the class code; ?reason= says why
// the student was signed out (expired, removed, signed_out, archived, bye); ?next= is the page to go
// back to afterwards (set by the sign-in gate, proxy.ts).
export default function StudentLoginPage({ searchParams }: { searchParams: Promise<LoginParams> }) {
  return (
    <Suspense fallback={<div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}
