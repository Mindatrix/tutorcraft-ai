import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TUTOR_NAV, tutorNavCurrent } from '../src/components/tutor/tutorNav';
import { HOME_ERROR, loadTutorHome, recentLessons, tutorGreetingName, type HomeLesson } from '../src/components/tutor/tutorHomeData';
import { nextFromSearch, tutorSignInHref } from '../src/components/auth/safeNext';
import { TUTOR_AUTH_MESSAGES, tutorAuthFallback, tutorAuthRetry } from '../src/components/auth/tutorAuthError';
import type { TutorHomePracticeDataSource } from '../src/components/flashcard/home-practice/tutor-data-source';

// N2 (21/12/2026): one tutor menu (Bàn làm việc, Bài, Lớp, Kết quả, Chơi trên lớp, each on a route
// Đạt chose), /tutor as a real home page (no redirect), and TutorGate's errors in plain Vietnamese.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const pageOf = (href: string) => join(ROOT, 'app', new URL(href, 'https://x.test').pathname, 'page.tsx');

type Ds = Pick<TutorHomePracticeDataSource, 'loadClasses' | 'loadLessons'>;
const cls = (id: string, archivedAt: string | null = null) => ({ id, name: `Lớp ${id}`, code: 'ABC234', studentCount: 3, archivedAt });
const lesson = (id: string, classId: string, taughtAt: string, archivedAt: string | null = null) =>
  ({ id, classId, title: `Bài ${id}`, topicId: 't', topicName: 'T', words: [], gameId: 'tug', taughtAt, settings: {}, archivedAt }) as unknown as HomeLesson;

describe('N2: the tutor menu', () => {
  it('five items in order, each on an existing route; no "Công cụ" yet', () => {
    assert.deepEqual(
      TUTOR_NAV.map((i) => [i.label, i.href]),
      [
        ['Bàn làm việc', '/tutor'],
        ['Bài', '/flashcard-demo/giao-bai?source=api'],
        ['Lớp', '/tutor/classes'],
        ['Kết quả', '/flashcard-demo/bao-cao-o-nha?source=api'],
        ['Chơi trên lớp', '/tutor/battles'],
      ],
    );
    for (const i of TUTOR_NAV) assert.ok(existsSync(pageOf(i.href)), i.href);
    assert.ok(!TUTOR_NAV.some((i) => /Công cụ|\/tools/.test(i.label + i.href)));
  });

  it('the current page lights its item (aria-current); the Studio lights none', () => {
    assert.equal(tutorNavCurrent('home'), 'home');
    assert.equal(tutorNavCurrent('classes'), 'classes');
    assert.equal(tutorNavCurrent('battles'), 'play');
    assert.equal(tutorNavCurrent('match'), 'play');
    assert.equal(tutorNavCurrent('create'), null);
  });

  it('TutorShell renders this menu: links (keyboard), aria-current, ≥ 44 px, wraps on a 360 px phone', () => {
    const shell = src('src/components/tutor/TutorShell.tsx');
    assert.match(shell, /TUTOR_NAV\.map\(\(item\) => nav\(item\.href, item\.label, item\.id === on\)\)/);
    assert.match(shell, /<Link key=\{href\} href=\{href\} aria-current=\{on \? 'page' : undefined\}/);
    assert.match(shell, /min-h-11/);
    assert.match(shell, /focus-visible:ring-2/);
    assert.match(shell, /<nav aria-label="Trang gia sư" className="flex flex-wrap/);
    assert.ok(!shell.includes("nav('/tutor/create'"), 'the old "Tạo đấu trường" item is gone');
  });
});

describe('N2: /tutor is Bàn làm việc', () => {
  it('no redirect any more: the page renders TutorHome', () => {
    const page = src('app/tutor/page.tsx');
    assert.ok(!/redirect\(/.test(page));
    assert.match(page, /<TutorHome \/>/);
  });

  it('signed out → the sign-in page with next=/tutor, and back to /tutor afterwards', () => {
    const href = tutorSignInHref('/tutor');
    assert.equal(href, '/tutor/create?next=%2Ftutor');
    assert.equal(nextFromSearch(new URL(href, 'https://x.test').search), '/tutor');
    assert.match(src('src/components/tutor/TutorHome.tsx'), /router\.replace\(tutorSignInHref\(TUTOR_HOME\)\)/);
  });

  it('three big actions: Soạn bài mới, Giao bài, Xem kết quả (≥ 44 px)', () => {
    const home = src('src/components/tutor/TutorHome.tsx');
    assert.match(home, /href=\{TUTOR_CREATE\}[^>]*data-home-action="create">\s*Soạn bài mới/);
    assert.match(home, /href=\{TUTOR_LESSONS\}[^>]*data-home-action="assign">\s*Giao bài/);
    assert.match(home, /href=\{TUTOR_RESULTS\}[^>]*data-home-action="results">\s*Xem kết quả/);
    assert.match(home, /const big =\s*'flex min-h-14/);
  });

  it('ready: active classes, recent lessons newest first (archived left out), with the class name', async () => {
    const ds: Ds = {
      loadClasses: async () => ({ ok: true, mode: 'api', classes: [cls('a'), cls('b'), cls('old', '2026-01-01')] }),
      loadLessons: async (id) => ({ ok: true, mode: 'api', homePracticeEnabled: true, lessons: id === 'a' ? [lesson('1', 'a', '2026-12-01'), lesson('2', 'a', '2026-12-10', '2026-12-11')] : [lesson('3', 'b', '2026-12-05')] }),
    };
    const s = await loadTutorHome(ds);
    assert.equal(s.kind, 'ready');
    if (s.kind !== 'ready') return;
    assert.deepEqual(s.classes.map((c) => c.id), ['a', 'b']);
    assert.deepEqual(s.lessons.map((l) => [l.id, l.className]), [['3', 'Lớp b'], ['1', 'Lớp a']]);
    assert.equal(recentLessons(Array.from({ length: 9 }, (_, i) => lesson(String(i), 'a', `2026-12-0${i + 1}`))).length, 5);
  });

  it('empty: no class and no lesson → "Soạn bài đầu tiên"', async () => {
    const s = await loadTutorHome({ loadClasses: async () => ({ ok: true, mode: 'api', classes: [] }), loadLessons: async () => assert.fail('no class to ask') });
    assert.deepEqual(s, { kind: 'empty' });
    assert.match(src('src/components/tutor/TutorHome.tsx'), /data-home-empty[\s\S]*Soạn bài đầu tiên/);
  });

  it('error: a Vietnamese message and "Thử lại" (never a code); 401 → sign in again', async () => {
    assert.deepEqual(await loadTutorHome({ loadClasses: async () => { throw new TypeError('Failed to fetch'); }, loadLessons: async () => assert.fail() }), { kind: 'error', message: HOME_ERROR });
    assert.deepEqual(await loadTutorHome({ loadClasses: async () => ({ ok: false, mode: 'api', error: { code: 'server_unavailable', status: 500, message: 'Internal Server Error' } }), loadLessons: async () => assert.fail() }), { kind: 'error', message: HOME_ERROR });
    assert.deepEqual(await loadTutorHome({ loadClasses: async () => ({ ok: false, mode: 'api', error: { code: 'network_error', message: 'Mất kết nối, thử lại sau.' } }), loadLessons: async () => assert.fail() }), { kind: 'error', message: 'Mất kết nối, thử lại sau.' });
    assert.deepEqual(await loadTutorHome({ loadClasses: async () => ({ ok: false, mode: 'api', error: { code: 'unauthorized', status: 401, message: 'x' } }), loadLessons: async () => assert.fail() }), { kind: 'signed-out' });
    const lessonsDown: Ds = { loadClasses: async () => ({ ok: true, mode: 'api', classes: [cls('a')] }), loadLessons: async () => { throw new Error('boom'); } };
    assert.deepEqual(await loadTutorHome(lessonsDown), { kind: 'error', message: HOME_ERROR });
    const home = src('src/components/tutor/TutorHome.tsx');
    assert.match(home, /data-home-error[\s\S]*data-home-retry>\s*Thử lại/);
    assert.match(home, /data-home-retry/);
    assert.match(home, /min-h-11 rounded-lg border border-rose-300/);
  });

  it('the greeting: the sign-up name, else the email before "@"', () => {
    assert.equal(tutorGreetingName({ email: 'lan@x.test', user_metadata: { full_name: ' Cô Lan ' } }), 'Cô Lan');
    assert.equal(tutorGreetingName({ email: 'thay.minh@x.test', user_metadata: {} }), 'thay.minh');
    assert.equal(tutorGreetingName(null), 'gia sư');
  });
});

describe('N2: TutorGate says errors in Vietnamese, with "Thử lại"', () => {
  it('unknown Supabase text → plain Vietnamese; network → "Mất kết nối"; the page\'s own Vietnamese kept', () => {
    assert.equal(tutorAuthFallback('Failed to fetch'), TUTOR_AUTH_MESSAGES.offline);
    assert.equal(tutorAuthFallback('NetworkError when attempting to fetch resource.'), TUTOR_AUTH_MESSAGES.offline);
    assert.equal(tutorAuthFallback('Database error querying schema'), TUTOR_AUTH_MESSAGES.server);
    assert.equal(tutorAuthFallback(''), TUTOR_AUTH_MESSAGES.server);
    assert.equal(tutorAuthFallback('Nhập email bạn dùng để đăng nhập.'), 'Nhập email bạn dùng để đăng nhập.');
    assert.equal(tutorAuthRetry(TUTOR_AUTH_MESSAGES.offline), true);
    assert.equal(tutorAuthRetry(TUTOR_AUTH_MESSAGES.server), true);
    assert.equal(tutorAuthRetry('Email hoặc mật khẩu chưa đúng.'), false);
  });

  it('TutorGate: the fallback is used, "Thử lại" re-sends the form, a failed first look still shows the form', () => {
    const gate = src('src/components/auth/TutorGate.tsx');
    assert.match(gate, /return tutorAuthFallback\(msg\);/);
    assert.ok(!/\n  return msg;\n/.test(gate));
    assert.match(gate, /tutorAuthRetry\(error\) && \([\s\S]*onClick=\{\(\) => form\.current\?\.requestSubmit\(\)\}[\s\S]*Thử lại/);
    assert.match(gate, /\.catch\(\(\) => setReady\(true\)\)/);
  });

  it('the other sign-in links to /tutor carry next= (Phòng của lớp, Báo cáo ở nhà)', () => {
    for (const f of ['ClassRoomsView', 'HomePracticeReportView']) {
      const view = src(`src/components/flashcard/home-practice/${f}.tsx`);
      assert.match(view, /href=\{signInHref\}/, f);
      assert.ok(!/href="\/tutor"/.test(view), f);
    }
  });
});
