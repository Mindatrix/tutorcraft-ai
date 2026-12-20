'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { askMe } from './loginFlow';

/** N4b: the student's assigned lessons (Anti 1's page, real data with the class sign-in). */
export const ASSIGNED_LESSONS_HREF = '/flashcard-demo/bai-cua-toi?source=api';

// "Của em" (step A 07/12, step B 08/12/2026): who is signed in and in which class, sign out, and a
// new PIN of their own. While the page is open it checks the session again (every minute and when the
// tab comes back): removed from the class, a new PIN, "sign out everywhere" or an archived class send
// the student back to the sign-in page with the reason. Word bank, flashcards and homework come later.

interface Me {
  nickname: string;
  className: string;
  classCode: string;
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ok'; me: Me };

// New PINs have 4 digits; the old PIN may still be a 6-digit one handed out before 16/12/2026.
const PIN_LEN = 4;
const LEGACY_PIN_LEN = 6;
const digits = (v: string) => v.replace(/\D/g, '').slice(0, LEGACY_PIN_LEN);

export default function StudentMe() {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [leaving, setLeaving] = useState(false);

  const out = useCallback((reason: string) => router.replace(`/student/login?reason=${encodeURIComponent(reason)}`), [router]);

  // PR N1: a server error, "too many" or no network is said here with "Thử lại", never a silent
  // return to the sign-in page (only a real sign-out goes back there, with its reason).
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let off = false;
    const check = () =>
      askMe().then((who) => {
        if (off) return;
        if (who.kind === 'in') setLoad({ state: 'ok', me: who.me as unknown as Me });
        else if (who.kind === 'out') out(who.reason);
        else if (who.kind === 'none') router.replace('/student/login');
        else setLoad((l) => (l.state === 'ok' ? l : { state: 'error', message: who.message }));
      });
    void check();
    const timer = window.setInterval(check, 60_000);
    const onShow = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      off = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [router, out, tries]);

  const signOut = async () => {
    setLeaving(true);
    await fetch('/api/student/logout', { method: 'POST' }).catch(() => {});
    out('bye');
  };

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#0b0b2e] px-4 py-8 text-white">
      <div aria-hidden className="tc-aurora" />
      <div aria-hidden className="tc-grid" />
      <div className="mx-auto w-full max-w-md space-y-5">
        {load.state === 'loading' && <p className="text-slate-400" aria-busy>Đang tải…</p>}
        {load.state === 'error' && (
          <div role="alert" className="space-y-3 border-l-4 border-rose-400 bg-rose-500/10 p-4 text-rose-200">
            <p>{load.message}</p>
            <button
              type="button"
              onClick={() => {
                setLoad({ state: 'loading' });
                setTries((n) => n + 1);
              }}
              className="min-h-11 rounded-lg border border-rose-300 px-4 text-base font-bold text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              data-me-retry
            >
              Thử lại
            </button>
          </div>
        )}
        {load.state === 'ok' && (
          <>
            <header className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Của em</p>
              <h1 className="font-display text-3xl font-extrabold break-words">Chào {load.me.nickname}!</h1>
              <p className="text-slate-300">
                Lớp <span className="font-bold text-white">{load.me.className}</span> · mã{' '}
                <span className="font-mono font-black tracking-[0.2em] text-amber-300">{load.me.classCode}</span>
              </p>
            </header>
            {/* N4b: the lessons the tutor gave this class (the page reads the class sign-in cookie with ?source=api). */}
            <section className="space-y-3 rounded-xl border border-slate-600 bg-white/[0.04] p-5 text-base text-slate-300" aria-labelledby="me-lessons">
              <h2 id="me-lessons" className="text-lg font-extrabold text-white">
                Bài được giao
              </h2>
              <p>Thầy cô giao bài cho lớp em. Bấm nút dưới đây để xem và luyện tiếp.</p>
              <Link href={ASSIGNED_LESSONS_HREF} className="tc-sticker inline-flex min-h-11 items-center text-base" data-me-lessons>
                Xem bài được giao
              </Link>
            </section>
            <div className="flex flex-wrap gap-3">
              <Link href="/student" className="tc-sticker">
                Vào trận bằng mã
              </Link>
              <button type="button" onClick={signOut} disabled={leaving} className="tc-sticker tc-sticker--ghost disabled:opacity-60">
                {leaving ? 'Đang thoát…' : 'Đăng xuất'}
              </button>
            </div>
            <ChangePin onSignedOut={out} />
          </>
        )}
      </div>
    </main>
  );
}

function ChangePin({ onSignedOut }: { onSignedOut: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [old, setOld] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((old.length !== PIN_LEN && old.length !== LEGACY_PIN_LEN) || pin.length !== PIN_LEN) return setError(`PIN mới gồm ${PIN_LEN} chữ số.`);
    if (pin !== again) return setError('Hai lần nhập PIN mới chưa giống nhau.');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/student/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ old, pin, again }) });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 && body.reason) return onSignedOut(body.reason);
      if (!res.ok) {
        setOld('');
        return setError(body.error ?? 'Chưa đổi được PIN, thử lại nhé.');
      }
      setDone(true);
      setOpen(false);
      setOld('');
      setPin('');
      setAgain('');
    } catch {
      setError('Mất kết nối. Kiểm tra mạng rồi thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full min-h-11 rounded-lg border border-slate-600 bg-slate-950 px-3 text-center font-mono text-lg tracking-[0.3em] text-white focus:border-amber-300 focus:outline-none';
  return (
    <section aria-labelledby="pin-title" className="space-y-3 border-t border-white/10 pt-5">
      <h2 id="pin-title" className="font-display text-xl font-extrabold">PIN của em</h2>
      {done && <p role="status" className="text-sm font-bold text-emerald-300">Đã đổi PIN. Các máy khác đã được đăng xuất.</p>}
      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setDone(false); }} className="min-h-11 rounded-lg border border-slate-500 px-4 text-sm font-bold text-slate-100 hover:border-amber-300">
          Đổi PIN
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-sm text-slate-400">Chọn {PIN_LEN} số dễ nhớ với em nhưng khó đoán (không dùng 1111, 1234…). Đổi xong, các máy khác sẽ bị đăng xuất.</p>
          {[
            { id: 'pin-old', label: 'PIN cũ', value: old, set: setOld },
            { id: 'pin-new', label: 'PIN mới', value: pin, set: setPin },
            { id: 'pin-again', label: 'Nhập lại PIN mới', value: again, set: setAgain },
          ].map((f) => (
            <div key={f.id} className="space-y-1">
              <label htmlFor={f.id} className="text-sm font-bold text-slate-200">{f.label}</label>
              <input
                id={f.id}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={f.value}
                onChange={(e) => {
                  f.set(digits(e.target.value));
                  setError(null);
                }}
                className={field}
              />
            </div>
          ))}
          {error && <p role="alert" className="border-l-4 border-rose-400 bg-rose-500/10 px-3 py-2 text-sm font-bold text-rose-200">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="tc-sticker !py-2 !px-5 text-sm disabled:opacity-60">{busy ? 'Đang đổi…' : 'Lưu PIN mới'}</button>
            <button type="button" onClick={() => { setOpen(false); setError(null); }} className="min-h-11 rounded-lg border border-slate-500 px-4 text-sm font-bold text-slate-100">Huỷ</button>
          </div>
        </form>
      )}
    </section>
  );
}
