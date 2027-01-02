import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSIGNED_LESSONS_HREF } from '../src/components/student/StudentMe';

// N4b (21/12/2026): "Của em" (/student/me) opens the lessons the tutor gave (Anti 1's page) with the
// class sign-in: ?source=api reads /api/student/lessons, which reads the student's cookie.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');

describe('N4b: "Xem bài được giao" on /student/me', () => {
  it('goes to /flashcard-demo/bai-cua-toi with real data (source=api); the route exists', () => {
    const u = new URL(ASSIGNED_LESSONS_HREF, 'https://x.test');
    assert.equal(u.pathname, '/flashcard-demo/bai-cua-toi');
    assert.equal(u.searchParams.get('source'), 'api');
    assert.ok(existsSync(join(ROOT, 'app/flashcard-demo/bai-cua-toi/page.tsx')));
  });

  it('that page reads the student\'s own sign-in (cookie), not a tutor token', () => {
    assert.match(src('app/flashcard-demo/bai-cua-toi/page.tsx'), /HomePracticeView/);
    const ds = src('src/components/flashcard/home-practice/data-source.ts');
    assert.match(ds, /\/api\/student\/lessons`, \{\s*method: 'GET',\s*credentials: 'same-origin'/);
    assert.match(src('src/server/lessonRoutes.ts'), /readCookie\(req\.headers\.get\('cookie'\), COOKIE_NAME\)/);
  });

  it('a big button (≥ 44 px, 16 px), the guide line ends with the next step; no border-l-4 left there', () => {
    const me = src('src/components/student/StudentMe.tsx');
    assert.match(me, /<Link href=\{ASSIGNED_LESSONS_HREF\} className=\{tcButtonClasses\(\{ size: 'student', variant: pinOpen \? 'secondary' : 'primary' \}\)\} data-me-lessons>\s*Xem bài được giao/);
    assert.match(me, /Bấm nút dưới đây để xem và luyện tiếp\./);
    assert.ok(!me.includes('sẽ hiện ở đây'));
    assert.ok(!me.includes('border-l-4 border-slate-500'));
  });
});
