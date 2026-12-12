'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { browserSupabase } from '../../client/supabaseBrowser';
import { PASSWORD_MIN, PASSWORD_RULES, passwordProblem, translatePasswordError } from '../../config/passwordPolicy';

// Tutor password reset (owner, 08/12/2026). Tutors sign in with email + password (Supabase Auth);
// "Quên mật khẩu?" sends a Supabase email whose link opens this page. The Supabase client reads the
// recovery link by itself (detectSessionInUrl), then the tutor picks a new password here.
// The page address must be in Supabase → Authentication → URL Configuration → Redirect URLs.

type State = 'checking' | 'ready' | 'invalid' | 'done';

export default function ResetPassword() {
  const [state, setState] = useState<State>('checking');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = browserSupabase();
    if (!sb) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to wait for without Supabase
      setState('invalid');
      return;
    }
    let off = false;
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      if (!off && (event === 'PASSWORD_RECOVERY' || session)) setState('ready');
    });
    void sb.auth.getSession().then(({ data: d }) => !off && setState((s) => (s === 'checking' ? (d.session ? 'ready' : 'invalid') : s)));
    return () => {
      off = true;
      data.subscription.unsubscribe();
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== again) return setError('Hai lần nhập mật khẩu chưa giống nhau.');
    const sb = browserSupabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    const { error: err } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(translatePasswordError(err.message) ?? 'Chưa đặt được mật khẩu. Liên kết có thể đã hết hạn: gửi lại thư nhé.');
      return;
    }
    setState('done');
  };

  const input = 'w-full rounded-xl bg-slate-950/80 border border-slate-700 px-4 py-3 focus:outline-none focus:border-amber-400';
  return (
    <main className="relative isolate overflow-hidden min-h-screen bg-slate-950 text-slate-100 grid place-items-center px-4 py-10">
      <div aria-hidden className="tc-aurora" />
      <div aria-hidden className="tc-grid" />
      <div className="tc-glass w-full max-w-md rounded-3xl p-7 space-y-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-indigo-200">TutorCraft AI · Gia sư</p>
          <h1 className="text-3xl font-extrabold mt-1">Đặt mật khẩu mới</h1>
        </div>
        {state === 'checking' && <p className="text-slate-300" aria-busy>Đang kiểm tra liên kết…</p>}
        {state === 'invalid' && (
          <div role="alert" className="space-y-3">
            <p className="text-rose-300">Liên kết đã hết hạn hoặc đã được dùng. Hãy gửi lại thư: ở trang đăng nhập gia sư, bấm “Quên mật khẩu?”.</p>
            <Link href="/tutor/classes" className="tc-sticker !py-2 !px-4 text-sm">Về trang đăng nhập</Link>
          </div>
        )}
        {state === 'ready' && (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <label className="block text-sm">Mật khẩu mới
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={PASSWORD_MIN} autoComplete="new-password" aria-describedby="pw-rules" className={`${input} mt-1`} />
            </label>
            <p id="pw-rules" className="text-sm text-slate-300">{PASSWORD_RULES}</p>
            <label className="block text-sm">Nhập lại mật khẩu mới
              <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={PASSWORD_MIN} autoComplete="new-password" className={`${input} mt-1`} />
            </label>
            {error && <p role="alert" className="text-rose-300">{error}</p>}
            <button disabled={busy} className="tc-btn w-full rounded-xl py-3.5 font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-fuchsia-600 disabled:opacity-60">
              {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
            </button>
          </form>
        )}
        {state === 'done' && (
          <div role="status" className="space-y-3">
            <p className="text-emerald-300">Đã đặt mật khẩu mới. Bạn đang đăng nhập.</p>
            <Link href="/tutor/classes" className="tc-sticker !py-2 !px-4 text-sm">Vào Lớp của tôi</Link>
          </div>
        )}
      </div>
    </main>
  );
}
