import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { studentRoutes, type RouteDeps } from '../src/server/studentRoutes';
import { askMe, COOKIE_LOST, LOGIN_MESSAGES, loginFailure, meStep, ME_MESSAGES } from '../src/components/student/loginFlow';
import { nextFromSearch, safeNextPath, TUTOR_SIGN_IN, tutorSignInHref } from '../src/components/auth/safeNext';

// PR N1 (20/12/2026): every failed student sign-in is said in Vietnamese under the box (no silent
// return to step 1, no error code, no English), with "Thử lại" for network/server errors; and the
// tutor's sign-in button carries next= (own paths only, open redirects refused).

const TUTOR = 'aaaaaaaa-0000-4000-8000-0000000000n1';
const LOGIN = 'https://tutorcraft.test/api/student/login';
const post = (body: unknown) => new Request(LOGIN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** A message a child reads: Vietnamese, no HTTP code, no English error word. */
function readable(msg: string) {
  assert.ok(msg.trim().length > 10, msg);
  assert.ok(!/\b(4\d\d|5\d\d)\b/.test(msg), `no error code: ${msg}`);
  assert.ok(!/\b(error|failed|fail|unauthorized|forbidden|invalid|network|server|request|internal|undefined|null)\b/i.test(msg), `no English: ${msg}`);
  assert.ok(/[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i.test(msg), `Vietnamese: ${msg}`);
}

async function setup(deps: Partial<RouteDeps> = {}) {
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now: () => Date.UTC(2026, 11, 20, 8) });
  const cls = await accounts.createClass(TUTOR, 'ZZ_TEST_ Lớp N1');
  const pins = await accounts.addStudents(TUTOR, cls.id, 'Minh Anh');
  const r = studentRoutes({ accounts: () => accounts, tutor: async () => null, limit: async () => true, now: () => Date.UTC(2026, 11, 20, 8), ...deps } as RouteDeps);
  return { r, code: cls.code, pin: pins[0].pin };
}

/** What the sign-in page shows for this answer of the real route. */
async function shown(res: Response) {
  const body = await res.json().catch(() => ({}));
  return loginFailure(res.status, body, null);
}

describe('PR N1: a failed student sign-in is always said, in Vietnamese', () => {
  it('wrong class code, wrong name, wrong PIN: one message (never which one), the PIN box cleared, no "Thử lại"', async () => {
    const { r, code, pin } = await setup();
    const other = pin === '1234' ? '4321' : '1234';
    for (const b of [{ code: 'ZZZZZZ', name: 'Minh Anh', pin }, { code, name: 'Ai đó', pin }, { code, name: 'Minh Anh', pin: other }]) {
      const res = await r.login(post(b));
      assert.equal(res.status, 401);
      const f = await shown(res);
      assert.equal(f.message, LOGIN_MESSAGES.wrong);
      assert.equal(f.retry, false);
      assert.equal(f.clearPin, true);
      readable(f.message);
    }
  });

  it('no network (fetch threw): "Mất mạng" with "Thử lại", the PIN kept for it', () => {
    const f = loginFailure(null, null);
    assert.equal(f.message, LOGIN_MESSAGES.offline);
    assert.equal(f.retry, true);
    assert.equal(f.clearPin, false);
    readable(f.message);
  });

  it('server error (the store throws, a 502 page that is not JSON, not configured): "Máy chủ đang bận" with "Thử lại"', async () => {
    const { r } = await setup({ accounts: () => ({ login: async () => { throw new Error('connect ECONNREFUSED'); } }) as never });
    const res = await r.login(post({ code: 'ABCDEF', name: 'Minh Anh', pin: '1234' }));
    assert.equal(res.status, 500);
    const f = await shown(res);
    assert.equal(f.message, LOGIN_MESSAGES.busy);
    assert.equal(f.retry, true);
    assert.ok(!f.message.includes('ECONNREFUSED'));
    readable(f.message);
    assert.deepEqual(await shown(new Response('<html>Bad Gateway</html>', { status: 502 })), { message: LOGIN_MESSAGES.busy, retry: true, clearPin: false });
    const off = await setup({ accounts: () => null });
    assert.equal((await shown(await off.r.login(post({ code: 'ABCDEF', name: 'A', pin: '1234' })))).retry, true);
  });

  it('locked, archived, too many tries, a bad body: each its own Vietnamese message, no "Thử lại" button', async () => {
    const { r, code, pin } = await setup();
    const other = pin === '1234' ? '4321' : '1234';
    let last: Response | null = null;
    for (let i = 0; i < 6; i += 1) last = await r.login(post({ code, name: 'Minh Anh', pin: other }));
    assert.equal(last!.status, 423);
    const locked = await shown(last!);
    readable(locked.message);
    assert.equal(locked.retry, false);
    const many = loginFailure(429, {}, 30);
    assert.match(many.message, /30 giây/);
    assert.equal(many.retry, false);
    assert.equal(many.clearPin, false);
    for (const [status, body] of [[403, { archived: true }], [403, {}], [400, {}], [418, {}]] as const) {
      const f = loginFailure(status, body);
      readable(f.message);
      assert.equal(f.retry, false);
    }
  });

  it('signed in but this browser did not keep it (/api/student/me answers no one): said under the PIN box', async () => {
    readable(COOKIE_LOST);
    assert.match(COOKIE_LOST, /tải lại trang/);
    assert.match(COOKIE_LOST, /bật cookie/);
    assert.doesNotMatch(COOKIE_LOST, /Chrome|Safari/);
    const none = await askMe((async () => Response.json({ me: null })) as typeof fetch);
    assert.deepEqual(none, { kind: 'none' });
    // The route with no cookie: no one (the page then shows COOKIE_LOST instead of going back to step 1).
    const { r } = await setup();
    assert.deepEqual(meStep(200, await (await r.me(new Request('https://tutorcraft.test/api/student/me'))).json()), { kind: 'none' });
  });

  it('/api/student/me: a server error, "too many" or no network is an error with a message ("Thử lại"), never a silent sign-out', async () => {
    assert.deepEqual(await askMe((async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch), { kind: 'error', message: ME_MESSAGES.offline });
    assert.deepEqual(await askMe((async () => new Response('<html>oops</html>', { status: 500 })) as typeof fetch), { kind: 'error', message: ME_MESSAGES.busy });
    assert.deepEqual(meStep(500, { error: 'Máy chủ đang bận, thử lại sau.' }), { kind: 'error', message: ME_MESSAGES.busy });
    assert.deepEqual(meStep(429, {}), { kind: 'error', message: ME_MESSAGES.tooMany });
    assert.deepEqual(meStep(200, { me: null, reason: 'expired' }), { kind: 'out', reason: 'expired' });
    assert.equal(meStep(200, { me: { nickname: 'Minh Anh' } }).kind, 'in');
    for (const m of Object.values(ME_MESSAGES)) readable(m);
  });

  it('the pages: no silent bounce left (StudentLogin checks /me after signing in; StudentMe shows "Thử lại")', async () => {
    const { readFileSync } = await import('node:fs');
    const login = readFileSync('src/components/student/StudentLogin.tsx', 'utf8');
    assert.match(login, /const who = await askMe\(\);\s*if \(who\.kind === 'none' \|\| who\.kind === 'out'\) return setError\(COOKIE_LOST\);/);
    assert.match(login, /error && retry && \(\s*<button type="button"[^>]*onClick=\{\(\) => void signIn\(\)\}/);
    const me = readFileSync('src/components/student/StudentMe.tsx', 'utf8');
    assert.ok(!me.includes('Tải lại trang để thử lại'));
    assert.match(me, /data-me-error>\s*<TcListState\s+kind="error"[\s\S]*?onRetry=/);
    assert.match(me, /else setLoad\(\(l\) => \(l\.state === 'ok' \? l : \{ state: 'error', message: who\.message \}\)\);/);
  });
});

describe('PR N1: the tutor sign-in button carries next=, own paths only', () => {
  it('Giao bài → /tutor/create?next=<this page, with ?source=api> → back there once signed in', () => {
    const href = tutorSignInHref('/flashcard-demo/giao-bai?source=api');
    assert.equal(href, `${TUTOR_SIGN_IN}?next=${encodeURIComponent('/flashcard-demo/giao-bai?source=api')}`);
    assert.equal(nextFromSearch(new URL(href, 'https://x.test').search), '/flashcard-demo/giao-bai?source=api');
    assert.equal(safeNextPath('/a/b?x=1#y'), '/a/b?x=1#y');
  });

  it('open redirects are refused: other sites, protocol-relative, backslash, schemes, control characters', () => {
    for (const bad of ['https://evil.com', '//evil.com', '//evil.com/flashcard-demo', '/\\evil.com', '\\\\evil.com', 'javascript:alert(1)', 'evil.com', '/\t/evil.com', '/%0a', ' //evil.com', '', null, undefined, 42, `/${'a'.repeat(600)}`]) {
      const got = safeNextPath(bad);
      if (bad === '/%0a') assert.equal(got, '/%0a', 'an encoded newline stays a path of this site');
      else assert.equal(got, null, String(bad));
    }
    assert.equal(nextFromSearch('?next=https%3A%2F%2Fevil.com'), null);
    assert.equal(nextFromSearch('?next=%2F%2Fevil.com'), null);
    assert.equal(nextFromSearch('?next=%2F%5Cevil.com'), null);
    assert.equal(tutorSignInHref('https://evil.com'), TUTOR_SIGN_IN);
  });

  it('no loop: next= never points back at the sign-in page itself', () => {
    assert.equal(tutorSignInHref(TUTOR_SIGN_IN), TUTOR_SIGN_IN);
    assert.equal(nextFromSearch(`?next=${encodeURIComponent('/tutor/create?next=/x')}`), null);
    assert.equal(nextFromSearch(''), null);
  });

  it('the loop\'s cause is fixed: Giao bài\'s tutor API calls carry the Studio sign-in token; its button uses next=', async () => {
    const { readFileSync } = await import('node:fs');
    const ds = readFileSync('src/components/flashcard/home-practice/tutor-data-source.ts', 'utf8');
    assert.match(ds, /const fetchFn = options\?\.fetchImpl \?\? tutorFetch;/);
    assert.match(ds, /authFetch\(/);
    const view = readFileSync('src/components/flashcard/home-practice/AssignLessonView.tsx', 'utf8');
    assert.match(view, /href=\{signInHref\}/);
    assert.ok(!/href="\/tutor"/.test(view));
    const gate = readFileSync('src/components/auth/TutorGate.tsx', 'utf8');
    assert.match(gate, /nextFromSearch\(window\.location\.search\)/);
  });
});
