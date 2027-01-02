'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { TcSiteBar } from '../ui/TcSiteBar';
import SiteFooter from '../site/SiteFooter';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { load, save } from '../../client/storage';
import {
  cleanCode,
  cleanPin,
  CODE_LEN,
  CODE_SHORT,
  filterNicknames,
  askMe,
  COOKIE_LOST,
  LOGIN_MESSAGES,
  loginFailure,
  needsSearch,
  PIN_HINT,
  PIN_LEN,
  pinProblem,
  retryAfterSeconds,
  rosterStep,
  type RosterStep,
} from './loginFlow';
import { keepGoVisible } from './keepGoVisible';
import { studentNextPath } from './studentNext';
import { TcListState } from '../ui/TcListState';

// Student sign-in (step A 07/12, step B 08/12, S1 B3 16/12/2026) in three steps:
//   1. the class code; the page then asks for the class's name list (GET /api/student/class-roster),
//   2. the student taps their nickname, or types it when there is no list (tutor turned it off,
//      archived class, too many tries, no network),
//   3. the PIN: 4 digits (an old 6-digit PIN still works), hidden unless the student shows it.
// Messages for children, one per server answer (loginFlow.ts loginErrorMessage); G15 on phones:
// 44 px targets, 16 px+ text in the boxes (no iOS zoom), fixed colours (light card in both OS
// schemes), a visible focus ring, labels tied to their boxes, errors as role="alert".
// The server answers one message for a wrong code, name or PIN, so this page never says which part
// was wrong. No name is shown before a class code the server knows. Only the class code is
// remembered on this device (never the name or the PIN). Playing by battle code (/student) needs no
// account and is unchanged.

export const CLASS_CODE_KEY = 'tc:class-code';

/** Why the student was sent back here (set by the "của em" page). */
const REASONS: Record<string, string> = {
  expired: 'Phiên đăng nhập đã hết hạn. Em đăng nhập lại nhé!',
  removed: 'Tài khoản của em không còn trong lớp. Em hỏi thầy/cô nhé!',
  signed_out: 'Em đã được đăng xuất (PIN mới hoặc thầy/cô đăng xuất mọi máy). Em đăng nhập lại nhé!',
  archived: 'Lớp này đã được thầy/cô lưu trữ nên chưa vào được. Em hỏi thầy/cô nhé!',
  bye: 'Em đã đăng xuất. Hẹn gặp lại!',
};

const noop = () => () => {};

export default function StudentLogin(props: { initialCode?: string; reason?: string; next?: string }) {
  // The remembered class code lives in this browser only: render after hydration.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <main data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy />;
  return <LoginForm {...props} />;
}

type Step = 'code' | 'name' | 'pin';

// Fixed colours (not theme tokens): the card is light in both OS colour schemes.
const field =
  'w-full min-h-12 scroll-mb-24 rounded-tc-input border border-tc-line-strong bg-tc-card px-3 text-lg text-tc-ink placeholder:text-tc-ash focus:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
const back =
  'inline-flex min-h-12 items-center gap-1 text-base font-semibold text-tc-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';
/** The big yellow buttons: the shared sticker look plus a focus ring (the sticker has none). */
const go =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-tc-button border border-tc-straw bg-tc-straw px-5 text-lg font-semibold text-tc-on-straw hover:brightness-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-tc-focus focus-visible:ring-offset-2 focus-visible:ring-offset-tc-card disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash tc-h1:border-tc-accent tc-h1:border-b-[3px] tc-h1:border-b-tc-accent-edge tc-h1:bg-tc-accent tc-h1:text-tc-on-accent tc-h1:disabled:border-tc-line-strong tc-h1:disabled:bg-transparent tc-h1:disabled:text-tc-ash tc-h1:motion-safe:transition-transform tc-h1:motion-safe:duration-[120ms] tc-h1:motion-safe:active:translate-y-[2px]';
const ERROR_ID = 'st-error';
/** A new step comes in (Hướng 1 motion: 260ms, transform and opacity, none when reduced motion is asked). */
const STEP_IN = 'motion-safe:animate-[tc-step-in_260ms_cubic-bezier(0.22,1,0.36,1)]';

function LoginForm({ initialCode = '', reason = '', next = '' }: { initialCode?: string; reason?: string; next?: string }) {
  const router = useRouter();
  // Cổng đăng nhập: back to the page the gate stopped (own learner/public paths only), else "của em".
  const after = studentNextPath(next);
  // The link's ?code= wins; else the class code this device used last time.
  const [code, setCode] = useState(() => cleanCode(initialCode || String(load<unknown>(CLASS_CODE_KEY, '') ?? '')));
  const [step, setStep] = useState<Step>('code');
  const [roster, setRoster] = useState<RosterStep | null>(null);
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** PR N1: the error is a network or server one: "Thử lại" shows under it (only while it is shown). */
  const [retry, setRetry] = useState(false);
  const info = REASONS[reason] ?? null;

  // Already signed in on this device: straight to "của em".
  useEffect(() => {
    let off = false;
    fetch('/api/student/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((b) => !off && b?.me && router.replace(after))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [router, after]);

  const toStep = (next: Step) => {
    setError(null);
    setStep(next);
  };

  /** Step 1 → 2: ask for the name list of this class code. */
  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== CODE_LEN) return setError(CODE_SHORT);
    setBusy(true);
    setError(null);
    let status: number | null = null;
    let body: unknown = null;
    try {
      const res = await fetch(`/api/student/class-roster?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      status = res.status;
      body = await res.json().catch(() => null);
    } catch {
      status = null;
    } finally {
      setBusy(false);
    }
    const next = rosterStep(status, body);
    if (next.kind === 'bad-code') return setError(next.message);
    setRoster(next);
    setQuery('');
    setName('');
    toStep('name');
  };

  /** Step 2 → 3 with a name tapped or typed. */
  const pickName = (picked: string) => {
    const n = picked.trim();
    if (!n) return setError('Em gõ tên gọi thầy/cô đặt cho em nhé!');
    setName(n);
    setPin('');
    setShowPin(false);
    toStep('pin');
  };

  /** Step 3: sign in. Every failure is said under the PIN box (PR N1: never a silent return to step 1). */
  const signIn = async () => {
    const problem = pinProblem(pin);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    setRetry(false);
    try {
      const res = await fetch('/api/student/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name, pin }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) {
        const f = loginFailure(res.status, b, retryAfterSeconds(res.headers.get('Retry-After'), Date.now()));
        if (f.clearPin) setPin('');
        setError(f.message);
        setRetry(f.retry);
        return;
      }
      save(CLASS_CODE_KEY, code);
      // The sign-in must be kept by this browser: if not, say so here (it used to bounce to step 1 in silence).
      const who = await askMe();
      if (who.kind === 'none' || who.kind === 'out') return setError(COOKIE_LOST);
      router.replace(after);
    } catch {
      setError(LOGIN_MESSAGES.offline);
      setRetry(true);
    } finally {
      setBusy(false);
    }
  };
  const submitPin = (e: React.FormEvent) => {
    e.preventDefault();
    void signIn();
  };

  const errorBox = error && (
    <p id={ERROR_ID} role="alert" className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 text-base font-semibold text-tc-danger">
      {error}
    </p>
  );
  const shown = roster?.kind === 'list' ? filterNicknames(roster.nicknames, query) : [];

  return (
    // Hướng 1 (bước 5): student zone (yellow main button, dark text on it), one main button per step,
    // the keyboard never hides it (keepGoVisible), each step slides in (transform/opacity, 260ms).
    <main data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
      <div className="mx-auto w-full max-w-sm min-w-0 space-y-5 px-4 py-8">
        <Link href="/student" className="inline-flex min-h-12 items-center gap-1 text-base font-semibold text-tc-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
          <ArrowLeft size={16} aria-hidden /> Góc học sinh
        </Link>
        <section aria-labelledby="login-title" className="min-w-0 rounded-tc-card border border-tc-line bg-tc-card px-5 py-6 text-left text-tc-ink sm:px-6">
          <h1 id="login-title" className="font-display text-2xl font-extrabold leading-tight">Đăng nhập lớp</h1>
          <p className="mt-1 text-base text-tc-ash">
            Bước {step === 'code' ? 1 : step === 'name' ? 2 : 3}/3 · {step === 'code' ? 'Mã lớp' : step === 'name' ? 'Tên của em' : 'PIN'}
          </p>
          {info && step === 'code' && <p role="status" className="mt-3 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-3 py-2 text-base font-semibold text-tc-sea-text">{info}</p>}

          {step === 'code' && (
            <form key="code" onSubmit={submitCode} className={`mt-4 space-y-3 ${STEP_IN}`} noValidate>
              <div className="space-y-1">
                <label htmlFor="st-code" className="text-base font-semibold text-tc-ink">Mã lớp (thầy/cô đưa cho em)</label>
                <input
                  id="st-code"
                  value={code}
                  onChange={(e) => {
                    setCode(cleanCode(e.target.value));
                    setError(null);
                  }}
                  placeholder="VD: K7Q2XM"
                  enterKeyHint="next"
                  onFocus={keepGoVisible}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? ERROR_ID : undefined}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className={`${field} text-center font-mono font-black tracking-[0.3em] placeholder:font-sans placeholder:tracking-normal placeholder:text-base`}
                />
              </div>
              {errorBox}
              <button type="submit" disabled={busy} className={go} data-st-go>
                {busy ? 'Đang tìm lớp…' : 'Tiếp'}
              </button>
            </form>
          )}

          {step === 'name' && roster && (
            <div key="name" className={`mt-4 space-y-3 ${STEP_IN}`}>
              <button type="button" className={back} onClick={() => toStep('code')}>
                <ArrowLeft size={16} aria-hidden /> Đổi mã lớp <span className="font-mono">{code}</span>
              </button>
              {roster.kind === 'list' ? (
                <>
                  <p className="text-base font-bold">
                    {roster.className ? `${roster.className}: ` : ''}em là ai?
                  </p>
                  {needsSearch(roster.nicknames.length) && (
                    <div className="space-y-1">
                      <label htmlFor="st-find" className="text-base font-semibold text-tc-ink">Tìm nhanh tên em</label>
                      <input
                        id="st-find"
                        value={query}
                        onChange={(e) => setQuery(e.target.value.slice(0, 30))}
                        placeholder="Gõ vài chữ, không cần dấu"
                        autoComplete="off"
                        spellCheck={false}
                        className={field}
                      />
                    </div>
                  )}
                  {shown.length ? (
                    <ul className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2" aria-label="Danh sách tên trong lớp">
                      {shown.map((n) => (
                        <li key={n} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => pickName(n)}
                            className="flex min-h-12 w-full items-center justify-center break-words rounded-tc-button border border-tc-line-strong bg-tc-card px-2 py-2 text-center text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus"
                          >
                            <span className="min-w-0 break-words">{n}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div role="status">
                      <TcListState kind="empty" title="Không thấy tên này" message="Em thử gõ khác nhé." />
                    </div>
                  )}
                  <button type="button" className={back} onClick={() => setRoster({ kind: 'type', note: null })}>
                    Không thấy tên em? Gõ tên
                  </button>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    pickName(name);
                  }}
                  className="space-y-3"
                  noValidate
                >
                  {roster.kind === 'type' && roster.note && (
                    <p role="status" className="rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-3 py-2 text-base font-semibold text-tc-sea-text">{roster.note}</p>
                  )}
                  <div className="space-y-1">
                    <label htmlFor="st-name" className="text-base font-semibold text-tc-ink">Tên gọi thầy/cô đặt cho em</label>
                    <input
                      id="st-name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value.slice(0, 30));
                        setError(null);
                      }}
                      placeholder="VD: Minh Anh"
                      enterKeyHint="next"
                      onFocus={keepGoVisible}
                      autoCapitalize="words"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? ERROR_ID : undefined}
                      autoComplete="off"
                      spellCheck={false}
                      className={field}
                    />
                  </div>
                  {errorBox}
                  <button type="submit" className={go} data-st-go>
                    Tiếp
                  </button>
                </form>
              )}
            </div>
          )}

          {step === 'pin' && (
            <form key="pin" onSubmit={submitPin} className={`mt-4 space-y-3 ${STEP_IN}`} noValidate>
              <button type="button" className={back} onClick={() => toStep('name')}>
                <ArrowLeft size={16} aria-hidden /> Chọn lại tên
              </button>
              <p className="break-words text-base">
                Em là <span className="font-extrabold">{name}</span> · lớp <span className="font-mono font-bold">{code}</span>
              </p>
              <div className="space-y-1">
                <label htmlFor="st-pin" className="text-base font-semibold text-tc-ink">PIN của em ({PIN_LEN} chữ số)</label>
                <div className="flex min-w-0 gap-2">
                  <input
                    id="st-pin"
                    type={showPin ? 'text' : 'password'}
                    value={pin}
                    onChange={(e) => {
                      setPin(cleanPin(e.target.value));
                      setError(null);
                    }}
                    name="pin"
                    placeholder={`${PIN_LEN} chữ số`}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    enterKeyHint="go"
                    onFocus={keepGoVisible}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `st-pin-hint ${ERROR_ID}` : 'st-pin-hint'}
                    autoComplete="off"
                    autoFocus
                    className={`${field} min-w-0 flex-1 text-center font-mono tracking-[0.4em] placeholder:font-sans placeholder:tracking-normal placeholder:text-base`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-pressed={showPin}
                    aria-controls="st-pin"
                    aria-label={showPin ? 'Ẩn PIN' : 'Hiện PIN'}
                    className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-tc-button border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus"
                  >
                    {showPin ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                  </button>
                </div>
                <p id="st-pin-hint" className="text-base text-tc-ash">
                  {PIN_HINT}
                </p>
              </div>
              {errorBox}
              {error && retry && (
                <button type="button" disabled={busy} onClick={() => void signIn()} className={back} data-login-retry>
                  Thử lại
                </button>
              )}
              <button type="submit" disabled={busy} className={go} data-st-go>
                {busy ? 'Đang vào…' : 'Vào lớp'}
              </button>
              <p className="text-center text-base text-tc-ash">Quên PIN? Nhờ thầy/cô cấp lại.</p>
            </form>
          )}
        </section>
        <p className="text-center text-base text-tc-ash">
          Chỉ có mã trận?{' '}
          <Link href="/student" className="inline-flex min-h-12 items-center font-semibold text-tc-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
            Vào trận không cần đăng nhập
          </Link>
        </p>
      </div>
      <div className="mx-auto mt-8 w-full max-w-md">
        <SiteFooter tone="light" />
      </div>
    </main>
  );
}
