import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assignLessonHref, classRoomHref, homeReportHref } from '../src/components/tutor/classLinks';

// N3b (21/12/2026): the three links in a class's detail on /tutor/classes.

const ROOT = join(__dirname, '..', '..');
const ID = '3f1c2b9e-0000-4000-8000-00000000abcd';

describe('N3b: class links', () => {
  it('Giao bài and Xem kết quả: the right page, source=api, the class id', () => {
    assert.equal(assignLessonHref(ID), `/flashcard-demo/giao-bai?source=api&classId=${ID}`);
    assert.equal(homeReportHref(ID), `/flashcard-demo/bao-cao-o-nha?source=api&classId=${ID}`);
    for (const href of [assignLessonHref(ID), homeReportHref(ID)]) {
      const u = new URL(href, 'https://x.test');
      assert.equal(u.searchParams.get('source'), 'api');
      assert.equal(u.searchParams.get('classId'), ID);
    }
  });

  it('the class id is encoded: it can never add a parameter or leave the page', () => {
    const odd = 'a&source=demo#x/../?y=1 z';
    for (const href of [assignLessonHref(odd), homeReportHref(odd)]) {
      const u = new URL(href, 'https://x.test');
      assert.equal(u.searchParams.get('classId'), odd);
      assert.deepEqual(u.searchParams.getAll('source'), ['api']);
      assert.equal(u.hash, '');
      assert.equal(u.origin, 'https://x.test');
    }
  });

  it('Phòng của lớp: its real route (ClassRoomsView), real data, no class parameter (the page reads none)', () => {
    assert.equal(classRoomHref(), '/flashcard-demo/phong-cua-lop?source=api');
    assert.match(readFileSync(join(ROOT, 'app/flashcard-demo/phong-cua-lop/page.tsx'), 'utf8'), /ClassRoomsView/);
    for (const p of ['giao-bai', 'phong-cua-lop', 'bao-cao-o-nha']) assert.ok(existsSync(join(ROOT, 'app/flashcard-demo', p, 'page.tsx')), p);
  });

  it('MyClasses shows the three as links (≥ 44 px), in every class detail', () => {
    const src = readFileSync(join(ROOT, 'src/components/tutor/MyClasses.tsx'), 'utf8');
    assert.match(src, /href=\{assignLessonHref\(cls\.id\)\}[^>]*data-class-link="assign">\s*Giao bài/);
    assert.match(src, /href=\{classRoomHref\(\)\}[^>]*data-class-link="room">\s*Phòng của lớp/);
    assert.match(src, /href=\{homeReportHref\(cls\.id\)\}[^>]*data-class-link="report">\s*Xem kết quả/);
    assert.match(src, /const goLink =\s*'inline-flex min-h-11[^']*flex-wrap|const goLink =\s*'inline-flex min-h-11/);
    assert.match(src, /<nav className="flex flex-wrap gap-2"/);
  });
});
