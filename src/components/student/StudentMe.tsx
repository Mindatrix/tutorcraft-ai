'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TcSiteBar } from '../ui/TcSiteBar';
import { tcButtonClasses } from '../ui/TcButton';
import { TcListState } from '../ui/TcListState';
import { useRouter } from 'next/navigation';
import { askMe } from './loginFlow';
import { keepGoVisible } from './keepGoVisible';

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
  /** The PIN form is open: its "Lưu PIN mới" is then the one main button of the screen. */
  const [pinOpen, setPinOpen] = useState(false);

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
    // Hướng 1 (bước 5): student zone, a 960px frame, 60/40 on a computer (lessons left, account right),
    // loading and error with TcListState, one yellow button on the screen.
    <main data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen overflow-x-clip bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
      <div className="mx-auto w-full max-w-[960px] space-y-6 px-4 py-8">
        {load.state === 'loading' && <TcListState kind="loading" message="Đang mở trang của em…" />}
        {load.state === 'error' && (
          <div role="alert" data-me-error>
            <TcListState
              kind="error"
              title="Chưa mở được trang của em"
              message={load.message}
              onRetry={() => {
                setLoad({ state: 'loading' });
                setTries((n) => n + 1);
              }}
            />
          </div>
        )}
        {load.state === 'ok' && (
          <>
            <header className="space-y-1">
              <p className="text-base font-semibold text-tc-ash">Của em</p>
              <h1 className="font-display text-3xl font-extrabold break-words md:text-4xl">Chào {load.me.nickname}!</h1>
              <p className="text-tc-ash">
                Lớp <span className="font-bold text-tc-ink">{load.me.className}</span> · mã{' '}
                <span className="font-mono font-black tracking-[0.2em] text-tc-ink">{load.me.classCode}</span>
              </p>
            </header>
            <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" data-me-columns>
              {/* N4b: the lessons the tutor gave this class (the page reads the class sign-in cookie with ?source=api). */}
              <section className="min-w-0 space-y-3 border-t border-tc-line pt-5 text-base text-tc-ash" aria-labelledby="me-lessons">
                <h2 id="me-lessons" className="font-display text-2xl font-extrabold text-tc-ink">
                  Bài được giao
                </h2>
                <p>Thầy cô giao bài cho lớp em. Bấm nút dưới đây để xem và luyện tiếp.</p>
                <Link href={ASSIGNED_LESSONS_HREF} className={tcButtonClasses({ size: 'student', variant: pinOpen ? 'secondary' : 'primary' })} data-me-lessons>
                  Xem bài được giao
                </Link>
              </section>
              <div className="min-w-0 space-y-6">
                <div className="flex flex-wrap gap-3 border-t border-tc-line pt-5">
                  <Link href="/student" className={tcButtonClasses({ variant: 'secondary', size: 'student' })}>
                    Vào trận bằng mã
                  </Link>
                  <button type="button" onClick={signOut} disabled={leaving} className={tcButtonClasses({ variant: 'secondary', size: 'student', disabled: leaving })}>
                    {leaving ? 'Đang thoát…' : 'Đăng xuất'}
                  </button>
                </div>
                <ChangePin onSignedOut={out} open={pinOpen} setOpen={setPinOpen} />
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function ChangePin({ onSignedOut, open, setOpen }: { onSignedOut: (reason: string) => void; open: boolean; setOpen: (open: boolean) => void }) {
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

  const field = 'w-full min-h-12 scroll-mb-24 rounded-tc-input border border-tc-line-strong bg-tc-card px-3 text-center font-mono text-lg tracking-[0.3em] text-tc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
  return (
    <section aria-labelledby="pin-title" className="space-y-3 border-t border-tc-line pt-5">
      <h2 id="pin-title" className="font-display text-xl font-extrabold">PIN của em</h2>
      {done && <p role="status" className="rounded-tc-card border border-tc-success bg-tc-success-surface px-3 py-2 text-base font-semibold text-tc-success">Đã đổi PIN. Các máy khác đã được đăng xuất.</p>}
      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setDone(false); }} className={tcButtonClasses({ variant: 'secondary', size: 'student' })}>
          Đổi PIN
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-base text-tc-ash">Chọn {PIN_LEN} số dễ nhớ với em nhưng khó đoán (không dùng 1111, 1234…). Đổi xong, các máy khác sẽ bị đăng xuất.</p>
          {[
            { id: 'pin-old', label: 'PIN cũ', value: old, set: setOld },
            { id: 'pin-new', label: 'PIN mới', value: pin, set: setPin },
            { id: 'pin-again', label: 'Nhập lại PIN mới', value: again, set: setAgain },
          ].map((f) => (
            <div key={f.id} className="space-y-1">
              <label htmlFor={f.id} className="text-base font-semibold text-tc-ink">{f.label}</label>
              <input
                id={f.id}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                onFocus={keepGoVisible}
                value={f.value}
                onChange={(e) => {
                  f.set(digits(e.target.value));
                  setError(null);
                }}
                className={field}
              />
            </div>
          ))}
          {error && <p role="alert" className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 text-base font-semibold text-tc-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={tcButtonClasses({ size: 'student', disabled: busy })} data-st-go>{busy ? 'Đang đổi…' : 'Lưu PIN mới'}</button>
            <button type="button" onClick={() => { setOpen(false); setError(null); }} className={tcButtonClasses({ variant: 'secondary', size: 'student' })}>Huỷ</button>
          </div>
        </form>
      )}
    </section>
  );
}
