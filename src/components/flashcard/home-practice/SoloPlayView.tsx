'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Gamepad2, LogIn, RotateCcw } from 'lucide-react';
import { demoCharacters } from '../../../engine';
import { load } from '../../../client/storage';
import { initAudio } from '../../../client/audio';
import { initSfx } from '../../../client/sfx';
import BattleLoader from '../../BattleLoader';
import {
  SOLO_BACK_HREF,
  SOLO_GAME_LABELS,
  SOLO_LOGIN_HREF,
  SOLO_NETWORK_ERROR,
  startSoloLesson,
  type SoloError,
  type SoloGameId,
} from './solo-types';

// Chơi một mình từ Bài, PR S2: the page behind the "Chơi một mình" button. It asks the server for
// the lesson's hidden battle (POST /api/student/lessons/[lid]/solo), then waits for one tap
// ("Vào trận": the browser lets sound start only from a tap) and plays it in BattleArena's own
// autostart mode, as a student of the lesson's class (the session route checks the cookie). The
// arena's leave button comes back to "Bài của tôi". BattleArena and BattleLoader are not changed.

type Load =
  | { state: 'loading' }
  | { state: 'error'; error: SoloError }
  | { state: 'ready'; battleId: string; game: SoloGameId | null; nickname: string }
  | { state: 'playing'; battleId: string; nickname: string };

const BTN =
  'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2';

async function myNickname(): Promise<string> {
  try {
    const res = await fetch('/api/student/me', { cache: 'no-store', credentials: 'same-origin' });
    const body = (await res.json().catch(() => null)) as { nickname?: unknown } | null;
    return res.ok && typeof body?.nickname === 'string' && body.nickname.trim() ? body.nickname.trim().slice(0, 24) : 'Em';
  } catch {
    return 'Em';
  }
}

export default function SoloPlayView({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const [load_, setLoad] = useState<Load>({ state: 'loading' });
  const [reloadTick, setReloadTick] = useState(0);
  const look = useMemo(() => {
    const all = demoCharacters();
    const saved = load<{ character?: string } | null>('tc:demo', null);
    return all.find((c) => c.id === saved?.character) ?? all[0];
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [res, nickname] = await Promise.all([startSoloLesson(lessonId).catch(() => null), myNickname()]);
      if (!live) return;
      if (!res) setLoad({ state: 'error', error: SOLO_NETWORK_ERROR });
      else if (!res.ok) setLoad({ state: 'error', error: res.error });
      else setLoad({ state: 'ready', battleId: res.battleId, game: res.game, nickname });
    })();
    return () => {
      live = false;
    };
  }, [lessonId, reloadTick]);

  const retryLoad = () => {
    setLoad({ state: 'loading' });
    setReloadTick((n) => n + 1);
  };

  if (load_.state === 'playing') {
    return (
      <BattleLoader
        battleId={load_.battleId}
        autostart={{ nickname: load_.nickname, avatar: look?.emoji ?? '🙂', thumb: look?.thumb, thumbBust: look?.bust, onLeave: () => router.push(SOLO_BACK_HREF) }}
      />
    );
  }

  const enter = () => {
    if (load_.state !== 'ready') return;
    initSfx(load<boolean>('tc:muted', false));
    initAudio();
    setLoad({ state: 'playing', battleId: load_.battleId, nickname: load_.nickname });
  };

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#F5F5F7] px-4 py-10 text-[#1D1D1F]" style={{ colorScheme: 'light' }}>
      <section aria-live="polite" className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[#004A94]">
          <Gamepad2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          Chơi một mình
        </p>

        {load_.state === 'loading' && (
          <p role="status" className="mt-3 text-base text-[#3A3A3C]">
            Đang mở trận của bài…
          </p>
        )}

        {load_.state === 'ready' && (
          <>
            <h1 className="mt-2 text-2xl font-extrabold leading-tight">{load_.game ? SOLO_GAME_LABELS[load_.game] : 'Trận của bài'}</h1>
            <p className="mt-2 text-base text-[#3A3A3C]">Câu hỏi lấy từ các từ trong bài. Kết quả được lưu vào tiến độ bài của em.</p>
            <button type="button" onClick={enter} className={`${BTN} mt-5 bg-[#005BB5] text-white hover:bg-[#004A94]`}>
              Vào trận
            </button>
          </>
        )}

        {load_.state === 'error' && (
          <>
            <p role="alert" className="mt-3 text-base font-semibold text-[#8A1C1C]">
              {load_.error.message}
            </p>
            {load_.error.signIn ? (
              <Link href={SOLO_LOGIN_HREF} className={`${BTN} mt-5 bg-[#005BB5] text-white hover:bg-[#004A94]`}>
                <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                Đăng nhập
              </Link>
            ) : (
              <button
                type="button"
                onClick={retryLoad}
                className={`${BTN} mt-5 bg-[#005BB5] text-white hover:bg-[#004A94]`}
              >
                <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
                Thử lại
              </button>
            )}
          </>
        )}

        <Link href={SOLO_BACK_HREF} className={`${BTN} mt-3 border border-[#1D1D1F] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]`}>
          <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
          Về Bài của tôi
        </Link>
      </section>
    </main>
  );
}
