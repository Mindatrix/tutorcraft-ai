import { Suspense } from 'react';
import StudentLogin from '../../../src/components/student/StudentLogin';

type LoginParams = { code?: string | string[]; reason?: string | string[] };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

async function Login({ searchParams }: { searchParams: Promise<LoginParams> }) {
  const p = await searchParams;
  return <StudentLogin initialCode={one(p.code)} reason={one(p.reason)} />;
}

// Student sign-in: class code + nickname + PIN. ?code= fills in the class code; ?reason= says why
// the student was signed out (expired, removed, signed_out, archived, bye).
export default function StudentLoginPage({ searchParams }: { searchParams: Promise<LoginParams> }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b0b2e]" />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}
