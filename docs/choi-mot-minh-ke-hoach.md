# Kế hoạch "Chơi một mình từ Bài"

Trạng thái: **ĐÃ DUYỆT 19/12**, kể cả Q3 (trận ẩn của Bài) và Q15. Chỉ là tài liệu, chưa có mã.

**Vì sao cần:** hiện không có đường nào đưa học sinh từ một Bài (lesson) vào trận chạy trên máy chủ (`sessionService`), cho bất kỳ game nào. Quán Bánh Mì, Cắm Cờ Đồng Làng (Chiếm Ô) và Võ Đài một người chỉ vào được qua `?thu-...=1` và trận lớp. Nếu bật cờ bây giờ, Giao bài sẽ cho gia sư chọn những game mà học sinh không có chỗ chơi. **Kế hoạch này là điều kiện để bật cờ các game một người.**

Mục lục: Quyết định đã duyệt · (a) Hiện trạng · Điểm đã kiểm · (b) Thiết kế · (c) Ghi kết quả · (d) Ván bỏ dở · (e) Cờ game · (f) Câu hỏi · (g) Chia PR · (h) Rủi ro

---

## Quyết định đã duyệt (19/12)

- **Q1 (ĐỔI):** các PR S1–S4 chỉ làm nút "Chơi một mình" cho **3 game mới**: Võ Đài vs Bạn Máy, Quán Bánh Mì, Cắm Cờ Đồng Làng. **Không đụng 5 game cũ.** 5 game cũ để một PR nhỏ riêng về sau.
- **Q2–Q14:** theo khuyến nghị trong bảng (f).
- **Q6 + Q7:** S1 được tạo **đúng một file migration**, gồm `source='solo'` và cột `session_id`. Migration **chỉ thêm**, không làm hỏng mã cũ. **Đạt tự chạy SQL trên Supabase thật trước khi merge S1** (agent không chạy SQL).
- **Q3 (ĐỔI, ĐÃ DUYỆT 19/12):** **trận ẩn của Bài**. Mỗi phiên bản Bài có một dòng `battles` thật, không gắn gia sư (`tutor_id` trống), không có mã (`code` trống). Lý do bỏ trận ảo `lesson:…`: xem Điểm đã kiểm (d).
- **Q15 (ĐÃ DUYỆT 19/12):** bản đầu để trận ẩn tích lại, dọn sau bằng một việc riêng.
- **Migration:** cả kế hoạch chỉ có **đúng một file migration**, cho `lesson_attempts` (`source='solo'` + cột `session_id`). Trận ẩn **không** có migration (điều kiện S1-0 bên dưới).

---

## (a) Hiện trạng (đã khảo sát, chỉ đọc)

### Các đường vào trận hiện có

| Đường vào | Ai dùng | Chạy ở đâu | Game | Ghi kết quả |
|---|---|---|---|---|
| **Luyện nhanh** (Bài của tôi) | Học sinh đăng nhập bằng mã lớp + PIN | Trên máy em (thẻ ghi nhớ) | Không phải game: lật thẻ | Máy em tự báo `correct/total` → `POST /api/student/lessons/[lid]/attempts` → `lesson_attempts` với `source='home'` |
| **Đấu với bạn** (Bài của tôi) | Học sinh đăng nhập | Phòng 1-1 S2 (`roomService`), máy chủ chấm | `tug_of_war`, `kayak_rush`, `word_arena` (khi cờ bật) | `roomRoutes` → `lesson_attempts` với `source='room'`, cột `room_id` |
| **Trận lớp** (gia sư mở, học sinh vào bằng mã) | Gia sư + cả lớp | `matchService` + `sessionService` | Mọi game đã bật; Chiếm Ô trả 409 `chiem-o-no-class` | `battle_results` (theo `battle_id`, `class_code`) + `weak_knowledge_matrix` |
| **Chơi thử** `?thu-vo-dai=1`, `?thu-banh-mi=1`, `?thu-chiem-o=1` | Ai có đường dẫn | `sessionService`, có dấu thử trong nhật ký | Game còn tắt cờ | Theo trận đang mở |

**Không có** dòng nào "Bài → phiên `sessionService` chơi một mình". Ở "Bài của tôi" đã có sẵn khung nút thứ ba **"Chơi game (đấu máy)"** nhưng chưa chạy (chỉ là `<button>` giữ chỗ).

### File và hàm chính

- `src/components/flashcard/home-practice/HomePracticeView.tsx`: trang "Bài của tôi". Mỗi bài có 3 nút: Luyện nhanh, Đấu với bạn (`buildDuelRoomHref`), Chơi game (đấu máy) (giữ khung).
- `src/components/flashcard/home-practice/room-types.ts`: `normalizeDuelGameId`, `buildDuelRoomHref`. Chỉ phục vụ phòng 1-1.
- `src/server/lessonRoutes.ts`: `studentLessonRoutes`. Có kiểm bài thuộc lớp, bài lưu trữ (409), luyện ở nhà tắt (403), giới hạn 30 lần/giờ/bài.
- `src/server/lessons.ts`: `LESSON_GAME_ALIASES`, `lessonGames()`, `validateAttemptInput`.
- `src/server/lessonStore.ts`, `lessonStoreDb.ts`: `recordAttempt`. `SOURCES` đọc lại; nguồn lạ bị đọc thành `'home'`.
- `src/server/battles.ts`: `LoadedBattle`, `loadBattle`, `loadBattleCached`, `saveBattle`, `publicBattle`.
- `src/server/sessions.ts`: dựng `sessionService` thật; `storeFor` (kho phiên DB); `persistResult` ghi `battle_results` + `weak_knowledge_matrix`.
- `src/server/sessionService.ts`: `start({ battleId, account })`, `finalize`, `retryPending`.
- `src/engine/roomQuiz.ts` (`quizQuestions`, `roomQuizCount`, `wrongWordIdsOf`) và `src/server/roomQuestions.ts`: dựng câu trắc nghiệm từ từ vựng của Bài.

### Ràng buộc dữ liệu đã kiểm

- `battle_results.battle_id`: `uuid not null references battles(id)`.
- `battle_sessions.battle_id`: `uuid not null references battles(id)` (`supabase/schema.sql`, dòng 69).
- `lesson_attempts.source` có `check (source in ('home','class','room'))`. `total` phải trong `1..500`, `wrong_word_ids` tối đa 200. Chưa có cột `session_id`.
- `battles`: chỉ `id`, `created_at`, `questions` là bắt buộc. `config` (jsonb), `code`, `tutor_id` đều để trống được. `saveBattle` bỏ `tutor_id` khi không có.

---

## Điểm đã kiểm (đọc mã 19/12)

### (a) Trang nào đọc token để chơi phiên; `BattleArena` nhận token thế nào

- **Trang:**
  - `app/student/play/page.tsx` (`?code=`) và `app/student/[id]/page.tsx` render `BattleLoader` (`src/components/BattleLoader.tsx`).
  - `BattleLoader` lấy thông tin công khai của trận qua `GET /api/battles?id=…` (hoặc `?code=`), rồi render `BattleArena`.
  - Chơi thử `?thu-...=1` chỉ là một tham số trên chính trang trận đó. `BattleArena` đọc nó bằng `useSyncExternalStore` (ví dụ `fieldClaimTryAsked`, dòng 258).
- **Token: không trang nào truyền token vào `BattleArena`. `BattleArena` tự xin token.**
  - Khi bắt đầu, nó gọi `sessionApi.start({ battleId: battle.id, … })`, tức là `POST /api/session` (dòng 648).
  - Token được lưu vào localStorage với khoá `tc:session:<battleId>:<variant>` (dòng 183).
  - Khi tải lại trang, nó đọc khoá này và chơi tiếp (dòng 390–412). Khi chốt xong thì xoá khoá.
- **Tài khoản:**
  - `app/api/session/route.ts` gắn tài khoản học sinh qua `linkedAccount(req, battleId, { openMatch })`. Hàm này chỉ nối được khi trận đang có **trận lớp mở**.
  - Với trận chơi một mình, route này sẽ coi em là ẩn danh. Vì vậy cần thêm **một nhánh add-only** trong `app/api/session/route.ts`: trận ẩn của Bài thì lấy tài khoản từ cookie đăng nhập (mã lớp + PIN), kiểm đúng lớp. Thiếu đăng nhập thì 401.
- **Prop `autostart`:** `BattleArena` có sẵn `autostart` (`ArenaAutostart`: `nickname`, `avatar`, `onLeave`…).
  - Có `autostart` thì bỏ qua ô nhập tên và không hỏi "lớp đang mở" (`useClassOpen` chỉ chạy khi không có `autostart`, dòng 303).
  - Nút rời trận gọi `autostart.onLeave`, nên quay về "Bài của tôi" được.
  - **Không cần sửa `BattleArena.tsx` hay `BattleLoader.tsx`.**

### (b) Giới hạn số câu của bộ dựng câu; Chiếm Ô 30 phút

- `quizQuestions` (`src/engine/roomQuiz.ts`) có tham số `max`. Mặc định là `ROOM_QUIZ_MAX_QUESTIONS` (10), và `roomQuizCount = min(max, số từ dùng được)`.
- Phòng 1-1 gọi qua `roomQuestions` với `max: ROOM_QUESTIONS` (10). **Giới hạn 10 câu chỉ nằm ở lời gọi của phòng, không nằm trong bộ dựng.**
- Trận ẩn gọi thẳng `quizQuestions(words, seed, { max: words.length, … })`, được tối đa 200 câu (mỗi từ một câu). **Không sửa `roomQuiz.ts`.**
- Với Chiếm Ô, bộ câu của trận chỉ cần **mỗi từ một câu**:
  - `fieldClaimQuestionSet(questions, seed, count)` (`src/server/fieldClaimSession.ts`) đã tự lấy câu theo seed của phiên.
  - Câu lặp lại là bản sao có id mới (`id + FIELD_CLAIM_REPEAT_ID * n`), dựng dần (số câu đã trả lời + 3).
  - Nên 30 phút, hàng trăm câu vẫn chạy với bộ từ của Bài. **Không sửa file Chiếm Ô nào.**
- Lưu ý khi ghi kết quả: đổi id câu lặp về id gốc (`id % FIELD_CLAIM_REPEAT_ID`) để biết từ nào sai. `total` kẹp tối đa 500.

### (c) `persistResult` có cần `lessonId` không; có phải sửa `sessionService.ts` không

- `persistResult` nhận `{ battle, rec, ctx, state, score, hpRemaining, timings }`. Mọi nhánh chốt đều gọi nó: thường, Võ Đài, Bánh Mì, Chiếm Ô (Chiếm Ô truyền `ctx.questions` = các câu đã trả lời).
- **`lessonId` lấy từ `battle.config.soloLesson`** (trường mới trong `config` jsonb của trận ẩn: `{ lessonId, version }`).
- **`studentId`** lấy từ `rec.studentKey` (`acct:<id>`). `persistResult` không cần thêm tham số.
- **Không phải sửa `sessionService.ts`:**
  - Nhánh mới nằm trong `persistResult` của `src/server/sessions.ts`: trận có `soloLesson` thì gọi `recordAttempt`, còn lại giữ nguyên `battle_results`.
  - Các móc trận lớp (`classSchedule`, `classRaidWon`) chỉ chạy khi có `rec.matchId`. Phiên chơi một mình không có `matchId`.
  - Việc chặn game tắt cờ (`withPlayableGame`) đã có sẵn.
- **Còn một chỗ:** kiểu `BattleConfig` cần trường tuỳ chọn `soloLesson?`. Đó là `src/engine/types.ts` (add-only, 1 dòng), hoặc chỉ khai báo trong `StoredConfig` của `battles.ts` (add-only). Đề xuất dùng `battles.ts` để không đụng kiểu của engine.

### (d) `sessionStore` có khoá theo `battleId` không; trận ảo có va chạm không

- Khoá chính của phiên là `id` của phiên, không phải `battleId`.
- `battleId` chỉ dùng cho `countForBattle` (chia đội đua thuyền) và chỉ mục `battle_sessions_battle_idx`. `listPending` quét chung, không theo trận.
- **Nhưng trận ảo `lesson:<id>:<phiên bản>` không chạy được:**
  - `storeFor` (`sessions.ts`) dùng kho DB cho mọi trận không phải trận mẫu.
  - `battle_sessions.battle_id` là **`uuid` có khoá ngoại tới `battles`**, nên lưu phiên sẽ lỗi kiểu ngay.
  - `battle_results` cũng vậy.
  - Đổi kiểu cột thì phải migration sửa bảng của mọi game, trái điều kiện "chỉ thêm".
- **Cách thay đề xuất: trận ẩn của Bài.**
  - Một dòng `battles` thật cho mỗi `(lessonId, version)`. `config.soloLesson = { lessonId, version }`, `config.classCode` = mã lớp, `tutor_id` để trống, `code` để trống.
  - Tạo lười lúc em bấm nút lần đầu, những lần sau tìm lại theo `config->>soloLesson`.
  - Không cần migration (mọi cột cần dùng đều đã có).
- **Không va chạm khi dùng trận ẩn:**
  - id là uuid riêng. Danh sách trận của gia sư (`tutorBattles`, lọc `tutor_id`) không thấy trận ẩn. Không ai biết mã để mở trận lớp trên nó.
  - Khoá localStorage `tc:session:<id>:0` theo phiên bản Bài, nên em chơi tiếp đúng ván của Bài đó.

---

## (b) Thiết kế (sau khi đã kiểm)

- **Nút:**
  - Dùng chỗ nút "Chơi game (đấu máy)", đổi tên thành **"Chơi một mình"**.
  - Nút chỉ hiện khi đủ 3 điều kiện: `lesson.game` là `word_arena`, `banh_mi_shop` hoặc `field_claim`; cờ game đó bật; Bài có ít nhất 4 từ.
  - Game khác (kể cả 5 game cũ) giữ nguyên khung nút như hôm nay.
- **Bấm nút:** client gọi route mới `POST /api/student/lessons/[lid]/solo`.
  - Route này dùng `studentRoute` và kiểm: lớp, bài lưu trữ, luyện ở nhà, game, cờ, 4 từ, 30 lần/giờ.
  - Rồi tìm hoặc tạo **trận ẩn** cho `(lessonId, updatedAt)` và trả về `{ battleId }`.
- **Dựng trận ẩn** (hàm thuần `soloBattleFromLesson` trong file mới `src/server/soloLesson.ts`):
  - `questions` = `quizQuestions(words, seed = lessonId:version, { max: words.length, direction })`.
  - `config` gồm: `gameMode`, `mode: 'gamified'`, `classCode`, `fieldMinutes` (thiếu hoặc lạ → 10), `soloLesson`.
  - Cấp Bạn Máy: mức vừa (Q5).
- **Vào trận:**
  - Trang mới `app/student/lessons/[lid]/play/page.tsx` render `BattleLoader` với `battleId` và `autostart` (tên, ảnh lấy từ `/api/student/me`; `onLeave` về "Bài của tôi").
  - `BattleArena` tự gọi `POST /api/session`. Nhánh mới trong `app/api/session/route.ts` gắn tài khoản từ cookie.
- **Bài bị sửa giữa ván:**
  - Ván đang chơi vẫn chạy trên trận ẩn cũ (dòng `battles` cũ không đổi), nên không vỡ.
  - Lần bấm sau tạo trận ẩn mới theo phiên bản mới.
  - Không cần báo 409.

---

## (c) Ghi kết quả

- **Nơi ghi:** `lesson_attempts`, nhánh mới trong `persistResult` (`sessions.ts`) khi `battle.config.soloLesson` có mặt. Trận ẩn **không** ghi `battle_results`, **không** ghi `weak_knowledge_matrix` (Q10).
- **Nguồn:** `source='solo'` (Q6, migration). Thêm `'solo'` vào `SOURCES` trong `lessonStoreDb.ts`.
- **Chống ghi trùng:** cột `session_id text` (có thể trống) + chỉ mục duy nhất `where session_id is not null` (Q7, cùng migration). Nếu đụng khoá thì coi như đã lưu.
- **Số liệu:**
  - `correct` = số câu đúng.
  - `total` = số câu đã trả lời, kẹp trong `1..500`. Trả lời 0 câu thì không ghi.
  - `wrong_word_ids` = từ của các câu sai (đổi id câu lặp của Chiếm Ô về id gốc).
  - `completed` = đã tới màn kết.
  - Bị gắn cờ gian lận thì không ghi.
- **Báo cáo gia sư:** tiến độ Bài đọc `lesson_attempts`, nên tự có lần chơi một mình. Thêm nhãn "Chơi một mình · <game>" (Q9).
- **Bảng xếp hạng lớp:** không tính (quyết định 15/12), vì không ghi `battle_results`.
- **Xu:** không phát (Q11).

### Migration: đúng một file, chỉ cho `lesson_attempts` (Đạt chạy trước khi merge S1)

Cả kế hoạch chỉ có file này. Trận ẩn dùng các cột `battles` sẵn có, không thêm migration (điều kiện S1-0).

- `alter table lesson_attempts drop constraint … ; add constraint … check (source in ('home','class','room','solo'))`. Chỉ nới thêm một giá trị; dòng cũ vẫn hợp lệ.
- `alter table lesson_attempts add column if not exists session_id text;` và `create unique index if not exists … (session_id) where session_id is not null;`. Cột mới có thể trống; mã cũ không ghi cột này nên vẫn chạy.
- Kèm các dòng gỡ (rollback) ở cuối file, dạng chú thích.

---

## (d) Ván bỏ dở

| Cách | Làm gì | Ưu | Nhược | File phải sửa |
|---|---|---|---|---|
| **A. Chốt khi em vào lại** | `BattleArena` đã giữ token theo khoá `tc:session:<battleId>:0` và tự chơi tiếp khi mở lại trận. Thêm: "Bài của tôi" thấy token ván dở thì hiện "Chơi tiếp" hoặc tự chốt khi ván đã hết giờ. | Không sửa `sessionStore.ts`, không migration | Em không quay lại (hoặc đổi máy) thì ván mất | `HomePracticeView.tsx` (+ file mới) |
| **B. Hạn chót riêng** | Lượt quét chốt ván trận ẩn đã quá giờ | Đúng với Chiếm Ô 30 phút | Phải sửa `sessionStore.ts`, có thể thêm migration | `sessionStore.ts`, `sessionService.ts`, route cron |
| **C. Hàng quét riêng** | `listPendingSolo(limit 2)` | Tách khỏi hàng chờ game khác | Sửa kho bộ nhớ và DB, route cron | `sessionStore.ts`, `sessionService.ts`, route cron |

**Đã duyệt (Q12):** A trong S2. B ở S4, trước khi bật Chiếm Ô cho cả trung tâm.

---

## (e) Cờ game

- **Không bật cờ nào trước khi xong S2.**
- **Điều kiện bật từng game:** nút chạy; ghi `lesson_attempts` đúng; G15 đo thật trên 360/375/414 sáng/tối; Đạt xem video 60 s trên điện thoại thật. Riêng Chiếm Ô cần thêm S4.
- **Thứ tự (Q13):** Võ Đài → Quán Bánh Mì → Cắm Cờ Đồng Làng. Mỗi lần một game, cách nhau ít nhất 1 ngày.
- 5 game cũ: ngoài phạm vi (Q1). PR nhỏ riêng sau.

---

## (f) Câu hỏi cho Đạt

⚠ = ảnh hưởng lớn · 🗄 = cần migration

| # | Câu hỏi | Quyết định |
|---|---|---|
| Q1 ⚠ | Nút cho cả 5 game cũ? | **ĐỔI 19/12:** chỉ 3 game mới; 5 game cũ PR riêng sau |
| Q2 | Tên nút | ĐÃ DUYỆT: "Chơi một mình" |
| Q3 ⚠ | Trận chơi một mình lưu thế nào? | **ĐỔI, ĐÃ DUYỆT 19/12:** trận ẩn của Bài (mỗi phiên bản Bài một dòng `battles` thật, không gia sư, không mã). Trận ảo `lesson:` bị bỏ vì `battle_sessions.battle_id` là uuid có khoá ngoại |
| Q4 | Bài dưới 4 từ thì ẩn nút | ĐÃ DUYỆT |
| Q5 | Cấp Bạn Máy: bản đầu mức vừa | ĐÃ DUYỆT |
| Q6 🗄 | `source='solo'` | ĐÃ DUYỆT (cùng file migration với Q7) |
| Q7 ⚠🗄 | Cột `session_id` + chỉ mục duy nhất | ĐÃ DUYỆT |
| Q8 | Gộp giới hạn 30 lần/giờ/bài với Luyện nhanh | ĐÃ DUYỆT |
| Q9 | Nhãn "Chơi một mình · <game>" ở báo cáo | ĐÃ DUYỆT |
| Q10 | Không ghi `weak_knowledge_matrix` | ĐÃ DUYỆT |
| Q11 | Không phát xu | ĐÃ DUYỆT |
| Q12 ⚠ | Ván dở: A ngay, B trước khi bật Chiếm Ô | ĐÃ DUYỆT |
| Q13 | Thứ tự bật: Võ Đài → Bánh Mì → Chiếm Ô | ĐÃ DUYỆT |
| Q14 | Chỉ học sinh đăng nhập (mã lớp + PIN) | ĐÃ DUYỆT |
| Q15 | Trận ẩn cũ khi Bài bị xoá hoặc sửa nhiều lần | **ĐÃ DUYỆT 19/12:** bản đầu để tích lại, dọn sau bằng việc riêng |

---

## (g) Chia PR

File mới không cần hỏi. **File dùng chung** cần Đạt cấp quyền riêng; tất cả đều add-only.

### PR docs (PR này)

`docs/choi-mot-minh-ke-hoach.md`. Không có mã.

### PR S1: máy chủ (chưa có nút)

- **S1-0, điều kiện, làm TRƯỚC mọi việc khác của S1:** đọc schema bảng `battles` (`supabase/schema.sql` và mọi migration có `alter table public.battles`). Kiểm:
  1. `tutor_id` và `code` có được để trống (NULL) không.
  2. Có cột nào khác bắt buộc phải có giá trị (`not null` không có mặc định) mà trận ẩn chưa điền không.
  3. Các ràng buộc `UNIQUE`/`CHECK` khác (ví dụ `battles_code_key` chỉ áp khi `code is not null`; `check` trên `theme` hay `config`).
  4. RLS: máy chủ ghi bằng khoá service nên không bị chặn; ai đọc được trận ẩn (chính sách "readable by anyone with the link").
  - **Nếu có bất kỳ cột nào bắt buộc mà phải migration mới thêm được: DỪNG và hỏi Đạt, KHÔNG tự thêm migration.**
  - Nếu không cần: ghi rõ "**không thêm migration cho `battles`**" vào mô tả PR S1.
  - Đọc sơ bộ 19/12 (chưa phải kết luận S1-0): `battles` chỉ có `id`, `created_at`, `questions` là bắt buộc và đều có mặc định; `saveBattle` đã bỏ `tutor_id` khi không có. Nên nhiều khả năng **không cần**.
- **File mới:**
  - `src/server/soloLesson.ts`: `soloBattleFromLesson`, `findOrCreateSoloBattle`, `soloAttemptFrom`.
  - `app/api/student/lessons/[lid]/solo/route.ts`.
  - `supabase/migrations/2026xxxx_lesson_attempts_solo.sql`: đúng một file; `'solo'` + `session_id`.
  - `tests/solo-lesson.test.ts`.
- **File dùng chung (cần quyền):**
  - `src/server/sessions.ts`: nhánh `soloLesson` trong `persistResult`.
  - `app/api/session/route.ts`: nhánh gắn tài khoản từ cookie cho trận ẩn.
  - `src/server/lessonRoutes.ts`: thêm `solo` vào `studentLessonRoutes`.
  - `src/server/lessonStore.ts`, `lessonStoreDb.ts`, `lessonStoreMemory.ts`: nguồn `'solo'`, `sessionId` tuỳ chọn.
  - `src/server/battles.ts`: `soloLesson?` trong `StoredConfig`, hàm tìm trận ẩn.
  - `src/server/matchService.ts` (add-only): từ chối mở trận lớp trên trận có `config.soloLesson` (409, giống `chiem-o-no-class`). Nếu đường mở trận lớp còn đi qua route khác (ví dụ route tạo trận lớp trong `app/api/…`), S1 liệt kê thêm và hỏi Đạt trước khi sửa.
- **Test bắt buộc của S1:**
  - Tìm test cũ đếm số dòng `battles` hoặc giả định mọi trận đều có gia sư (`tutorId`/`tutor_id` khác trống). Liệt kê trong báo cáo; không sửa test cũ, trừ khi Đạt duyệt.
  - Trận ẩn **không** hiện trong danh sách trận của gia sư (`tutorBattles`, lọc theo `tutor_id`).
  - Trận ẩn **không** vào bảng xếp hạng lớp (không có dòng `battle_results`; bảng lớp đọc trước/sau như nhau).
  - Mở trận lớp trên trận ẩn → 409.
  - Hai học sinh cùng lớp bấm cùng một Bài → dùng chung một trận ẩn; Bài sửa → trận ẩn mới.
- **Không sửa:** `sessionService.ts`, `sessionStore.ts`, `roomQuiz.ts`, schema `battles`, file Chiếm Ô / Võ Đài / Bánh Mì, `BattleArena.tsx`, `BattleLoader.tsx`.
- **Việc Đạt tự làm:** chạy migration trên Supabase thật **trước khi merge**.
- **Rủi ro:** trung bình. `persistResult` dùng chung cho mọi game, nên nhánh mới chỉ chạy khi có `config.soloLesson`. `battle-state-golden` không sửa và phải qua. Test chứng minh trận lớp vẫn ghi `battle_results` như cũ.

### PR S2: nút "Chơi một mình", trang vào trận, ván dở cách A

- **File mới:**
  - `app/student/lessons/[lid]/play/page.tsx`.
  - `src/components/flashcard/home-practice/solo-types.ts` (`canPlaySolo`, `soloHref`).
  - `tests/solo-button.test.ts`.
- **File dùng chung (cần quyền):** `HomePracticeView.tsx`: nút thật cho 3 game mới; "Chơi tiếp" ván dở.
- **Không sửa:** `BattleArena.tsx`, `BattleLoader.tsx`, `room-types.ts`.
- **Việc Đạt tự làm:** xem G15 trên điện thoại thật; duyệt chữ trên nút.
- **Rủi ro:** thấp–trung bình. Trang mọi học sinh mở hằng ngày; Luyện nhanh và Đấu với bạn giữ nguyên.

### PR S3: báo cáo gia sư và bật cờ

- Nhãn "Chơi một mình · <game>" ở báo cáo tiến độ Bài của gia sư (file báo cáo, cần quyền).
- Bật cờ từng game theo (e), mỗi game một PR nhỏ: `gameFlags.ts` + danh sách test kỳ vọng.
- **Việc Đạt tự làm:** quyết từng lần bật; xem video 60 s mỗi game.

### PR S4 (trước khi bật Chiếm Ô cho cả trung tâm): ván dở cách B

- `sessionStore.ts`, `sessionService.ts`, route cron; có thể thêm migration (Đạt chạy).

Ước tính S1–S3: **30–40 ca test mới**.

---

## (h) Rủi ro

| Rủi ro | Mức | Cách giảm | Cách thử |
|---|---|---|---|
| Lẫn với phòng 1-1 | Trung bình | Đường riêng `/solo`, nguồn `'solo'`; không chạm `roomService`/`roomRoutes`/`match_queue`/`room-types.ts` | Test: chơi một mình không tạo phòng; đấu phòng vẫn ghi `'room'` |
| Đổi hành vi game cũ | Cao | Không đụng 5 game cũ (Q1); nhánh mới chỉ chạy khi có `config.soloLesson`; `sessionService.ts` không sửa | Test song song: phiên trận ẩn xen kẽ với trận lớp từng game; trận lớp ra kết quả giống hệt |
| Trận ẩn lọt vào chỗ của trận thường | Trung bình | `tutor_id` trống, `code` trống; không ghi `battle_results` | Test S1: không hiện trong danh sách trận của gia sư; bảng xếp hạng lớp không đổi |
| Test cũ đếm dòng `battles` hoặc cho rằng trận nào cũng có gia sư | Trung bình | S1 tìm và liệt kê trước khi viết mã; không sửa test cũ nếu chưa được duyệt | Báo cáo S1 |
| Schema `battles` đòi cột mà trận ẩn không có | Thấp | Điều kiện S1-0: kiểm trước, cần migration thì DỪNG hỏi Đạt | Báo cáo S1 |
| Mở trận lớp trên trận ẩn | Thấp | `matchService.ts` (add-only, trong danh sách file dùng chung S1) trả 409 | Test 409 |
| Trận ẩn tích lại (Q15) | Thấp | Để lại ở bản đầu; dọn bằng việc riêng | Đếm định kỳ |
| Ghi trùng lần luyện | Trung bình | `session_id` duy nhất | Test: chốt 2 lần + quét → 1 dòng |
| Migration chưa chạy mà mã đã lên | Cao | Merge S1 chỉ sau khi Đạt báo đã chạy SQL; lỗi `check` thì giữ `resultSaved=false` để gửi lại | Ghi trong mô tả PR |
| Câu hỏi của trận ẩn đọc được qua `/api/battles?id=` | Thấp | Giống mọi trận hiện nay (đọc bằng uuid khó đoán) | — |
| G15: thêm nút trên thẻ Bài ở 360 px | Trung bình | `flex-wrap`, nút cao ≥ 44 px, chữ ngắn | Đo thật 360/375/414 sáng/tối |
