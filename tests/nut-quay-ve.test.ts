import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { STUDY_BACK, withFrom } from '../src/config/studyTools';
import { homeNavItems, homeTools } from '../src/components/home/homeData';
import { reportBack, reportHref, validReportDeckId } from '../src/components/flashcard/reportLinks';
import { STUDENT_HOME_LABEL } from '../src/components/games/kit/fight/FlowOverlays';

// Nút quay về (Đạt, 02/01/2027): nine places where a student or tutor had no way back, or a wrong
// one. Chơi một mình (autostart.leaveLabel) is unchanged: the *-bat-co tests still lock it.

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const BATTLE = read('src/components/BattleArena.tsx');
const KIT = read('src/components/games/kit/fight/FlowOverlays.tsx');
const CHESS = read('src/components/games/chess/ChessServerMatch.tsx');
const HOME = read('src/components/student/StudentHome.tsx');

describe('1. the full result (code, link, class match, flagged, no final yet)', () => {
  it('the old button stays for Chơi một mình and a second one shows in every other case', () => {
    assert.match(BATTLE, /\{autostart\?\.leaveLabel && \(\s*<button onClick=\{leave\} className="tc-sticker w-full max-w-sm mx-auto !bg-white" data-solo-back>/);
    assert.match(BATTLE, /\{!autostart\?\.leaveLabel && \(\s*<button onClick=\{leave\} className="tc-sticker[^"]*min-h-12[^"]*" data-result-back>\s*\{STUDENT_HOME_LABEL\}/);
    assert.equal(STUDENT_HOME_LABEL, 'Về Góc học sinh');
  });
  it('the button sits outside the score, flagged and class blocks (shown without final)', () => {
    const result = BATTLE.slice(BATTLE.indexOf("{phase === 'result' && ("), BATTLE.indexOf('function Ring('));
    const back = result.indexOf('data-result-back');
    assert.ok(back > result.indexOf('{final && showRetry('), 'after "Chơi lại", at the card level');
    assert.ok(!/\{final &&[^\n]*\n[^\n]*data-result-back/.test(result));
  });
});

describe('2. the first result card of each game has a way out', () => {
  const cards: [string, string][] = [
    ['kayak/KayakScreens.tsx', 'KayakResult'],
    ['climb/ClimbScreens.tsx', 'ClimbResult'],
    ['tug/TugScreens.tsx', 'TugResult'],
    ['fishing/FishingScreens.tsx', 'FishingResult'],
    ['raid/BossScreens.tsx', 'BossResult'],
    ['arena/ArenaScreens.tsx', 'ArenaResultCard'],
    ['banhmi/BanhMiScreens.tsx', 'BanhMiResultCard'],
    ['chiemo/FieldClaimScreens.tsx', 'FieldClaimResultCard'],
  ];
  it('the kit has one text button, 48 px', () => {
    assert.match(KIT, /export function ResultExitLink[\s\S]*?min-h-12[\s\S]*?data-result-exit/);
  });
  for (const [file, name] of cards) {
    it(`${name}: onExit draws the text button, "Xem chi tiết" and "Chơi lại" unchanged`, () => {
      const src = read(`src/components/games/${file}`);
      assert.match(src, /onExit\?: \(\) => void;/);
      assert.match(src, /<ResultExitLink onClick=\{p\.onExit\} \/>/);
      assert.match(src, /onAgain=\{p\.onAgain\}/);
      assert.match(BATTLE, new RegExp(`<${name}\\n[\\s\\S]*?onDetails=\\{\\(\\) => setKitCard\\(false\\)\\}`));
    });
  }
  it('BattleArena gives every card onExit; the solo games only when not played alone', () => {
    assert.equal((BATTLE.match(/onExit=\{leave\}/g) ?? []).length, 5);
    assert.equal((BATTLE.match(/onExit=\{autostart\?\.leaveLabel \? undefined : leave\}/g) ?? []).length, 3);
  });
});

describe('3. the class waiting room', () => {
  it('"Về Góc học sinh" next to "Đổi người", only leaving (no switchStudent)', () => {
    const lobby = read('src/components/classroom/ClassLobby.tsx');
    assert.match(lobby, /Đổi người\s*<\/button>\s*\{onLeave && \(\s*<button type="button" onClick=\{onLeave\} className="min-h-12[^"]*" data-lobby-back>\s*Về Góc học sinh/);
    assert.match(BATTLE, /void switchStudent\(token\);\s*\}\}\s*onLeave=\{leave\}\s*\/>/);
    assert.match(BATTLE, /const leave = \(\) => \(autostart\?\.onLeave \? autostart\.onLeave\(\) : router\.push\('\/student'\)\);/);
  });
});

describe('4. chess by code or link', () => {
  it('the intro and the top bar have "Về Góc học sinh"; playing asks first in a fixed LeaveDialog', () => {
    assert.match(CHESS, /<ChessIntro [^\n]*onBack=\{toStudent\} \/>/);
    assert.match(CHESS, /data-chess-intro-back>\s*\{STUDENT_HOME_LABEL\}/);
    assert.match(CHESS, /onClick=\{\(\) => \(stage === 'playing' && !c\.end \? setAskLeave\(true\) : toStudent\(\)\)\}/);
    assert.match(CHESS, /<div className="fixed inset-0 z-\[60\]" data-chess-leave-dialog>\s*<LeaveDialog /);
  });
  it('the result links to /student as "Về Góc học sinh", no more "Về trang chủ"', () => {
    assert.match(CHESS, /<Link href="\/student" className="[^"]*min-h-12[^"]*" data-chess-result-back>\s*\{STUDENT_HOME_LABEL\}/);
    assert.ok(!CHESS.includes('Về trang chủ'));
  });
});

describe('5. an ordinary test (not a full-screen game)', () => {
  it('the words of the dialog (the token stays on this device: "trên máy này")', () => {
    assert.match(BATTLE, /export const QUIZ_LEAVE_TITLE = 'Dừng làm bài\?';/);
    assert.match(BATTLE, /export const QUIZ_LEAVE_BODY = 'Câu đã trả lời vẫn được giữ\. Em có thể vào lại trên máy này để làm tiếp khi phiên còn hiệu lực\.';/);
  });
  it('the top bar button never on a full-screen game nor beside the old mode HUD; start screen too', () => {
    assert.match(BATTLE, /const quizLeaveShown = phase === 'playing' && !fullScreen && !modeHud;/);
    assert.match(BATTLE, /\{quizLeaveShown && \(\s*<button type="button" onClick=\{\(\) => setAskLeave\(true\)\}[^>]*min-h-12[^>]*data-quiz-leave>/);
    assert.match(BATTLE, /<div className="fixed inset-0 z-\[60\] m-0 text-white" data-quiz-leave-dialog>\s*<LeaveDialog title=\{QUIZ_LEAVE_TITLE\} body=\{QUIZ_LEAVE_BODY\}[\s\S]*?onLeave=\{leave\} \/>/);
    assert.match(BATTLE, /<button type="button" onClick=\{leave\} className=\{`[^`]*min-h-12[^`]*`\} data-lobby-leave>/);
  });
});

describe('6. Chơi thử', () => {
  it('the full result has the way back (autostart without leaveLabel → onLeave)', () => {
    assert.match(HOME, /onLeave: \(\) => setStarted\(null\)/);
    assert.match(BATTLE, /\{!autostart\?\.leaveLabel && \(/);
  });
  it('chess tried reads "Về Góc học sinh"; CHESS_LEAVE_LABEL of Chơi một mình unchanged', () => {
    assert.match(HOME, /\.\.\.\(started\.chess \? \{ leaveLabel: STUDENT_HOME_LABEL \} : \{\}\)/);
    assert.match(CHESS, /export const CHESS_LEAVE_LABEL = 'Về Bài của tôi';/);
  });
});

describe('7. the back button of the study tools', () => {
  it('a third start: /tools, "Trang công cụ"', () => {
    assert.deepEqual(STUDY_BACK.tools, { href: '/tools', label: 'Trang công cụ' });
  });
  it('withFrom keeps ?tab=ngu-phap and never doubles from', () => {
    assert.equal(withFrom('/dictionary-demo?tab=ngu-phap', 'home'), '/dictionary-demo?tab=ngu-phap&from=home');
    assert.equal(withFrom('/ipa-demo', 'tools'), '/ipa-demo?from=tools');
    assert.equal(withFrom('/ipa-demo?from=student', 'home'), '/ipa-demo?from=student');
  });
  it('Trang chủ: cards, menu Công cụ, Flashcard and the two intro pages carry from=home', () => {
    for (const t of homeTools()) {
      if (t.href.startsWith('/gioi-thieu/')) continue;
      assert.match(t.href, /[?&]from=home$/, t.id);
    }
    const nav = homeNavItems(false);
    const menu = nav.find((i) => i.kind === 'menu');
    assert.ok(menu && menu.kind === 'menu');
    for (const i of menu.items) if (!i.href.startsWith('/gioi-thieu/')) assert.match(i.href, /from=home/);
    const fc = nav.find((i) => i.id === 'flashcard');
    assert.ok(fc && fc.kind === 'link' && fc.href === '/flashcard-demo?from=home');
    assert.match(read('app/gioi-thieu/luyen-nghe/page.tsx'), /primaryHref: '\/listening-demo\?from=home'/);
    assert.match(read('app/gioi-thieu/luyen-viet/page.tsx'), /primaryHref: '\/writing-demo\?from=home'/);
  });
  it('/tools carries from=tools, not on "Bài được giao"', () => {
    assert.match(read('src/components/tools/ToolsHub.tsx'), /href=\{t\.id === 'assigned' \? t\.href : withFrom\(t\.href, 'tools'\)\}/);
  });
  it('a signed-in student never gets the way to /tools', () => {
    const link = read('src/components/learn/StudyBackLink.tsx');
    assert.match(link, /return from === 'tools' && studentSignedIn \? 'student' : from;/);
    assert.match(link, /const from = studyBackFrom\(origin, student !== false\);/);
    assert.match(link, /fetch\('\/api\/student\/me'/);
    assert.match(link, /if \(waiting\) return /);
  });
});

describe('8. Bài của tôi, StudentHome, Phòng của lớp', () => {
  it('Bài của tôi (API): back to /student/me "Của em", a Thư viện link stays; sample data keeps Thư viện', () => {
    const v = read('src/components/flashcard/home-practice/HomePracticeView.tsx');
    assert.match(v, /href=\{isApiMode \? '\/student\/me' : '\/flashcard-demo'\}/);
    assert.match(v, /\{isApiMode \? 'Của em' : 'Thư viện'\}/);
    assert.match(v, /\{isApiMode && \(\s*<Link href="\/flashcard-demo"[^>]*min-h-12[^>]*data-practice-library>/);
  });
  it('StudentHome: signed in → "Của em" to /student/me; else the login line as before', () => {
    assert.match(HOME, /fetch\('\/api\/student\/me', \{ cache: 'no-store' \}\)/);
    assert.match(HOME, /\{signedIn \? \([\s\S]*?href="\/student\/me"[\s\S]*?Của em[\s\S]*?\) : \([\s\S]*?Có mã lớp và PIN\?[\s\S]*?Đăng nhập lớp/);
  });
  it('Phòng của lớp: "Lớp của tôi" to /tutor/classes, the two old buttons kept', () => {
    const v = read('src/components/flashcard/home-practice/ClassRoomsView.tsx');
    assert.match(v, /Về Bàn làm việc/);
    assert.match(v, /<span>Thư viện<\/span>/);
    assert.match(v, /href="\/tutor\/classes"[^>]*\n?[^>]*data-rooms-classes\s*>\s*<span>Lớp của tôi<\/span>/);
  });
});

describe('9. Báo cáo luyện tập and the error pages', () => {
  it('the report goes back to its deck ("Bộ thẻ") when valid, else Thư viện', () => {
    assert.deepEqual(reportBack('deck-nature'), { href: '/flashcard-demo/deck/deck-nature', label: 'Bộ thẻ' });
    assert.deepEqual(reportBack(null), { href: '/flashcard-demo', label: 'Thư viện' });
    assert.deepEqual(reportBack('../tutor'), { href: '/flashcard-demo', label: 'Thư viện' });
    assert.equal(validReportDeckId('https://x.y'), null);
    assert.equal(reportHref('deck-nature'), '/flashcard-demo/report?deck=deck-nature');
    for (const f of ['DeckDetailView', 'PracticeView']) assert.match(read(`src/components/flashcard/${f}.tsx`), /href=\{reportHref\(deckId\)\}/);
  });
  it('not-found, error and global-error: the words and the buttons, no technical detail', () => {
    for (const f of ['app/not-found.tsx', 'app/error.tsx', 'app/global-error.tsx']) assert.ok(existsSync(join(root, f)), f);
    const nf = read('app/not-found.tsx');
    assert.match(nf, /Không tìm thấy trang này/);
    assert.match(nf, /href="\/"[^>]*>\s*Về trang chủ/);
    assert.match(nf, /href="\/student"[^>]*>\s*Góc học sinh/);
    for (const f of ['app/error.tsx', 'app/global-error.tsx']) {
      const e = read(f);
      assert.match(e, /^'use client';/);
      assert.match(e, /Trang bị lỗi/);
      assert.match(e, /onClick=\{\(\) => retry\(\)\}[^>]*>\s*Thử lại/);
      assert.match(e, /href="\/"[^>]*>\s*Về trang chủ/);
      assert.ok(!/error\.(message|digest|stack)/.test(e), `${f} shows no details`);
    }
    assert.match(read('app/global-error.tsx'), /<html lang="vi">\s*<body>/);
  });
});
