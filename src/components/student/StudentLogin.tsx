'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { load, save } from '../../client/storage';

// Student sign-in (step A 07/12, step B 08/12/2026): class code + nickname + PIN, all given by the
// tutor. The server answers one message for a wrong code, name or PIN, so this page never says which
// part was wrong. Only the class code is remembered on this device (never the name or the PIN).
// Playing by battle code (/student) needs no account and is unchanged.

const CODE_LEN = 6;
// New PINs have 4 digits; a 6-digit PIN handed out before 16/12/2026 still signs in.
const PIN_LEN = 4;
const LEGACY_PIN_LEN = 6;
export const CLASS_CODE_KEY = 'tc:class-code';

/** Why the student was sent back here (set by the "của em" page). */
const REASONS: Record<string, string> = {
  expired: 'Phiên đăng nhập đã hết hạn. Em đăng nhập lại nhé!',
  removed: 'Tài khoản của em không còn trong lớp. Em hỏi thầy/cô nhé!',
  signed_out: 'Em đã được đăng xuất (PIN mới hoặc thầy/cô đăng xuất mọi máy). Em đăng nhập lại nhé!',
  archived: 'Lớp này đã được thầy/cô lưu trữ nên chưa vào được. Em hỏi thầy/cô nhé!',
  bye: 'Em đã đăng xuất. Hẹn gặp lại!',
};

const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);

const noop = () => () => {};

export default function StudentLogin(props: { initialCode?: string; reason?: string }) {
  // The remembered class code lives in this browser only: render after hydration.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <main className="min-h-screen bg-[#0b0b2e]" aria-busy />;
  return <LoginForm {...props} />;
}

function LoginForm({ initialCode = '', reason = '' }: { initialCode?: string; reason?: string }) {
  const router = useRouter();
  // The link's ?code= wins; else the class code this device used last time.
  const [code, setCode] = useState(() => cleanCode(initialCode || String(load<unknown>(CLASS_CODE_KEY, '') ?? '')));
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = REASONS[reason] ?? null;

  // Already signed in on this device: straight to "của em".
  useEffect(() => {
    let off = false;
    fetch('/api/student/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((b) => !off && b?.me && router.replace('/student/me'))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== CODE_LEN) return setError(`Mã lớp gồm ${CODE_LEN} ký tự.`);
    if (!name.trim()) return setError('Nhập tên gọi thầy/cô đặt cho em.');
    if (!new RegExp(`^(\\d{${PIN_LEN}}|\\d{${LEGACY_PIN_LEN}})$`).test(pin)) return setError(`PIN gồm ${PIN_LEN} chữ số.`);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/student/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: name.trim(), pin }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPin('');
        setError(body.error ?? 'Chưa đăng nhập được, thử lại nhé.');
        return;
      }
      save(CLASS_CODE_KEY, code);
      router.replace('/student/me');
    } catch {
      setError('Mất kết nối. Kiểm tra mạng rồi thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full min-h-12 border-2 border-[#1b1448] bg-white px-3 text-lg text-[#1b1448] placeholder:text-slate-400 focus:bg-amber-50 focus:outline-none';

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#0b0b2e] px-4 py-8 text-white">
      <div aria-hidden className="tc-aurora" />
      <div aria-hidden className="tc-grid" />
      <div className="mx-auto w-full max-w-sm space-y-5">
        <Link href="/student" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-amber-200 hover:text-amber-100">
          <ArrowLeft size={16} aria-hidden /> Góc học sinh
        </Link>
        <section aria-labelledby="login-title" className="tc-ticket px-6 py-6 text-left shadow-[6px_6px_0_rgb(0_0_0/.35)]">
          <p className="text-sm font-extrabold tracking-[0.2em] text-rose-500">🎒 LỚP CỦA EM</p>
          <h1 id="login-title" className="font-display text-2xl font-extrabold leading-tight">Đăng nhập lớp</h1>
          <p className="mt-1 text-sm text-slate-600">Mã lớp, tên gọi và PIN do thầy/cô đưa cho em.</p>
          {info && <p role="status" className="mt-3 border-l-4 border-sky-500 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-800">{info}</p>}
          <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
            <div className="space-y-1">
              <label htmlFor="st-code" className="text-sm font-bold">Mã lớp</label>
              <input
                id="st-code"
                value={code}
                onChange={(e) => {
                  setCode(cleanCode(e.target.value));
                  setError(null);
                }}
                placeholder="VD: K7Q2XM"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={`${field} text-center font-mono font-black tracking-[0.3em] placeholder:font-sans placeholder:tracking-normal placeholder:text-base`}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="st-name" className="text-sm font-bold">Tên gọi</label>
              <input
                id="st-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value.slice(0, 30));
                  setError(null);
                }}
                placeholder="VD: Minh Anh"
                autoComplete="off"
                spellCheck={false}
                className={field}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="st-pin" className="text-sm font-bold">PIN</label>
              <input
                id="st-pin"
                type="password"
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, '').slice(0, LEGACY_PIN_LEN));
                  setError(null);
                }}
                placeholder={`${PIN_LEN} chữ số`}
                inputMode="numeric"
                autoComplete="off"
                className={`${field} text-center font-mono tracking-[0.4em] placeholder:font-sans placeholder:tracking-normal placeholder:text-base`}
              />
            </div>
            {error && (
              <p role="alert" className="border-l-4 border-rose-500 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="tc-sticker w-full disabled:opacity-60">
              {busy ? 'Đang vào…' : 'Vào lớp'}
            </button>
            <p className="text-center text-sm text-slate-600">Quên PIN? Nhờ thầy/cô cấp lại.</p>
          </form>
        </section>
        <p className="text-center text-sm text-slate-300">
          Chỉ có mã trận?{' '}
          <Link href="/student" className="font-bold text-amber-200 underline hover:text-amber-100">
            Vào trận không cần đăng nhập
          </Link>
        </p>
      </div>
    </main>
  );
}
