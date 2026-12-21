import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TutorShell from '../src/components/tutor/TutorShell';
import { TUTOR_LESSONS, TUTOR_NAV, TUTOR_RESULTS, tutorNavCurrent, type TutorPage } from '../src/components/tutor/tutorNav';
import { SHELL } from '../src/components/tutor/tutorShellTone';

// The tutor frame: first the light frame PR (21/12/2026: Soạn bài, Giao bài, Kết quả), then DESIGN
// bản 2 (22/12/2026): one frame on theme tokens for every tutor page, light or dark by the switch,
// with the logo and the light/dark switch in the header.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const STUDIO = 'app/tutor/create/page.tsx';
const ASSIGN = 'src/components/flashcard/home-practice/AssignLessonView.tsx';
const REPORT = 'src/components/flashcard/home-practice/HomePracticeReportView.tsx';

const shell = (props: { current: TutorPage; tone?: 'dark' | 'light'; email?: string; signOut?: () => void }) =>
  renderToStaticMarkup(createElement(TutorShell, { title: 'Tiêu đề', kicker: 'Gia sư', ...props } as ComponentProps<typeof TutorShell>, createElement('p', null, 'Nội dung')));

/** [label, aria-current, classes] of each menu link. */
const menuOf = (html: string) => {
  const nav = html.slice(html.indexOf('<nav aria-label="Trang gia sư"'), html.indexOf('</nav>', html.indexOf('<nav aria-label="Trang gia sư"')));
  return [...nav.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((m) => ({
    label: m[2],
    current: /aria-current="page"/.test(m[1]),
    classes: (m[1].match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/),
  }));
};

describe('the tutor menu: "Giao bài" matches the page title, each page lights its item', () => {
  it('six items; "Giao bài" opens Giao bài cho lớp; Kết quả opens the report', () => {
    assert.equal(TUTOR_NAV.length, 6);
    const lessons = TUTOR_NAV.find((i) => i.id === 'lessons')!;
    assert.equal(lessons.label, 'Giao bài');
    assert.equal(lessons.href, TUTOR_LESSONS);
    assert.match(src(ASSIGN), new RegExp(`title="${lessons.label} cho lớp"`));
    assert.equal(TUTOR_NAV.find((i) => i.id === 'results')!.href, TUTOR_RESULTS);
  });

  it('Soạn bài and Giao bài light "Giao bài"; the report lights "Kết quả"; the others as before', () => {
    assert.equal(tutorNavCurrent('create'), 'lessons');
    assert.equal(tutorNavCurrent('lessons'), 'lessons');
    assert.equal(tutorNavCurrent('results'), 'results');
    assert.equal(tutorNavCurrent('home'), 'home');
    assert.equal(tutorNavCurrent('classes'), 'classes');
    assert.equal(tutorNavCurrent('battles'), 'play');
  });

  it('each of the 3 pages sits in the frame with its own item', () => {
    assert.match(src(STUDIO), /<TutorShell kicker="Soạn bài" title="Tạo trận từ bài học" email=\{email\} signOut=\{signOut\} current="create">/);
    assert.match(src(ASSIGN), /<TutorShell kicker="Gia sư" title="Giao bài cho lớp" current="lessons" wide>/);
    assert.match(src(REPORT), /<TutorShell kicker=\{`Gia sư · \$\{selectedClassName\}`\} title="Báo cáo luyện ở nhà" current="results" wide>/);
  });
});

describe('TutorShell on theme tokens', () => {
  for (const [page, label] of [['create', 'Giao bài'], ['lessons', 'Giao bài'], ['results', 'Kết quả'], ['home', 'Bàn làm việc'], ['classes', 'Lớp'], ['battles', 'Chơi trên lớp']] as const) {
    it(`${page}: all 6 items, only "${label}" current (straw behind on-straw ink), each ≥ 44 px with 16 px text`, () => {
      const menu = menuOf(shell({ current: page }));
      assert.deepEqual(menu.map((m) => m.label), TUTOR_NAV.map((i) => i.label));
      assert.deepEqual(menu.filter((m) => m.current).map((m) => m.label), [label]);
      for (const m of menu) {
        assert.ok(m.classes.includes('min-h-11') && m.classes.includes('text-base'), m.label);
        assert.ok(m.classes.includes('focus-visible:ring-tc-focus'), m.label);
        assert.equal(m.classes.includes('bg-tc-straw'), m.current, m.label);
        assert.ok(m.classes.includes(m.current ? 'text-tc-on-straw' : 'text-tc-ink'), m.label);
      }
    });
  }

  it('paper page, card header with a 1px line, marked for the theme rules; the menu wraps on a 360 px phone', () => {
    const html = shell({ current: 'lessons' });
    assert.ok(html.includes(`class="${SHELL.page}"`));
    assert.match(html, /data-tutor-shell="true"/);
    assert.ok(html.includes(`class="${SHELL.header}"`));
    assert.match(html, /<nav aria-label="Trang gia sư" class="flex flex-wrap/);
    assert.doesNotMatch(html, /tc-aurora|tc-grid|bg-slate-950|text-white/);
    assert.match(html, /data-site-footer/);
  });

  it('the logo (to Bàn làm việc), the light/dark switch and the help shield are in the header', () => {
    const html = shell({ current: 'home' });
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.match(header, /<a (?=[^>]*href="\/tutor")(?=[^>]*aria-label="TutorCraft")[^>]*>/);
    assert.match(header, /aria-label="Đổi giao diện sáng\/tối"/);
    assert.match(header, /aria-label="Trợ giúp tài khoản &amp; bảo mật"/);
  });

  it('tone is accepted but no longer changes anything (the old dark default is gone)', () => {
    assert.equal(shell({ current: 'home', tone: 'dark' }), shell({ current: 'home', tone: 'light' }));
    assert.equal(shell({ current: 'home', tone: 'dark' }), shell({ current: 'home' }));
  });

  it('Đăng xuất only when the page signs in (Studio and the TutorGate pages); Giao bài and Kết quả leave it out', () => {
    const signed = shell({ current: 'create', email: 'gia-su@test.invalid', signOut: () => {} });
    assert.match(signed, />Đăng xuất<\/button>/);
    assert.match(signed, /Đăng nhập: gia-su@test\.invalid/);
    assert.doesNotMatch(shell({ current: 'lessons' }), /Đăng xuất/);
  });
});

describe('Giao bài: the topic error waits for the tutor', () => {
  const view = src(ASSIGN);

  it('on first open: no topic error (it needs a submit or leaving the topic box)', () => {
    assert.match(view, /const \[submitAttempted, setSubmitAttempted\] = useState\(false\);/);
    assert.match(view, /const \[topicTouched, setTopicTouched\] = useState\(false\);/);
    assert.match(view, /const showTopicError = Boolean\(validation\.errors\.topicId\) && \(submitAttempted \|\| topicTouched\);/);
    assert.equal((view.match(/validation\.errors\.topicId/g) ?? []).length, 2);
    assert.match(view, /\{showTopicError && \(\s*<p role="alert" data-topic-error/);
  });

  it('pressing Giao bài with no topic shows it (the button is not disabled by an invalid form)', () => {
    assert.match(view, /if \(!validation\.ok\) \{\s*setSubmitAttempted\(true\);\s*return;\s*\}/);
    assert.doesNotMatch(view, /disabled=\{!validation\.ok/);
    assert.match(view, /<TcButton type="submit" loading=\{submitting\} loadingLabel="Đang giao bài\.\.\.">/);
  });

  it('leaving the topic box (focus goes outside it) counts as touched', () => {
    assert.match(view, /onBlur=\{\(e\) => \{\s*if \(!e\.currentTarget\.contains\(e\.relatedTarget as Node \| null\)\) setTopicTouched\(true\);/);
  });
});

describe('the 3 pages on the shared components', () => {
  it('one straw button each (Giao bài; Tải .csv); every list has its 3 states', () => {
    const primaries = (f: string) => [...src(f).matchAll(/<TcButton\b[^>]*>/g)].filter((m) => !/variant=/.test(m[0])).length;
    assert.equal(primaries(ASSIGN), 1);
    assert.equal(primaries(REPORT), 1);
    for (const f of [ASSIGN, REPORT]) {
      const v = src(f);
      for (const kind of ['loading', 'error', 'empty']) assert.match(v, new RegExp(`<TcListState\\s+kind="${kind}"`), `${f} ${kind}`);
      assert.match(v, /retryLabel="Thử lại"/);
    }
    assert.match(src(ASSIGN), /<TcTextInput\s+id="assign-lesson-title"/);
    assert.match(src(ASSIGN), /<TcCard as="section" aria-labelledby="assign-lesson-form-heading">/);
  });

  it('nothing lost: deck, class and game pickers, own topics, Lưu trữ, Tải .csv, class picker and sorting', () => {
    const a = src(ASSIGN);
    for (const id of ['assign-source-deck', 'assign-class-select', 'assign-game-select', 'assign-field-minutes', 'assign-chess-minutes', 'assign-chess-level']) assert.match(a, new RegExp(`id="${id}"`));
    assert.match(a, /onCreateCustomTopic=/);
    assert.match(a, /<span>Lưu trữ<\/span>/);
    assert.match(a, /<span>Khôi phục<\/span>/);
    const r = src(REPORT);
    assert.match(r, /onClick=\{handleDownloadCsv\}/);
    assert.match(r, /<span>Tải \.csv<\/span>/);
    assert.match(r, /id="report-class-select"/);
    assert.match(r, /id="home-report-sort-select"/);
    assert.match(r, /setSortDir\(\(d\) => \(d === 'asc' \? 'desc' : 'asc'\)\)/);
    const s = src(STUDIO);
    assert.match(s, /<LessonStep/);
    assert.match(s, /<PreviewStep/);
    assert.match(s, /<ShareStep/);
    assert.match(s, /href="\/tutor\/battles"/);
  });

  it('no thick side stripe, shadow, gradient or straw text in the frame and the 3 pages', () => {
    const banned = /border-l-4|shadow|gradient|\btext-(?:tc-)?straw\b/;
    for (const f of [STUDIO, ASSIGN, REPORT, 'src/components/tutor/tutorNav.ts', 'src/components/tutor/TutorShell.tsx', 'src/components/tutor/tutorShellTone.ts']) {
      assert.doesNotMatch(src(f), banned, f);
    }
  });
});
