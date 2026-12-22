import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  gateDecision,
  hasCookie,
  loginGateOn,
  normalizeGatePath,
  routeKind,
  studentSignInHref,
  type RouteKind,
} from '../src/server/loginGate';
import { studentNextPath } from '../src/components/student/studentNext';

// Cổng đăng nhập (Đạt, 23/12/2026): REQUIRE_LOGIN_GATE, off by default. Off: every path goes through,
// as before. On: guests see only the cover, the intro pages and the ways in; the rest needs a session
// of the right kind, else a redirect to the sign-in page with a safe next=.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');

// [path, kind]: every page of app/ (checked below), the API, static files, and tricky spellings.
const TABLE: [string, RouteKind][] = [
  // Public pages
  ['/', 'public'],
  ['/gioi-thieu/luyen-nghe', 'public'],
  ['/gioi-thieu/luyen-viet', 'public'],
  ['/privacy', 'public'],
  ['/terms', 'public'],
  ['/credits', 'public'],
  ['/tutor/create', 'public'],
  ['/tutor/reset-password', 'public'],
  ['/student', 'public'],
  ['/student/login', 'public'],
  ['/student/play', 'public'],
  ['/student/[id]', 'public'],
  ['/student/0f8a2c1e-battle', 'public'],
  // API (each route checks its own rights) and static files
  ['/api/session', 'public'],
  ['/api/student/login', 'public'],
  ['/api/classes/abc/pins', 'public'],
  ['/_next/static/chunks/app.js', 'public'],
  ['/_next/image', 'public'],
  ['/manifest.webmanifest', 'public'],
  ['/sw.js', 'public'],
  ['/favicon.ico', 'public'],
  ['/robots.txt', 'public'],
  ['/icon.svg', 'public'],
  ['/home/hero-ocean-poster.webp', 'public'],
  ['/characters/a/b.png', 'public'],
  ['/audio/x.mp3', 'public'],
  ['/data/dictionary/a.json', 'public'],
  ['/dev-assets/web/boat.glb', 'public'],
  // Learner: a student or a tutor session
  ['/student/me', 'learner'],
  ['/student/lessons/[lid]/play', 'learner'],
  ['/flashcard-demo', 'learner'],
  ['/flashcard-demo/bai-cua-toi', 'learner'],
  ['/flashcard-demo/phong-cua-lop', 'learner'],
  ['/flashcard-demo/dau-voi-ban', 'learner'],
  ['/flashcard-demo/luyen-nhanh', 'learner'],
  ['/flashcard-demo/review', 'learner'],
  ['/flashcard-demo/deck/[id]', 'learner'],
  ['/flashcard-demo/deck/[id]/flip', 'learner'],
  ['/flashcard-demo/deck/[id]/learn', 'learner'],
  ['/flashcard-demo/deck/[id]/match', 'learner'],
  ['/flashcard-demo/deck/[id]/practice', 'learner'],
  ['/flashcard-demo/deck/[id]/print', 'learner'],
  ['/flashcard-demo/deck/[id]/quiz', 'learner'],
  ['/flashcard-demo/deck/[id]/type', 'learner'],
  ['/flashcard-demo/edit/[id]', 'learner'],
  ['/dictionary-demo', 'learner'],
  ['/dictionary-demo/dang-bai-ky-thi', 'learner'],
  ['/ipa-demo', 'learner'],
  ['/ipa-demo/listening', 'learner'],
  ['/ipa-demo/review', 'learner'],
  ['/listening-demo', 'learner'],
  ['/writing-demo', 'learner'],
  // Tutor session
  ['/tutor', 'tutor'],
  ['/tutor/battles', 'tutor'],
  ['/tutor/classes', 'tutor'],
  ['/tutor/match', 'tutor'],
  ['/tools', 'tutor'],
  ['/flashcard-demo/giao-bai', 'tutor'],
  ['/flashcard-demo/bao-cao-o-nha', 'tutor'],
  ['/flashcard-demo/report', 'tutor'],
  ['/game-kit-demo', 'tutor'],
  ['/khong-co-trang-nay', 'tutor'],
  // Tricky spellings: dot segments, case, trailing slash, encoding, backslash, double slash
  ['/gioi-thieu/../tutor', 'tutor'],
  ['/gioi-thieu/%2e%2e/tutor/classes', 'tutor'],
  ['/gioi-thieu%2F..%2Ftutor', 'tutor'],
  ['/student/../tutor/match', 'tutor'],
  ['/student/./me', 'learner'],
  ['/api/../tutor', 'tutor'],
  ['/_next/../tools', 'tutor'],
  ['/../../tutor', 'tutor'],
  ['/TUTOR', 'tutor'],
  ['/Tutor/Classes', 'tutor'],
  ['/Student/Login', 'public'],
  ['/STUDENT/ME', 'learner'],
  ['/tutor/', 'tutor'],
  ['/tutor/create/', 'public'],
  ['/student/me/', 'learner'],
  ['//tutor', 'tutor'],
  ['/\\tutor', 'tutor'],
  ['/%74utor', 'tutor'],
  ['/tutor/create/..', 'tutor'],
  ['/tutor/./create', 'public'],
  ['/tutor.json', 'public'],
  ['/tutor/classes.json', 'tutor'],
  ['/flashcard-demo/deck/a.b', 'learner'],
  ['/student/lessons', 'tutor'],
  ['/%E0%A4%A', 'tutor'],
  ['/tutor%00', 'tutor'],
];

/** Every page folder of app/ as a route ("/student/[id]"). */
function pageRoutes(dir = join(ROOT, 'app'), base = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === 'api') continue;
      out.push(...pageRoutes(full, `${base}/${name}`));
    } else if (name === 'page.tsx') out.push(base || '/');
  }
  return out;
}

describe('cổng đăng nhập: the switch', () => {
  it('off unless REQUIRE_LOGIN_GATE is 1/true/on/yes', () => {
    for (const v of [undefined, '', '0', 'false', 'off', 'no', ' ', 'bật', '2']) assert.equal(loginGateOn(v), false, String(v));
    for (const v of ['1', 'true', 'TRUE', 'on', 'Yes', ' 1 ']) assert.equal(loginGateOn(v), true, v);
  });

  it('server only: never NEXT_PUBLIC_, written in .env.example without a value', () => {
    assert.match(src('.env.example'), /\nREQUIRE_LOGIN_GATE=\n?$/);
    assert.doesNotMatch(src('src/server/loginGate.ts') + src('proxy.ts'), /NEXT_PUBLIC_REQUIRE_LOGIN_GATE/);
    assert.match(src('proxy.ts'), /loginGateOn\(process\.env\[LOGIN_GATE_ENV\]\)/);
  });
});

describe('cổng đăng nhập: the route table', () => {
  it(`classifies ${TABLE.length} paths as the table says`, () => {
    assert.ok(TABLE.length >= 30);
    for (const [path, kind] of TABLE) assert.equal(routeKind(path), kind, path);
  });

  it('every page of app/ has a decided row in the table (a new page needs a decision)', () => {
    const rows = new Set(TABLE.map(([p]) => p));
    for (const r of pageRoutes()) assert.ok(rows.has(r), `no row for ${r}`);
  });

  it('normalises the path before deciding', () => {
    assert.equal(normalizeGatePath('/gioi-thieu/../tutor/'), '/tutor');
    assert.equal(normalizeGatePath('//A//b/./c/..'), '/a/b');
    assert.equal(normalizeGatePath('/%E0%A4%A'), null);
    assert.equal(normalizeGatePath('/../..'), '/');
  });

  it('OFF: every path goes through, signed in or not', () => {
    for (const [path] of TABLE) {
      for (const hasTutor of [false, true]) {
        for (const hasStudent of [false, true]) {
          assert.deepEqual(gateDecision({ on: false, pathname: path, search: '?x=1', hasTutor, hasStudent }), { action: 'pass' }, path);
        }
      }
    }
  });

  it('ON: public for everyone, learner for a student or a tutor, tutor only for a tutor', () => {
    for (const [path, kind] of TABLE) {
      const go = (hasTutor: boolean, hasStudent: boolean) => gateDecision({ on: true, pathname: path, search: '', hasTutor, hasStudent }).action;
      assert.equal(go(true, false), kind === 'public' || kind === 'learner' || kind === 'tutor' ? 'pass' : 'redirect', `${path} tutor`);
      assert.equal(go(false, true), kind === 'tutor' ? 'redirect' : 'pass', `${path} student`);
      assert.equal(go(false, false), kind === 'public' ? 'pass' : 'redirect', `${path} guest`);
    }
  });

  it('ON: a guest goes to the right sign-in page, with next= back to the page and its query', () => {
    const d = (pathname: string, search = '', hasStudent = false) => gateDecision({ on: true, pathname, search, hasTutor: false, hasStudent });
    assert.deepEqual(d('/tutor/classes', '?tab=pins'), { action: 'redirect', to: '/tutor/create?next=%2Ftutor%2Fclasses%3Ftab%3Dpins' });
    assert.deepEqual(d('/tools'), { action: 'redirect', to: '/tutor/create?next=%2Ftools' });
    assert.deepEqual(d('/student/me'), { action: 'redirect', to: '/student/login?next=%2Fstudent%2Fme' });
    assert.deepEqual(d('/flashcard-demo/bai-cua-toi', '?source=api'), { action: 'redirect', to: '/student/login?next=%2Fflashcard-demo%2Fbai-cua-toi%3Fsource%3Dapi' });
    assert.deepEqual(d('/tutor/match', '', true), { action: 'redirect', to: '/tutor/create?next=%2Ftutor%2Fmatch' }, 'a student on a tutor page');
  });

  it('no loop: the sign-in pages are never redirected, with any query', () => {
    for (const p of ['/tutor/create', '/student/login', '/student']) {
      for (const search of ['', '?next=%2Ftutor', '?dang-ky=1&next=%2Ftutor', '?next=%2Ftutor%2Fcreate']) {
        assert.deepEqual(gateDecision({ on: true, pathname: p, search, hasTutor: false, hasStudent: false }), { action: 'pass' }, p + search);
      }
    }
  });

  it('next= never leaves the site (open redirect)', () => {
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/\tevil', '']) {
      assert.equal(studentSignInHref(bad), '/student/login', bad);
      assert.equal(studentNextPath(bad), '/student/me', bad);
    }
    // The gate builds next= from the request path only; a path that starts with "//" is dropped, not kept.
    const d = gateDecision({ on: true, pathname: '//evil.com/x', search: '', hasTutor: false, hasStudent: false });
    assert.deepEqual(d, { action: 'redirect', to: '/tutor/create' });
    assert.equal(studentNextPath('/flashcard-demo/bai-cua-toi?source=api'), '/flashcard-demo/bai-cua-toi?source=api');
    assert.equal(studentNextPath('/tutor/classes'), '/student/me', 'a student is not sent on to a tutor page');
    assert.equal(studentNextPath('/student/login?next=%2Fx'), '/student/me', 'never back to the sign-in page');
  });

  it('reads only whether the cookie is there', () => {
    assert.equal(hasCookie('a=1; tc_student=abc.def; b=2', 'tc_student'), true);
    assert.equal(hasCookie('tc_tutor=1', 'tc_tutor'), true);
    assert.equal(hasCookie('tc_tutor=', 'tc_tutor'), false);
    assert.equal(hasCookie('xtc_tutor=1; tc_tutorx=1', 'tc_tutor'), false);
    assert.equal(hasCookie(null, 'tc_tutor'), false);
  });
});

describe('cổng đăng nhập: proxy.ts', () => {
  it('OFF (default): pages go through untouched; ON: a guest is redirected without the page, a session passes', async () => {
    const { proxy } = await import('../proxy');
    const { NextRequest } = await import('next/server');
    const mk = (path: string, cookie?: string) =>
      new NextRequest(`http://localhost:3000${path}`, { headers: { host: 'localhost:3000', 'x-forwarded-for': '198.51.100.70', ...(cookie ? { cookie } : {}) } });
    const before = process.env.REQUIRE_LOGIN_GATE;
    try {
      delete process.env.REQUIRE_LOGIN_GATE;
      for (const p of ['/tutor', '/tools', '/student/me', '/flashcard-demo/giao-bai']) {
        const r = proxy(mk(p));
        assert.equal(r.headers.get('x-middleware-next'), '1', p);
        assert.equal(r.headers.get('location'), null, p);
      }
      process.env.REQUIRE_LOGIN_GATE = '1';
      const out = proxy(mk('/tutor/classes?tab=pins'));
      assert.equal(out.status, 307);
      assert.equal(out.headers.get('location'), 'http://localhost:3000/tutor/create?next=%2Ftutor%2Fclasses%3Ftab%3Dpins');
      assert.equal(out.headers.get('cache-control'), 'private, no-store');
      assert.equal(await out.text(), '', 'no page content in the redirect');
      assert.equal(proxy(mk('/tutor/classes', 'tc_tutor=1')).headers.get('x-middleware-next'), '1');
      assert.equal(proxy(mk('/student/me', 'tc_student=sealed')).headers.get('x-middleware-next'), '1');
      assert.equal(proxy(mk('/student/me')).headers.get('location'), 'http://localhost:3000/student/login?next=%2Fstudent%2Fme');
      assert.equal(proxy(mk('/')).headers.get('x-middleware-next'), '1');
      assert.equal(proxy(mk('/student/play?code=K7Q2XM')).headers.get('x-middleware-next'), '1');
    } finally {
      if (before === undefined) delete process.env.REQUIRE_LOGIN_GATE;
      else process.env.REQUIRE_LOGIN_GATE = before;
    }
  });

  it('the API keeps its limits and is never redirected by the gate; nothing is logged', () => {
    const p = src('proxy.ts');
    assert.match(p, /if \(pathname !== '\/api' && !pathname\.startsWith\('\/api\/'\)\) return gate\(req\);/);
    assert.match(p, /matcher: \['\/api\/:path\*', /);
    assert.doesNotMatch(p + src('src/server/loginGate.ts') + src('src/client/tutorMark.ts'), /console\./);
  });

  it('the tutor marker: set from the Supabase session, holds no token, checked before going back to next=', () => {
    const mark = src('src/client/tutorMark.ts');
    assert.match(mark, /`\$\{TUTOR_MARK_COOKIE\}=1; Path=\/; Max-Age=\$\{MAX_AGE_SEC\}; SameSite=Lax\$\{secure\}`/);
    assert.match(src('src/client/supabaseBrowser.ts'), /onAuthStateChange\(\(_event, session\) => setTutorMark\(!!session\)\)/);
    assert.match(src('src/components/auth/TutorGate.tsx'), /setTutorMark\(true\);\s*if \(hasTutorMark\(\)\) router\.replace\(next\);/);
  });
});
