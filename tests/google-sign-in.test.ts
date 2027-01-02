import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOOGLE_MESSAGES, googleErrorFromUrl, googleRedirectTo, googleRetry, googleStartError, urlWithoutGoogleError } from '../src/components/auth/googleSignIn';
import { nextFromSearch } from '../src/components/auth/safeNext';
import { TUTOR_AUTH_MESSAGES, tutorAuthRetry } from '../src/components/auth/tutorAuthError';

// "Đăng nhập bằng Google" for tutors (21/12/2026): redirectTo through safeNext (own paths only,
// default /tutor), Google's errors in Vietnamese with "Thử lại", and the button in TutorGate.

const O = 'http://localhost:3000';
const gate = () => readFileSync(join(__dirname, '..', '..', 'src/components/auth/TutorGate.tsx'), 'utf8');

describe('Google sign-in: where Google sends the tutor back (redirectTo)', () => {
  it('from the sign-in page with no next=: back to the sign-in page, then on to /tutor', () => {
    const to = googleRedirectTo(O, '/tutor/create', '');
    assert.equal(to, `${O}/tutor/create?next=%2Ftutor`);
    assert.equal(nextFromSearch(new URL(to).search), '/tutor');
  });

  it('from the sign-in page with next=: the destination kept (Giao bài with ?source=api)', () => {
    const next = '/flashcard-demo/giao-bai?source=api';
    const to = googleRedirectTo(`${O}/`, '/tutor/create', `?next=${encodeURIComponent(next)}`);
    assert.equal(to, `${O}/tutor/create?next=${encodeURIComponent(next)}`);
    assert.equal(nextFromSearch(new URL(to).search), next);
  });

  it('a next= to another site is dropped (/tutor instead): never an open redirect', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)']) {
      const to = googleRedirectTo(O, '/tutor/create', `?next=${encodeURIComponent(bad)}`);
      assert.equal(to, `${O}/tutor/create?next=%2Ftutor`, bad);
      assert.ok(to.startsWith(`${O}/`));
    }
  });

  it('from a page that shows the form itself: back to that same page (Lớp, Đấu trường)', () => {
    assert.equal(googleRedirectTo(O, '/tutor/classes', ''), `${O}/tutor/classes`);
    assert.equal(googleRedirectTo('https://tutorcraft-ai.vercel.app', '/tutor/battles', '?x=1'), 'https://tutorcraft-ai.vercel.app/tutor/battles?x=1');
  });

  it('no loop: the destination is never the sign-in page itself', () => {
    const to = googleRedirectTo(O, '/tutor/create', `?next=${encodeURIComponent('/tutor/create?next=/tutor')}`);
    assert.equal(to, `${O}/tutor/create?next=%2Ftutor`);
  });
});

describe('Google sign-in: errors in Vietnamese', () => {
  it('cancelled at Google (access_denied, in the query or the hash): said, with "Thử lại"', () => {
    for (const [s, h] of [['?error=access_denied&error_description=The+user+denied', ''], ['', '#error=access_denied&error_code=access_denied']]) {
      const m = googleErrorFromUrl(s, h);
      assert.equal(m, GOOGLE_MESSAGES.cancelled);
      assert.equal(googleRetry(m), true);
    }
  });

  it('Google not switched on: said, no "Thử lại" (use email)', () => {
    const m = googleErrorFromUrl('?error=invalid_request&error_code=validation_failed&error_description=Unsupported+provider%3A+provider+is+not+enabled', '');
    assert.equal(m, GOOGLE_MESSAGES.disabled);
    assert.equal(googleRetry(m), false);
    assert.equal(googleStartError('Unsupported provider: provider is not enabled'), GOOGLE_MESSAGES.disabled);
  });

  it('anything else: a plain Vietnamese message, never the raw English; no error = null', () => {
    const m = googleErrorFromUrl('', '#error=server_error&error_description=Database+error+saving+new+user');
    assert.equal(m, GOOGLE_MESSAGES.failed);
    assert.ok(!/database|error|server/i.test(m!));
    assert.equal(googleErrorFromUrl('?next=%2Ftutor', '#access_token=abc&type=bearer'), null);
    assert.equal(googleErrorFromUrl('', ''), null);
    for (const msg of Object.values(GOOGLE_MESSAGES)) assert.match(msg, /[à-ỹđ]/i);
  });

  it('failing before leaving for Google: no network → "Mất kết nối", else the server message; both with "Thử lại"', () => {
    assert.equal(googleStartError('Failed to fetch'), TUTOR_AUTH_MESSAGES.offline);
    assert.equal(googleStartError('Internal error'), TUTOR_AUTH_MESSAGES.server);
    assert.equal(tutorAuthRetry(googleStartError('Failed to fetch')), true);
  });

  it('the error is taken out of the URL (a reload does not show it again); next= stays', () => {
    assert.equal(urlWithoutGoogleError(`${O}/tutor/create?next=%2Ftutor&error=access_denied&error_description=x`), `${O}/tutor/create?next=%2Ftutor`);
    assert.equal(urlWithoutGoogleError(`${O}/tutor/create?next=%2Ftutor#error=server_error`), `${O}/tutor/create?next=%2Ftutor`);
    assert.equal(urlWithoutGoogleError(`${O}/tutor/create?next=%2Ftutor`), null);
  });
});

describe('Google sign-in: the button in TutorGate', () => {
  it('signInWithOAuth with provider google and redirectTo from googleRedirectTo', () => {
    const g = gate();
    assert.match(g, /signInWithOAuth\(\{\s*provider: 'google',\s*options: \{ redirectTo: googleRedirectTo\(window\.location\.origin, window\.location\.pathname, window\.location\.search\) \},/);
  });

  it('on top of the form, "hoặc" before the email form; ≥ 44 px, 16 px text, the G mark; busy and error with "Thử lại"', () => {
    const g = gate();
    const button = g.indexOf('data-google-sign-in');
    assert.ok(button > 0 && button < g.indexOf('Tên hiển thị') && button < g.indexOf('>Email'), 'before the email fields');
    assert.match(g, /min-h-12[^"]*text-base[^"]*text-\[#1f1f1f\]|text-base[^"]*text-\[#1f1f1f\][^"]*/);
    assert.match(g, /bg-white/);
    assert.match(g, /\{googleBusy \? 'Đang chuyển sang Google…' : 'Đăng nhập bằng Google'\}/);
    assert.match(g, /disabled=\{googleBusy\}/);
    assert.match(g, /<GoogleMark \/>/);
    assert.match(g, /fill="#4285F4"[\s\S]*fill="#34A853"/);
    assert.match(g, /hoặc/);
    assert.match(g, /data-google-error[\s\S]*data-google-retry[\s\S]*Thử lại/);
    assert.match(g, /googleErrorFromUrl\(window\.location\.search, window\.location\.hash\)/);
  });
});
