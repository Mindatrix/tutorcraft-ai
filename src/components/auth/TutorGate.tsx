'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../client/supabaseBrowser';
import { nextFromSearch } from './safeNext';
import { hasTutorMark, setTutorMark } from '../../client/tutorMark';
import { signupAsked } from './signupParam';
import SiteFooter from '../site/SiteFooter';
import { TcSiteBar } from '../ui/TcSiteBar';
import { tcButtonClasses } from '../ui/TcButton';
import { tutorAuthFallback, tutorAuthRetry } from './tutorAuthError';
import { googleErrorFromUrl, googleRedirectTo, googleRetry, googleStartError, urlWithoutGoogleError } from './googleSignIn';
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

const noSubscribe = () => () => undefined;

/** Shows the sign-in form until a tutor session exists; children get a sign-out button via the header slot. */
export default function TutorGate({ children }: { children: (ctx: { email: string; signOut: () => void }) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  // Added 23/12/2026: ?dang-ky=1 (the home page's "Đăng ký") opens on the sign-up form, once.
  const wantsSignup = useSyncExternalStore(noSubscribe, () => signupAsked(window.location.search), () => false);
  const [signupSeen, setSignupSeen] = useState(false);
  if (wantsSignup && !signupSeen) {
    setSignupSeen(true);
    setMode('signup');
  }
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Google (21/12/2026): busy from the tap until the browser leaves for Google; its own error line.
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  // Back from Google with an error in the URL: say it (in Vietnamese) and take it out of the URL.
  // Back with a session: the Supabase client reads it from the URL itself (getSession below).
  useEffect(() => {
    const said = googleErrorFromUrl(window.location.search, window.location.hash);
    if (!said) return;
    const clean = urlWithoutGoogleError(window.location.href);
    if (clean) window.history.replaceState(window.history.state, '', clean);
    queueMicrotask(() => setGoogleError(said));
  }, []);
  // The Back button from Google's page brings this page back as it was: not busy any more.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setGoogleBusy(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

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
    if (!next) return;
    // Cổng đăng nhập: the marker first, so the gate lets the page through; a browser that refuses
    // cookies stays here rather than going back and forth between the gate and this page.
    setTutorMark(true);
    if (hasTutorMark()) router.replace(next);
  }, [signedIn, router]);

  const form = useRef<HTMLFormElement>(null);

  /** "Đăng nhập bằng Google": to Google, then back here or to next= (googleRedirectTo, safeNext). */
  const google = async () => {
    const sb = browserSupabase();
    if (!sb) return;
    setGoogleBusy(true);
    setGoogleError(null);
    setError(null);
    setInfo(null);
    try {
      const { error: err } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: googleRedirectTo(window.location.origin, window.location.pathname, window.location.search) },
      });
      if (err) throw err;
      // The browser is leaving for Google: the button stays busy.
    } catch (err) {
      setGoogleError(googleStartError(err instanceof Error ? err.message : ''));
      setGoogleBusy(false);
    }
  };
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
  if (configured && !ready) return <div data-tc-page className="min-h-screen bg-tc-paper" aria-busy />;

  if (!configured) {
    return (
      <main data-tc-page className="min-h-screen bg-tc-paper text-tc-ink grid place-items-center px-4">
        <p role="alert" className="max-w-md text-center font-semibold text-tc-danger">Chưa cấu hình Supabase nên chưa đăng nhập được.</p>
      </main>
    );
  }

  if (!session) {
    const input = 'w-full min-h-12 rounded-tc-input border border-tc-line-strong bg-tc-card px-4 py-3 text-base text-tc-ink placeholder:text-tc-ash focus:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
    return (
      <>
      <main data-tc-page className="min-h-screen bg-tc-paper text-tc-ink">
        <TcSiteBar current="tutor" />
        <div className="grid place-items-center px-4 py-10">
        <form ref={form} onSubmit={submit} className="w-full max-w-md rounded-tc-card border border-tc-line bg-tc-card p-7 space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-tc-ash">TutorCraft AI · Game Studio</p>
            <h1 className="text-3xl font-extrabold mt-1">{mode === 'login' ? 'Đăng nhập gia sư' : mode === 'signup' ? 'Tạo tài khoản gia sư' : 'Quên mật khẩu'}</h1>
            <p className="text-base text-tc-ash mt-1">{mode === 'forgot' ? 'Nhập email bạn dùng để đăng nhập. Chúng tôi gửi thư có liên kết đặt mật khẩu mới.' : 'Trang dành cho gia sư. Học sinh vào trận bằng mã hoặc đăng nhập lớp ở Góc học sinh.'}</p>
          </div>
          {mode !== 'forgot' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void google()}
                disabled={googleBusy}
                aria-busy={googleBusy || undefined}
                className={GOOGLE_BUTTON}
                data-google-sign-in
              >
                <GoogleMark />
                <span>{googleBusy ? 'Đang chuyển sang Google…' : 'Đăng nhập bằng Google'}</span>
              </button>
              {googleError && (
                <div role="alert" className="space-y-2" data-google-error>
                  <p className="text-base font-semibold text-tc-danger">{googleError}</p>
                  {(googleRetry(googleError) || tutorAuthRetry(googleError)) && (
                    <button type="button" disabled={googleBusy} onClick={() => void google()} className={tcButtonClasses({ variant: 'secondary', disabled: googleBusy, className: 'w-full' })} data-google-retry>
                      Thử lại
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center gap-3 text-base text-tc-ash" aria-hidden>
                <span className="h-px flex-1 bg-tc-line" />
                hoặc
                <span className="h-px flex-1 bg-tc-line" />
              </div>
            </div>
          )}
          {mode === 'signup' && (
            <label className="block text-base font-semibold text-tc-ink">Tên hiển thị
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="name" className={`${input} mt-1`} placeholder="VD: Cô Lan" />
            </label>
          )}
          <label className="block text-base font-semibold text-tc-ink">Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className={`${input} mt-1`} />
          </label>
          {mode !== 'forgot' && (
            <label className="block text-base font-semibold text-tc-ink">Mật khẩu
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={PASSWORD_MIN} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby={mode === 'signup' ? 'pw-rules' : undefined} className={`${input} mt-1`} />
            </label>
          )}
          {mode === 'signup' && <p id="pw-rules" className="text-base text-tc-ash">{PASSWORD_RULES}</p>}
          {error && <p role="alert" className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 text-base font-semibold text-tc-danger">{error}</p>}
          {error && tutorAuthRetry(error) && (
            <button type="button" disabled={busy} onClick={() => form.current?.requestSubmit()} className={tcButtonClasses({ variant: 'secondary', disabled: busy, className: 'w-full' })} data-auth-retry>
              Thử lại
            </button>
          )}
          {info && <p role="status" className="rounded-tc-card border border-tc-success bg-tc-success-surface px-3 py-2 text-base font-semibold text-tc-success">{info}</p>}
          <button disabled={busy} className={tcButtonClasses({ disabled: busy, className: 'w-full' })}>
            {busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : mode === 'signup' ? 'Tạo tài khoản' : 'Gửi thư đặt lại mật khẩu'}
          </button>
          {mode === 'login' && (
            <button type="button" onClick={() => { setMode('forgot'); setError(null); setInfo(null); }} className="w-full min-h-11 rounded-tc-button text-base text-tc-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
              Quên mật khẩu?
            </button>
          )}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setInfo(null); }} className="w-full min-h-11 rounded-tc-button text-base text-tc-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
            {mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : mode === 'signup' ? 'Đã có tài khoản? Đăng nhập' : 'Quay lại đăng nhập'}
          </button>
        </form>
        </div>
        <SiteFooter tone="light" />
      </main>
      </>
    );
  }

  return <>{children({ email: session.user.email ?? '', signOut: () => void browserSupabase()?.auth.signOut() })}</>;
}

/** Google's own sign-in button colours (their branding rules: a light button, the 4-colour G): kept
 * fixed in both themes on purpose, like a QR code. */
const GOOGLE_BUTTON =
  'flex w-full min-h-12 items-center justify-center gap-3 rounded-xl border border-[#747775] bg-white px-4 text-base font-medium text-[#1f1f1f] hover:bg-[#f2f2f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus focus-visible:ring-offset-2 focus-visible:ring-offset-tc-card disabled:cursor-wait disabled:opacity-70';

/** Google's "G" (their sign-in button branding: the four-colour mark on a light button). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false" className="shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
