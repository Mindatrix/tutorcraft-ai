import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { kitDemoEnabled } from '../../src/engine/gameKit';
import KitDemo from '../../src/components/games/kit/fight/KitDemo';

// Internal test page of the game kit (10/12/2026): not linked, not indexed, and open only when running
// locally (next dev) or with TC_GAME_KIT_DEMO=1 (a production build tested on this machine).

export const metadata: Metadata = {
  title: 'Thử bộ khung game | TutorCraft',
  robots: { index: false, follow: false },
};

async function Gate() {
  await connection();
  if (!kitDemoEnabled(process.env)) {
    return <main className="mx-auto max-w-md bg-white p-6 text-sm text-slate-800">Trang thử nội bộ, chỉ mở khi chạy trên máy (next dev hoặc TC_GAME_KIT_DEMO=1).</main>;
  }
  return <KitDemo />;
}

export default function GameKitDemoPage() {
  return (
    <Suspense fallback={null}>
      <Gate />
    </Suspense>
  );
}
