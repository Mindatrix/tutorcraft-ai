import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAY_CHOICES } from '../src/config/playChoices';
import { isGameOn } from '../src/config/gameFlags';
import { TOOL_CARDS } from '../src/components/tools/toolsList';
import { STUDENT_STUDY_IDS, studentGames, studentGamesLine, studentStudyHref, studentStudyTools } from '../src/components/student/studentHomeData';
import { HOME_RECENT_LIMIT, HOME_RESULTS_ERROR, homeStats, loadTutorHomeResults, weekStart } from '../src/components/tutor/tutorHomeData';
import { TUTOR_CREATE } from '../src/components/tutor/tutorNav';

// Đạt, 22/12/2026: Góc học sinh shows every game of the catalog ("Sắp có" while switched off) and
// six self-study tools; Bàn làm việc shows numbers read from the class results that already exist.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const STUDENT = src('src/components/student/StudentHome.tsx');
const TUTOR = src('src/components/tutor/TutorHome.tsx');
const pageOf = (href: string) => join(ROOT, 'app', href.split('?')[0].replace(/^\//, ''), 'page.tsx');

describe('Góc học sinh: Chơi thử has every game of the catalog', () => {
  it('each game of PLAY_CHOICES, in order, with its catalog name and icon and its flag', () => {
    const games = studentGames();
    const catalog = PLAY_CHOICES.filter((c) => c.game);
    assert.equal(games.length, 9);
    assert.deepEqual(games.map((g) => g.id), catalog.map((c) => c.id));
    assert.deepEqual(games.map((g) => [g.name, g.icon]), catalog.map((c) => [c.name, c.icon]));
    for (const g of games) assert.equal(g.on, isGameOn(g.game), g.id);
    assert.equal(studentGamesLine(games), `9 trò chơi, ${games.filter((g) => g.on).length} chơi thử được ngay`);
  });

  it('the page lists on-games as radio buttons and off-games as "Sắp có" cards that cannot be picked', () => {
    assert.match(STUDENT, /studentGames\(\)/);
    assert.match(STUDENT, /allGames\.filter\(\(g\) => g\.on\)/);
    assert.match(STUDENT, /allGames\.filter\(\(g\) => !g\.on\)/);
    assert.match(STUDENT, /\{games\.map\(\(g\) => \(\s*<button[\s\S]*?role="radio"[\s\S]*?onClick=\{\(\) => setGame\(g\.game\)\}/);
    const from = STUDENT.indexOf('{soon.map(');
    const soon = STUDENT.slice(from, STUDENT.indexOf('</ul>', from));
    assert.ok(from > 0);
    assert.match(soon, /<li[^>]*data-soon="true"[^>]*border-dashed/);
    assert.match(soon, />Sắp có</);
    assert.match(soon, /STUDENT_SOON_NOTE/);
    assert.doesNotMatch(soon, /<button|onClick|href=|role="radio"/);
    // Faded art only: the text keeps full contrast (tc-ink / tc-ash).
    assert.match(soon, /opacity-60/);
    assert.doesNotMatch(soon, /<li[^>]*opacity/);
    assert.match(STUDENT, /studentGamesLine\(allGames\)/);
    // The demo flow is unchanged.
    assert.match(STUDENT, /demoBattleId\(game\)/);
    assert.match(STUDENT, /isGameOn\(saved\?\.game\)/);
  });
});

describe('Góc học sinh: Tự học has the six tools', () => {
  it('Flashcard, Từ điển, IPA, Ngữ pháp, Luyện nghe, Luyện viết at the same paths as ToolsHub', () => {
    const tools = studentStudyTools();
    assert.deepEqual(tools.map((t) => t.id), [...STUDENT_STUDY_IDS]);
    assert.deepEqual(tools.map((t) => t.title), ['Flashcard', 'Từ điển Anh – Việt', 'Bảng âm IPA', 'Ngữ pháp', 'Luyện nghe', 'Luyện viết']);
    for (const t of tools) {
      const card = TOOL_CARDS.find((c) => c.id === t.id);
      if (card) assert.equal(t.href, card.href, t.id);
      assert.ok(existsSync(pageOf(t.href)), `${t.href} is a real page`);
      assert.ok(t.icon && t.blurb, t.id);
    }
    assert.equal(tools.find((t) => t.id === 'flashcard')!.href, '/flashcard-demo');
    assert.equal(studentStudyHref('/ipa-demo'), '/ipa-demo?from=student');
    assert.equal(studentStudyHref('/dictionary-demo?tab=ngu-phap'), '/dictionary-demo?tab=ngu-phap&from=student');
  });

  it('three columns on a computer, one on a phone', () => {
    assert.match(STUDENT, /<ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-1">\s*\{tools\.map/);
    assert.match(STUDENT, /href=\{studentStudyHref\(t\.href\)\}/);
  });
});

describe('Bàn làm việc: actions and links go to real pages', () => {
  it('"Soạn bài mới" (straw) goes to the Studio; Tạo lớp, Mở sảnh chơi go to pages that exist', () => {
    assert.equal(TUTOR_CREATE, '/tutor/create');
    assert.ok(existsSync(pageOf(TUTOR_CREATE)));
    assert.match(TUTOR, /href=\{TUTOR_CREATE\} className=\{tcButtonClasses\(\)\} data-home-action="create">\s*Soạn bài mới/);
    assert.match(TUTOR, /const TUTOR_CLASSES = '\/tutor\/classes';/);
    assert.match(TUTOR, /const TUTOR_PLAY = '\/tutor\/battles';/);
    for (const p of ['/tutor/classes', '/tutor/battles']) assert.ok(existsSync(pageOf(p)), p);
    assert.match(TUTOR, /href=\{TUTOR_PLAY\} className=\{tcButtonClasses\(\{ variant: 'secondary' \}\)\} data-home-action="play">\s*Mở sảnh chơi/);
  });

  it('a new tutor: one primary "Tạo lớp đầu tiên", then "Soạn bài đầu tiên"', () => {
    const empty = TUTOR.slice(TUTOR.indexOf('data-home-empty'));
    assert.match(empty, /href=\{TUTOR_CLASSES\} className=\{tcButtonClasses\(\)\} data-home-first="class">\s*Tạo lớp đầu tiên[\s\S]*?href=\{TUTOR_CREATE\} className=\{tcButtonClasses\(\{ variant: 'secondary' \}\)\} data-home-first="lesson">\s*Soạn bài đầu tiên/);
  });

  it('the results blocks have loading, error with "Thử lại" and empty with a next step', () => {
    const fn = TUTOR.slice(TUTOR.indexOf('function HomeResults('));
    assert.match(fn, /<TcListState kind="loading"/);
    assert.match(fn, /<TcListState kind="error"[^>]*onRetry=\{onRetry\}/);
    assert.match(fn, /<TcListState\s+kind="empty"[\s\S]*?action=/);
    assert.match(TUTOR, /data-home-stats className="[^"]*bg-tc-sea-surface/);
    assert.doesNotMatch(TUTOR, /#[0-9a-fA-F]{3,6}\b|shadow-|gradient/);
  });
});

describe('Bàn làm việc: numbers only from data that exists', () => {
  const lesson = (id: string, words: { id: string; en: string; vi: string }[]) => ({ id, classId: 'a', title: id, topicId: 't', topicName: 't', words, gameId: 'practice', taughtAt: '2026-12-01T00:00:00Z', settings: {} });
  const prog = (lessonId: string, at: string | null, wrong: string[] = []) => ({ lessonId, attempts: at ? [{ at, correct: 3, total: 5 }] : [], wrongWordIds: wrong, lastPracticedAt: at, completed: !!at });
  const now = new Date(2026, 11, 23, 10); // Wednesday 23/12/2026
  const ok = (students: { id: string; label: string }[], progressByStudent: Record<string, Record<string, ReturnType<typeof prog>>>) => ({
    ok: true as const,
    mode: 'api' as const,
    homePracticeEnabled: true,
    students,
    lessons: [lesson('L1', [{ id: 'w1', en: 'apple', vi: 'quả táo' }, { id: 'w2', en: 'pear', vi: 'quả lê' }])],
    progressByStudent,
  });

  it('the week starts on Monday 00:00', () => {
    const m = weekStart(now);
    assert.equal(m.getDay(), 1);
    assert.equal(m.getDate(), 21);
    assert.equal(m.getHours(), 0);
    assert.equal(weekStart(new Date(2026, 11, 27, 22)).getDate(), 21, 'a Sunday belongs to the week before it');
  });

  it('who has not practised this week, the word most got wrong, the newest results (at most 3)', () => {
    const iso = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
    const stats = homeStats(
      [
        { className: 'Lớp A', result: ok([{ id: 's1', label: 'An' }, { id: 's2', label: 'Bình' }, { id: 's3', label: 'Chi' }], { s1: { L1: prog('L1', iso(22), ['w1', 'w2']) }, s2: { L1: prog('L1', iso(18), ['w1']) }, s3: {} }) },
        { className: 'Lớp B', result: ok([{ id: 's4', label: 'Dũng' }, { id: 's5', label: 'Em' }], { s4: { L1: prog('L1', iso(23, 8), ['w1']) }, s5: { L1: prog('L1', iso(21, 7)) } }) },
      ],
      now,
    );
    assert.equal(stats.students, 5);
    assert.equal(stats.notThisWeek, 2, 'Bình (last week) and Chi (never)');
    assert.deepEqual(stats.weakWord, { en: 'apple', vi: 'quả táo', studentCount: 3 });
    assert.equal(stats.recent.length, HOME_RECENT_LIMIT);
    assert.deepEqual(stats.recent.map((r) => [r.label, r.className]), [['Dũng', 'Lớp B'], ['An', 'Lớp A'], ['Em', 'Lớp B']]);
  });

  it('no student, no wrong word: the numbers are null (their cards are hidden), never 0 made up', () => {
    const stats = homeStats([{ className: 'Lớp A', result: ok([], {}) }], now);
    assert.deepEqual(stats, { students: 0, notThisWeek: null, weakWord: null, recent: [] });
  });

  it('a failed class → the error with "Thử lại"; 401 → sign in again', async () => {
    const cls = [{ id: 'a', name: 'Lớp A' }];
    assert.deepEqual(await loadTutorHomeResults({ loadResults: async () => { throw new Error('boom'); } }, cls, now), { kind: 'error', message: HOME_RESULTS_ERROR });
    assert.deepEqual(await loadTutorHomeResults({ loadResults: async () => ({ ok: false, mode: 'api', error: { code: 'unauthorized', status: 401, message: 'x' } }) }, cls, now), { kind: 'signed-out' });
    const r = await loadTutorHomeResults({ loadResults: async () => ok([{ id: 's1', label: 'An' }], {}) }, cls, now);
    assert.equal(r.kind, 'ready');
  });
});
