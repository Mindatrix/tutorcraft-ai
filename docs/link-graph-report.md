# Đồ thị liên kết (N0)

Tạo bởi `tests/link-graph.test.ts` (chạy lại: `npm test` với `LINK_GRAPH_WRITE=1`). Đọc từ mã nguồn, không chạy trang.

## Tổng

- Route trang (app/**/page.tsx): 43
- Liên kết nội bộ quét được: 166
- Đường dẫn sai: 0
- Route mồ côi (không có liên kết vào, trừ ngoại lệ): 0
- Liên kết không chắc (ghép bằng biến): 50

## Đường dẫn sai

Không có.

## Route mồ côi

Không có.

Ngoại lệ (vào từ ngoài, không cần liên kết vào): `/`, `/privacy`, `/terms`, `/credits`, `/tools`, `/tutor`, `/student/me`, `/game-kit-demo`, `/tutor/reset-password`.

## Số liên kết vào mỗi route

| Route | Liên kết vào |
|---|---|
| `/` | 8 |
| `/credits` | 1 |
| `/dictionary-demo` | 5 |
| `/dictionary-demo/dang-bai-ky-thi` | 1 |
| `/flashcard-demo` | 26 |
| `/flashcard-demo/bai-cua-toi` | 2 |
| `/flashcard-demo/bao-cao-o-nha` | 3 |
| `/flashcard-demo/dau-voi-ban` | 1 |
| `/flashcard-demo/deck/[id]` | 21 |
| `/flashcard-demo/deck/[id]/flip` | 1 |
| `/flashcard-demo/deck/[id]/learn` | 1 |
| `/flashcard-demo/deck/[id]/match` | 2 |
| `/flashcard-demo/deck/[id]/practice` | 1 |
| `/flashcard-demo/deck/[id]/print` | 1 |
| `/flashcard-demo/deck/[id]/quiz` | 1 |
| `/flashcard-demo/deck/[id]/type` | 1 |
| `/flashcard-demo/edit/[id]` | 11 |
| `/flashcard-demo/giao-bai` | 3 |
| `/flashcard-demo/luyen-nhanh` | 2 |
| `/flashcard-demo/phong-cua-lop` | 1 |
| `/flashcard-demo/report` | 2 |
| `/flashcard-demo/review` | 2 |
| `/game-kit-demo` | 0 |
| `/ipa-demo` | 6 |
| `/ipa-demo/listening` | 2 |
| `/ipa-demo/review` | 1 |
| `/listening-demo` | 1 |
| `/privacy` | 2 |
| `/student` | 7 |
| `/student/[id]` | 1 |
| `/student/lessons/[lid]/play` | 1 |
| `/student/login` | 10 |
| `/student/me` | 3 |
| `/student/play` | 2 |
| `/terms` | 1 |
| `/tools` | 2 |
| `/tutor` | 4 |
| `/tutor/battles` | 5 |
| `/tutor/classes` | 9 |
| `/tutor/create` | 8 |
| `/tutor/match` | 2 |
| `/tutor/reset-password` | 1 |
| `/writing-demo` | 1 |

## Liên kết không chắc

Đường dẫn ghép bằng biến hoặc hàm: không đoán được trang đích, không tính là lỗi.

- `next` ở `src/components/auth/TutorGate.tsx:81`
- `source.sourceUrl` ở `src/components/credits/DictionaryCreditsSection.tsx:96`
- `source.licenseUrl` ở `src/components/credits/DictionaryCreditsSection.tsx:110`
- `DERIVATIVE_LICENSE_URL` ở `src/components/credits/DictionaryCreditsSection.tsx:134`
- `buildAssignLessonHref({ deckId: deck.id` ở `src/components/flashcard/DeckDetailView.tsx:566`
- `dueSession ? dueSession.backHref : '/flashcard-demo/deck/${deck.id` ở `src/components/flashcard/FlipStudyView.tsx:586`
- `dueSession.backHref` ở `src/components/flashcard/FlipStudyView.tsx:845`
- `googleSearchUrl` ở `src/components/flashcard/ImagePickerPanel.tsx:420`
- `mistakesSession ? mistakesSession.backHref : '/flashcard-demo/deck/${deck.id` ở `src/components/flashcard/LearnView.tsx:542`
- `mistakesSession.backHref` ở `src/components/flashcard/LearnView.tsx:736`
- `buildAssignLessonHref({ deckId: deck.id` ở `src/components/flashcard/LibraryView.tsx:1772`
- `reportHref` ở `src/components/flashcard/home-practice/AssignLessonView.tsx:439`
- `signInHref` ở `src/components/flashcard/home-practice/AssignLessonView.tsx:493`
- `buildHomeReportHref(isApiMode ? classId : undefined)` ở `src/components/flashcard/home-practice/AssignLessonView.tsx:885`
- `signInHref` ở `src/components/flashcard/home-practice/ClassRoomsView.tsx:270`
- `backHomeHref` ở `src/components/flashcard/home-practice/DuelRoomView.tsx:680`
- `classRoomsHref` ở `src/components/flashcard/home-practice/DuelRoomView.tsx:697`
- `backHomeHref` ở `src/components/flashcard/home-practice/DuelRoomView.tsx:818`
- `backHomeHref` ở `src/components/flashcard/home-practice/DuelRoomView.tsx:1332`
- `backHomeHref` ở `src/components/flashcard/home-practice/DuelRoomView.tsx:1476`
- `signInHref` ở `src/components/flashcard/home-practice/HomePracticeReportView.tsx:341`
- `duelHref` ở `src/components/flashcard/home-practice/HomePracticeView.tsx:459`
- `soloPlayHref(lesson.id)!` ở `src/components/flashcard/home-practice/HomePracticeView.tsx:474`
- `buildQuickPracticeHref(lesson.id, false)` ở `src/components/flashcard/home-practice/HomePracticeView.tsx:620`
- `duelHref` ở `src/components/flashcard/home-practice/HomePracticeView.tsx:634`
- `backToHomeHref` ở `src/components/flashcard/home-practice/QuickPracticeView.tsx:227`
- `backToHomeHref` ở `src/components/flashcard/home-practice/QuickPracticeView.tsx:290`
- `backToHomeHref` ở `src/components/flashcard/home-practice/QuickPracticeView.tsx:315`
- `backToHomeHref` ở `src/components/flashcard/home-practice/QuickPracticeView.tsx:524`
- `hero.thumb` ở `src/components/games/stageKit.tsx:73`
- `navSearch(to) || '?'` ở `src/components/grammar/NavLink.tsx:11`
- `studyHref(t, 'home')` ở `src/components/landing/Landing.tsx:76`
- `studyHref(t, 'home')` ở `src/components/landing/Landing.tsx:339`
- `back.href` ở `src/components/learn/StudyBackLink.tsx:42`
- `l.href` ở `src/components/site/SiteFooter.tsx:18`
- `studyHref(t, 'student')` ở `src/components/student/StudentHome.tsx:93`
- `qr` ở `src/components/studio/ShareStep.tsx:108`
- `l.href` ở `src/components/tools/ToolsHub.tsx:18`
- `t.href` ở `src/components/tools/ToolsHub.tsx:36`
- `t.link.href` ở `src/components/tutor/HelpPanel.tsx:99`
- `assignLessonHref(cls.id)` ở `src/components/tutor/MyClasses.tsx:320`
- `classRoomHref()` ở `src/components/tutor/MyClasses.tsx:324`
- `homeReportHref(cls.id)` ở `src/components/tutor/MyClasses.tsx:327`
- `tutorSignInHref(TUTOR_HOME` ở `src/components/tutor/TutorHome.tsx:50`
- `tutorSignInHref(TUTOR_HOME` ở `src/components/tutor/TutorHome.tsx:61`
- `href` ở `src/components/tutor/TutorShell.tsx:23`
- `c.source` ở `app/credits/page.tsx:114`
- `url` ở `app/credits/page.tsx:164`
- `url` ở `app/credits/page.tsx:184`
- `mail` ở `app/privacy/page.tsx:76`
