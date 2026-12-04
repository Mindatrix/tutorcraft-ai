# Đề xuất chuyển dữ liệu Flashcard lên Supabase

> **Trạng thái**: Tài liệu đề xuất kiến trúc — **chưa tạo migration**, **chưa kết nối Supabase**.
> **Tham chiếu schema hiện có**: `supabase/schema.sql`, `supabase/migrations/20261025_tutor_profile_on_signup.sql`, `supabase/migrations/20261027_class_matches.sql`, `supabase/migrations/20261027_coins_seasons.sql`, `supabase/migrations/20261103_speech_attempts.sql`.

---

## 1. Bối cảnh & nguyên tắc đồng bộ với schema hiện có

Trong cơ sở dữ liệu Supabase hiện tại của TutorCraft:
- **Gia sư (`tutor`)** là người dùng đăng nhập qua Supabase Auth (`auth.users`) và tự động có bản ghi trong `public.profiles(id, role, full_name)` (trigger `on_auth_user_created`). Các chính sách RLS của gia sư dùng `tutor_id = (select auth.uid())`.
- **Học sinh (`student`)** hiện **chưa phải là user trong `auth.users`**: mọi bảng học tập (`battle_results`, `battle_sessions`, `weak_knowledge_matrix`, `match_players`, `coin_wallets`, `speech_attempts`) đều định danh học sinh bằng `student_key text` và **mọi thao tác ghi đều đi qua Next.js API Route dùng `SUPABASE_SERVICE_ROLE_KEY`** (không cho `anon` ghi trực tiếp từ trình duyệt).
- Hiện tại toàn bộ tính năng Flashcard đang chạy qua `FlashcardRepository` trên `localStorage` (`tutorcraft_flashcard_demo_v1`). Các bộ máy logic thuần hàm (`spaced-repetition.ts`, `quiz-engine.ts`, `learn-engine.ts`, `review-summary.ts`) đã được tách độc lập khỏi tầng lưu trữ.

**Mục tiêu**: Đưa toàn bộ dữ liệu Flashcard (thư mục, bộ thẻ, từ vựng, ảnh, lịch ôn, sự kiện trả lời) lên Supabase theo đúng chuẩn bảo mật hiện có của TutorCraft, không phá vỡ các bảng game/trận đấu đang chạy.

---

## 2. Đề xuất cấu trúc bảng & cột (tiền tố `fc_` để tách rõ miền Flashcard)

### 2.1. `public.fc_folders` — Thư mục gom bộ thẻ
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `primary key default gen_random_uuid()` | |
| `owner_id` | `uuid` | `not null references public.profiles(id) on delete cascade` | Gia sư sở hữu thư mục |
| `name` | `text` | `not null check (char_length(btrim(name)) between 1 and 120)` | |
| `description` | `text` | `not null default ''` | |
| `accent_hex` | `text` | `not null default '#0071E3'` | |
| `created_at` | `timestamptz` | `not null default now()` | |

Index: `(owner_id, created_at desc)`.

### 2.2. `public.fc_decks` — Bộ thẻ từ vựng
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `primary key default gen_random_uuid()` | |
| `folder_id` | `uuid` | `references public.fc_folders(id) on delete set null` | Cho phép chưa xếp thư mục |
| `owner_id` | `uuid` | `references public.profiles(id) on delete cascade` | Null nếu học sinh tự tạo bằng `student_key` (xem §6) |
| `owner_student_key` | `text` | `check (owner_student_key is null or char_length(owner_student_key) between 1 and 64)` | Dự phòng nếu cho học sinh tự tạo bộ riêng |
| `owner_role` | `text` | `not null default 'tutor' check (owner_role in ('tutor', 'student'))` | |
| `title` | `text` | `not null check (char_length(btrim(title)) between 1 and 160)` | |
| `description` | `text` | `not null default ''` | |
| `level` | `text` | `not null default 'A1' check (level in ('Beginner','A1','A2','B1','B2','C1','C2'))` | Khớp `CefrLevel` |
| `visibility` | `text` | `not null default 'private' check (visibility in ('private', 'class', 'shared'))` | **Mặc định luôn là `'private'`** |
| `class_code` | `text` | `null` | Gắn lớp khi `visibility = 'class'` |
| `status` | `text` | `not null default 'draft' check (status in ('draft', 'published'))` | Bản nháp không hiện vào Ôn hôm nay |
| `created_at` | `timestamptz` | `not null default now()` | |
| `updated_at` | `timestamptz` | `not null default now()` | |

Check toàn vẹn: `(owner_id is not null) or (owner_student_key is not null)`.
Index: `(owner_id, updated_at desc)`, `(class_code, status)` where `visibility = 'class'`.

### 2.3. `public.fc_words` — Kho từ vựng & siêu dữ liệu ảnh
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `primary key default gen_random_uuid()` | |
| `owner_id` | `uuid` | `references public.profiles(id) on delete set null` | Người tạo thẻ |
| `english` | `text` | `not null default ''` | Có thể trống khi đang là thẻ nháp thiếu mặt |
| `vietnamese` | `text` | `not null default ''` | Có thể trống khi đang là thẻ nháp thiếu mặt |
| `part_of_speech` | `text` | `not null default 'noun' check (part_of_speech in ('noun','verb','adjective','adverb','phrase','preposition','conjunction','other'))` | |
| `ipa` | `text` | `not null default ''` | |
| `audio_url` | `text` | `null` | Hiện dùng Web Speech API, giữ sẵn cho audio thu âm sau này |
| `example_en` | `text` | `not null default ''` | |
| `example_vi` | `text` | `not null default ''` | |
| `level` | `text` | `not null default 'A1' check (level in ('Beginner','A1','A2','B1','B2','C1','C2'))` | |
| `image_storage_path` | `text` | `null` | Đường dẫn trên Supabase Storage (ví dụ `tutor-uploads/<uid>/<file>.webp`) |
| `image_url` | `text` | `null` | URL ngoài đã xác minh hoặc URL public của Storage; **không lưu base64 data URL** |
| `image_alt` | `text` | `not null default ''` | |
| `image_source` | `text` | `check (image_source is null or image_source in ('placeholder','tutor_upload','external_verified'))` | |
| `image_attribution` | `text` | `not null default ''` | |
| `image_reported` | `boolean` | `not null default false` | Đánh dấu ảnh bị báo lỗi |
| `created_at` | `timestamptz` | `not null default now()` | |
| `updated_at` | `timestamptz` | `not null default now()` | |

**Lưu trữ ảnh (Supabase Storage)**:
- Tạo 1 bucket riêng `flashcard-images` (giới hạn dung lượng mỗi tệp ≤ 2 MB, chỉ nhận `image/jpeg`, `image/png`, `image/webp`).
- Ảnh gia sư tải lên từ máy (hiện đang lưu dạng `data:image/...` trong `localStorage`) sẽ upload lên `flashcard-images/<owner_id>/<word_id>.webp` qua API Route, còn bảng `fc_words` chỉ lưu `image_storage_path` và `image_url`.

### 2.4. `public.fc_deck_words` — Liên kết Bộ thẻ ↔ Từ
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `primary key default gen_random_uuid()` | |
| `deck_id` | `uuid` | `not null references public.fc_decks(id) on delete cascade` | |
| `word_id` | `uuid` | `not null references public.fc_words(id) on delete cascade` | |
| `position` | `integer` | `not null default 0 check (position >= 0)` | Thứ tự thẻ trong bộ |
| `starred` | `boolean` | `not null default false` | Gắn sao (xem câu hỏi §6 về gắn sao theo từng học sinh) |
| `created_at` | `timestamptz` | `not null default now()` | |

Unique: `(deck_id, word_id)`. Index: `(deck_id, position)`.

### 2.5. `public.fc_reviews` — Lịch ôn lặp lại ngắt quãng (thang 1–3–7–14 ngày)
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `primary key default gen_random_uuid()` | |
| `student_key` | `text` | `not null check (char_length(student_key) between 1 and 64)` | Khớp `student_key` của toàn hệ thống |
| `deck_id` | `uuid` | `not null references public.fc_decks(id) on delete cascade` | Giữ đúng bộ gốc khi ôn gộp nhiều bộ |
| `word_id` | `uuid` | `not null references public.fc_words(id) on delete cascade` | |
| `box` | `smallint` | `not null default 0 check (box between 0 and 4)` | 0 = mới/quên; 1..4 = 1, 3, 7, 14 ngày |
| `interval_days` | `smallint` | `not null default 0 check (interval_days in (0, 1, 3, 7, 14))` | Khớp `INTERVAL_LADDER_DAYS` |
| `next_review_at` | `timestamptz` | `not null` | Điều kiện Ôn hôm nay: `next_review_at <= now()` |
| `last_reviewed_at` | `timestamptz` | `null` | |
| `lapse_count` | `integer` | `not null default 0 check (lapse_count >= 0)` | |
| `rep_count` | `integer` | `not null default 0 check (rep_count >= 0)` | |

Unique: `(student_key, deck_id, word_id)`.
Index: `(student_key, next_review_at)` (truy vấn nhanh "Cần ôn hôm nay"), `(student_key, deck_id)`.

### 2.6. `public.fc_answer_events` — Nhật ký sự kiện trả lời (append-only)
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `id` | `bigint` | `generated always as identity primary key` | Giống `speech_attempts` / `coin_ledger` |
| `student_key` | `text` | `not null check (char_length(student_key) between 1 and 64)` | |
| `deck_id` | `uuid` | `references public.fc_decks(id) on delete set null` | Bổ sung để thống kê theo bộ gốc |
| `word_id` | `uuid` | `not null references public.fc_words(id) on delete cascade` | |
| `source` | `text` | `not null check (source in ('flashcard','learn','quiz','match','homework'))` | |
| `question_type` | `text` | `not null check (question_type in ('self_rate','true_false','multiple_choice','typing','listening','match','matching'))` | |
| `is_correct` | `boolean` | `not null` | |
| `duration_ms` | `integer` | `not null check (duration_ms between 0 and 600000)` | |
| `assignment_id` | `uuid` | `null` | Liên kết bài tập về nhà sau này |
| `created_at` | `timestamptz` | `not null default now()` | |

Index:
- `(student_key, created_at desc)` — tính chuỗi ngày học và lọc cửa sổ 14 ngày.
- `(student_key, word_id, created_at desc)` — tính "Từ hay sai" và điều kiện gỡ (2 lần gần nhất đều đúng).

### 2.7. `public.fc_match_records` — Kỷ lục thời gian Ghép cặp (tùy chọn)
| Cột | Kiểu | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- |
| `student_key` | `text` | `not null check (char_length(student_key) between 1 and 64)` | |
| `deck_id` | `uuid` | `not null references public.fc_decks(id) on delete cascade` | |
| `best_total_ms` | `integer` | `not null check (best_total_ms > 0)` | Tổng thời gian gồm cả phạt (+1s/lần sai) |
| `updated_at` | `timestamptz` | `not null default now()` | |

Primary key: `(student_key, deck_id)`.

---

## 3. Chính sách Row Level Security (RLS)

Áp dụng đúng mô hình bảo mật đang có trong `supabase/schema.sql` và `20261103_speech_attempts.sql`:

1. **Bật RLS cho toàn bộ 7 bảng** và **thu hồi quyền ghi trực tiếp từ `anon`**.
2. **Gia sư (`authenticated`)**:
   - `fc_folders`, `fc_decks`, `fc_words`, `fc_deck_words`: `for all to authenticated` với điều kiện `owner_id = (select auth.uid())` (với `fc_deck_words` kiểm tra qua `exists (select 1 from fc_decks d where d.id = deck_id and d.owner_id = (select auth.uid()))`).
   - `fc_reviews`, `fc_answer_events`, `fc_match_records`: chỉ `for select to authenticated` đối với học sinh nằm trong lớp/trận của gia sư đó (tương tự chính sách `speech_attempts_tutor_read` qua `match_players` + `matches`, hoặc qua bảng danh sách lớp khi Nhánh 1 bổ sung). **Gia sư không sửa trực tiếp nhật ký trả lời của học sinh.**
3. **Học sinh (chưa có `auth.users`)**:
   - Không đọc/ghi bảng trực tiếp bằng `anon key`.
   - Mọi thao tác đọc bộ thẻ thuộc lớp (`visibility in ('class','shared')` và `status = 'published'`), ghi `fc_reviews`, ghi `fc_answer_events`, lưu `fc_match_records` đều đi qua **Next.js Route Handler (`/api/flashcard/...`)** xác thực phiên học sinh (giống `/api/session/*`) và ghi bằng `SUPABASE_SERVICE_ROLE_KEY`.
   - Khi tương lai có tài khoản học sinh (`auth.uid()`), chỉ cần bổ sung thêm cột `student_user_id uuid` (hoặc đồng nhất `student_key = auth.uid()::text`) và mở policy tương ứng mà không đổi cấu trúc bảng.

---

## 4. Ánh xạ với `FlashcardRepository` hiện tại

Tầng dữ liệu hiện tại nằm gọn trong [repository.ts](file:///Users/mindatix100/tutorcraft-flashcard/src/components/flashcard/repository.ts) và [types.ts](file:///Users/mindatix100/tutorcraft-flashcard/src/components/flashcard/types.ts). Các engine thuần hàm (`spaced-repetition.ts`, `quiz-engine.ts`, `learn-engine.ts`, `review-summary.ts`) **không phụ thuộc `localStorage`** nên giữ nguyên 100%.

### Thay đổi cần thiết ở interface `FlashcardRepository`
- Đổi kiểu trả về các method từ đồng bộ (`T`) sang bất đồng bộ (`Promise<T>`) để cùng hỗ trợ `LocalFlashcardRepository` (fallback/offline/test) và `ApiFlashcardRepository` (gọi `/api/flashcard/...` → Supabase).
- Bổ sung `deckId` vào `recordAnswerEvent` để lưu thẳng vào `fc_answer_events.deck_id`.

### Bảng ánh xạ từng method
| Method `FlashcardRepository` | Bảng Supabase liên quan | API Route đề xuất |
| :--- | :--- | :--- |
| `listFolders()`, `createFolder()` | `fc_folders` | `GET/POST /api/flashcard/folders` |
| `listDeckSummaries()`, `getLibraryStats()` | `fc_decks`, `fc_deck_words`, `fc_words`, `fc_reviews` | `GET /api/flashcard/decks` |
| `getDeckById()`, `getDeckWords()` | `fc_decks`, `fc_deck_words`, `fc_words` | `GET /api/flashcard/decks/[id]` |
| `createDraftDeck()`, `saveDeckWithWords()`, `duplicateDeck()`, `deleteDeck()` | `fc_decks`, `fc_words`, `fc_deck_words`, Storage `flashcard-images` | `POST/PUT/DELETE /api/flashcard/decks/[id]` |
| `toggleDeckWordStar()` | `fc_deck_words` (hoặc bảng sao theo học sinh — xem §6) | `PATCH /api/flashcard/decks/[id]/star` |
| `getReview()`, `saveReview()` | `fc_reviews` (upsert theo `student_key, deck_id, word_id`) | `PUT /api/flashcard/reviews` |
| `recordAnswerEvent()` | `fc_answer_events` (insert append-only) | `POST /api/flashcard/answer-events` |
| `getBestMatchTimeMs()`, `saveBestMatchTimeMs()` | `fc_match_records` (upsert giữ `least(best_total_ms, new)`) | `PUT /api/flashcard/match-record` |
| `getReviewSnapshotData()` | `fc_decks`, `fc_deck_words`, `fc_words`, `fc_reviews`, `fc_answer_events` | `GET /api/flashcard/review-summary` |

> **Lưu ý về giọng đọc**: Tùy chọn `US / UK` (`tutorcraft_flashcard_accent_v1`) và giọng cụ thể (`tutorcraft_dictionary_voice_prefs_v1`) phụ thuộc danh sách giọng cài trên từng máy (macOS/iOS/Windows/Android), nên **giữ nguyên ở `localStorage`**, không đưa lên Supabase.

---

## 5. Kế hoạch chuyển dữ liệu đang có (`localStorage` → Supabase)

1. **Dữ liệu mẫu khởi tạo (`mock-data.ts`)**:
   - Viết script seed riêng (tương tự `supabase/seed/scenarios_v2/`) để nạp 4 bộ thẻ mẫu làm bộ mẫu hệ thống (`visibility = 'shared'`, `status = 'published'`) nếu chủ dự án muốn giữ sẵn cho người mới.
2. **Dữ liệu người dùng đang lưu trong `localStorage` (`tutorcraft_flashcard_demo_v1`)**:
   - Cung cấp 1 nút **"Đồng bộ dữ liệu cục bộ lên tài khoản"** (chỉ hiện 1 lần khi phát hiện key `tutorcraft_flashcard_demo_v1` có dữ liệu chưa gắn cờ `migrated_to_cloud_at`).
   - Quy trình import idempotent:
     1. Tạo bảng ánh xạ ID tạm `oldId -> newUuid` cho `folders`, `decks`, `words`.
     2. Với mỗi ảnh `word.image.url` bắt đầu bằng `data:image/`, giải mã và upload lên bucket `flashcard-images`, lấy `image_storage_path` + `image_url` thật (không đẩy base64 vào Postgres).
     3. Insert theo thứ tự `fc_folders` → `fc_decks` → `fc_words` → `fc_deck_words` → `fc_reviews` → `fc_answer_events` → `fc_match_records` trong một giao dịch (hoặc RPC).
     4. Gắn cờ `migrated_to_cloud_at` vào `localStorage` (giữ bản sao cục bộ đọc-only 7 ngày để an toàn rồi mới dọn).

---

## 6. Các câu hỏi cần chủ dự án quyết định (kèm khuyến nghị)

1. **Danh tính học sinh (`student_key` vs tài khoản `auth.users`)**:
   - *Hiện trạng*: Các bảng game đang dùng `student_key` (mã thiết bị/phiên) và mọi thao tác ghi đi qua API server dùng `service_role`.
   - *Khuyến nghị*: Giai đoạn đầu dùng chung `student_key` + API Route với `service_role` để khớp ngay với luồng học sinh hiện tại, đồng thời để sẵn phương án mở rộng `student_user_id` nếu sau này có đăng nhập học sinh.
2. **Tính năng "Gắn sao" (`starred`) là chung cả bộ hay riêng từng học sinh?**
   - *Hiện trạng*: Trong mock demo, `starred` đang nằm trên `deck_words` (dùng chung).
   - *Khuyến nghị*: Khi lên DB cho nhiều học sinh cùng học 1 bộ thẻ lớp, nên tách bảng nhỏ `fc_student_stars(student_key, deck_id, word_id, created_at)` để mỗi em tự gắn sao từ khó của riêng mình mà không đè lên bạn khác.
3. **Liên thông với `public.weak_knowledge_matrix` hiện có hay giữ riêng `fc_reviews`?**
   - *Hiện trạng*: `weak_knowledge_matrix` hiện khóa theo `(class_code, student_key, topic)` với thuật toán SM-2 (`ease`) cho bài game/kiến thức tổng quát; còn Flashcard dùng thang cố định 1–3–7–14 ngày (`box 0..4`) theo từng `(deck_id, word_id)`.
   - *Khuyến nghị*: Giữ riêng `fc_reviews` để không làm xáo trộn SM-2 của phần game; nếu gia sư cần xem tổng hợp từ yếu của cả game lẫn flashcard thì tổng hợp ở tầng báo cáo/view sau.
4. **Quyền tự tạo bộ thẻ của học sinh**:
   - *Khuyến nghị*: Cho phép gia sư tạo/sửa/xuất bản bộ thẻ (`visibility: private | class | shared`), còn học sinh chỉ tạo bộ `private` (nếu bật tính năng này) — hay giai đoạn đầu chỉ gia sư tạo bộ, học sinh chỉ học & ôn?
5. **Chính sách xóa từ/bộ thẻ khi đã có `fc_answer_events`**:
   - *Khuyến nghị*: Dùng `soft delete` (`archived_at timestamptz`) cho `fc_decks` thay vì xóa cứng `cascade` để không mất lịch sử học tập & chuỗi ngày học của học sinh khi gia sư dọn bộ thẻ cũ.
