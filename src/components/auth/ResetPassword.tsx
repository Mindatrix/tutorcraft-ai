'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteFooter from '../site/SiteFooter';
import { TcSiteBar } from '../ui/TcSiteBar';
import { tcButtonClasses } from '../ui/TcButton';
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

  const input = 'w-full min-h-12 rounded-tc-input border border-tc-line-strong bg-tc-card px-4 py-3 text-base text-tc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
  return (
    <main data-tc-page className="min-h-screen bg-tc-paper text-tc-ink">
      <TcSiteBar current="tutor" />
      <div className="grid place-items-center px-4 py-10">
      <div className="w-full max-w-md rounded-tc-card border border-tc-line bg-tc-card p-7 space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-tc-ash">TutorCraft AI · Gia sư</p>
          <h1 className="text-3xl font-extrabold mt-1">Đặt mật khẩu mới</h1>
        </div>
        {state === 'checking' && <p className="text-tc-ash" aria-busy>Đang kiểm tra liên kết…</p>}
        {state === 'invalid' && (
          <div role="alert" className="space-y-3">
            <p className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 font-semibold text-tc-danger">Liên kết đã hết hạn hoặc đã được dùng. Hãy gửi lại thư: ở trang đăng nhập gia sư, bấm “Quên mật khẩu?”.</p>
            <Link href="/tutor/classes" className={tcButtonClasses({ variant: 'secondary' })}>Về trang đăng nhập</Link>
          </div>
        )}
        {state === 'ready' && (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <label className="block text-base font-semibold text-tc-ink">Mật khẩu mới
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={PASSWORD_MIN} autoComplete="new-password" aria-describedby="pw-rules" className={`${input} mt-1`} />
            </label>
            <p id="pw-rules" className="text-base text-tc-ash">{PASSWORD_RULES}</p>
            <label className="block text-base font-semibold text-tc-ink">Nhập lại mật khẩu mới
              <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={PASSWORD_MIN} autoComplete="new-password" className={`${input} mt-1`} />
            </label>
            {error && <p role="alert" className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 font-semibold text-tc-danger">{error}</p>}
            <button disabled={busy} className={tcButtonClasses({ disabled: busy, className: 'w-full' })}>
              {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
            </button>
          </form>
        )}
        {state === 'done' && (
          <div role="status" className="space-y-3">
            <p className="rounded-tc-card border border-tc-success bg-tc-success-surface px-3 py-2 font-semibold text-tc-success">Đã đặt mật khẩu mới. Bạn đang đăng nhập.</p>
            <Link href="/tutor/classes" className={tcButtonClasses()}>Vào Lớp của tôi</Link>
          </div>
        )}
      </div>
      </div>
      <SiteFooter tone="light" />
    </main>
  );
}
