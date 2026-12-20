'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../client/supabaseBrowser';
import { nextFromSearch } from './safeNext';
import { tutorAuthFallback, tutorAuthRetry } from './tutorAuthError';
import { PASSWORD_MIN, PASSWORD_RULES, passwordProblem, translatePasswordError } from '../../config/passwordPolicy';

type Mode = 'login' | 'signup' | 'forgot';

/** Same answer whether the email has an account or not (owner, 08/12/2026). */
export const RESET_SENT = 'Nếu email này có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu. Mở thư và bấm liên kết trong thư.';

function translate(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Email hoặc mật khẩu chưa đúng.';
  const pw = translatePasswordError(msg);
  if (pw) return pw;
  if (m.includes('already registered') || m.includes('already been registered')) return 'Email này đã có tài khoản. Hãy đăng nhập.';
  if (m.includes('email not confirmed')) return 'Bạn chưa xác nhận email. Mở thư và bấm liên kết xác nhận.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Thử quá nhiều lần. Đợi một lát rồi thử lại.';
  // N2: never the raw (English) text: a plain Vietnamese message, with "Thử lại" for network/server.
  return tutorAuthFallback(msg);
}

/** Shows the sign-in form until a tutor session exists; children get a sign-out button via the header slot. */
export default function TutorGate({ children }: { children: (ctx: { email: string; signOut: () => void }) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const sb = browserSupabase();
    if (!sb) return;
    void sb.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session);
        setReady(true);
      })
      .catch(() => setReady(true)); // N2: no network at the first look: the form shows, not a blank page
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // PR N1: signed in (now, or already) with ?next= → back to the page the tutor came from (own paths only).
  const router = useRouter();
  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    const next = nextFromSearch(window.location.search);
    if (next) router.replace(next);
  }, [signedIn, router]);

  const form = useRef<HTMLFormElement>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = browserSupabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'forgot') {
        if (!email.trim()) throw new Error('Nhập email bạn dùng để đăng nhập.');
        const { error: err } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/tutor/reset-password` });
        // Only "too many tries" is said; anything else gets the same answer as a sent email.
        if (err && /rate limit|too many/i.test(err.message)) throw err;
        setInfo(RESET_SENT);
      } else if (mode === 'login') {
        const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      } else {
        const problem = passwordProblem(password);
        if (problem) throw new Error(problem);
        const { data, error: err } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim().slice(0, 60) } } });
        if (err) throw err;
        if (!data.session) setInfo('Đã gửi thư xác nhận. Mở email, bấm liên kết, rồi quay lại đây để đăng nhập.');
      }
    } catch (err) {
      setError(translate(err instanceof Error ? err.message : 'Không đăng nhập được.'));
    } finally {
      setBusy(false);
    }
  };

  const configured = !!browserSupabase();
  if (configured && !ready) return <div className="min-h-screen bg-slate-950" aria-busy />;

  if (!configured) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 grid place-items-center px-4">
        <p role="alert" className="max-w-md text-center text-amber-300">Chưa cấu hình Supabase nên chưa đăng nhập được.</p>
      </main>
    );
  }

  if (!session) {
    const input = 'w-full rounded-xl bg-slate-950/80 border border-slate-700 px-4 py-3 focus:outline-none focus:border-amber-400';
    return (
      <main className="relative isolate overflow-hidden min-h-screen bg-slate-950 text-slate-100 grid place-items-center px-4 py-10">
        <div aria-hidden className="tc-aurora" />
        <div aria-hidden className="tc-grid" />
        <form ref={form} onSubmit={submit} className="tc-glass tc-reveal w-full max-w-md rounded-3xl p-7 space-y-4">
          <div>
            <p className="text-sm uppercase tracking-[0.18em] text-indigo-200">TutorCraft AI · Game Studio</p>
            <h1 className="text-3xl font-extrabold mt-1">{mode === 'login' ? 'Đăng nhập gia sư' : mode === 'signup' ? 'Tạo tài khoản gia sư' : 'Quên mật khẩu'}</h1>
            <p className="text-base text-slate-300 mt-1">{mode === 'forgot' ? 'Nhập email bạn dùng để đăng nhập. Chúng tôi gửi thư có liên kết đặt mật khẩu mới.' : 'Trang dành cho gia sư. Học sinh vào trận bằng mã hoặc đăng nhập lớp ở Góc học sinh.'}</p>
          </div>
          {mode === 'signup' && (
            <label className="block text-sm">Tên hiển thị
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="name" className={`${input} mt-1`} placeholder="VD: Cô Lan" />
            </label>
          )}
          <label className="block text-sm">Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className={`${input} mt-1`} />
          </label>
          {mode !== 'forgot' && (
            <label className="block text-sm">Mật khẩu
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={PASSWORD_MIN} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby={mode === 'signup' ? 'pw-rules' : undefined} className={`${input} mt-1`} />
            </label>
          )}
          {mode === 'signup' && <p id="pw-rules" className="text-sm text-slate-300">{PASSWORD_RULES}</p>}
          {error && <p role="alert" className="text-base text-rose-400">{error}</p>}
          {error && tutorAuthRetry(error) && (
            <button type="button" disabled={busy} onClick={() => form.current?.requestSubmit()} className="w-full min-h-11 rounded-xl border border-rose-400 text-base font-bold text-rose-200 hover:bg-white/5 disabled:opacity-60" data-auth-retry>
              Thử lại
            </button>
          )}
          {info && <p role="status" className="text-base text-emerald-300">{info}</p>}
          <button disabled={busy} className="tc-btn w-full rounded-xl py-3.5 font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-fuchsia-600 disabled:opacity-60">
            {busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : mode === 'signup' ? 'Tạo tài khoản' : 'Gửi thư đặt lại mật khẩu'}
          </button>
          {mode === 'login' && (
            <button type="button" onClick={() => { setMode('forgot'); setError(null); setInfo(null); }} className="w-full min-h-11 text-sm text-slate-300 underline hover:text-white">
              Quên mật khẩu?
            </button>
          )}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setInfo(null); }} className="w-full min-h-11 text-sm text-slate-300 hover:text-white">
            {mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : mode === 'signup' ? 'Đã có tài khoản? Đăng nhập' : 'Quay lại đăng nhập'}
          </button>
        </form>
      </main>
    );
  }

  return <>{children({ email: session.user.email ?? '', signOut: () => void browserSupabase()?.auth.signOut() })}</>;
}
