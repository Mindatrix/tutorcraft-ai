# S2: Phòng chơi 1-1 và ghép trận (bản thiết kế, chờ duyệt)

Nhánh `feat/s2-thiet-ke-phong`, ngày 16/12/2026. Đây là tài liệu thiết kế: chưa có mã, chưa có migration. **Đạt đã duyệt** (16/12/2026); các quyết định ở mục 9.

**Đã chốt, không bàn lại**
- Dùng bảng `rooms` riêng. Chỉ học sinh cùng lớp mới vào chung phòng.
- Chờ ghép 20 giây; không có ai thì ghép với máy (bot).
- Mỗi phòng chỉ mang ảnh chụp danh sách từ của bài.
- V1: học sinh tự báo điểm, máy chủ kiểm hợp lý. Ở S2 chuyển sang máy chủ chấm.
- Làm Kéo co và Đua thuyền 1-1 trước.
- Học sinh không phải người dùng Supabase Auth.

## 1. Hiện trạng (đọc nhanh)

| Phần | Đang chạy thế nào | File |
|---|---|---|
| Trận cả lớp | `matches` + `match_players`. Mỗi battle chỉ có **một** trận đang mở (chỉ mục duy nhất `matches_one_open_per_battle`). Gia sư mở trận, học sinh vào bằng `x-battle-session` | `src/server/matchService.ts`, `matchStore.ts`, migration `20261027_class_matches.sql` |
| Lượt chơi của một em | `battle_sessions`. Máy chủ giữ đáp án; mỗi phiên có token niêm phong AES-GCM | `src/server/sessionService.ts`, `sessions.ts` |
| Truyền trạng thái trận | Supabase Realtime **broadcast**. Máy chủ gửi qua REST; kênh công khai nhưng mọi tin đều **ký ECDSA** và có số `seq` chống phát lại. Điện thoại tự hỏi lại `/api/match/state` mỗi khoảng 20 giây | `src/server/matchBroadcast.ts`, `src/client/matchChannel.ts` |
| Phiên học sinh | Cookie `tc_student` niêm phong (HKDF), sống 14 ngày, có `session_version`. Hàm `accounts.me(cookie)` trả `{studentId, classId}` | `src/server/studentAccounts.ts` |
| Bài (S1) | Bảng `lessons` (ảnh chụp `words`, `game`) và `lesson_attempts` (`source` gồm `home`, `class`, **`room`**, cột `match_id`). Đã có `validateAttemptInput` và hàm giới hạn 30 lần/giờ | `src/server/lessons.ts`, `lessonRoutes.ts`, migration `20261216_home_lessons.sql` |
| Đua thuyền | Đấu 1-1 với bot, tính **tất định**: kế hoạch của bot (`botPlan(seed, count, level)`, mỗi bước là đúng/sai cộng thời gian) sinh từ seed. Máy chủ và điện thoại tính ra cùng một kết quả | `src/engine/race.ts` |
| Kéo co | Mỗi câu gọi `tugStep(p, meRight, botRight)`; dây dịch theo hiệu số câu đúng, thắng khi chạm vạch `tugSoloLine(n)`. Chơi một mình thì máy dùng chính `botPlan` của đua thuyền | `src/engine/tug.ts` |

**Chưa rõ**
- Cách biến **danh sách từ của Bài** thành `Question[]` cho engine trận đấu. Hiện engine nhận câu hỏi của battle. Phía flashcard có `quiz-engine.ts`, nhưng đó là mã chạy trên trình duyệt.
- Kéo co và đua thuyền hiện chỉ có đối thủ là bot, nên chưa có mã nào cho "hai người thật trên hai máy".

## 2. Mô hình dữ liệu (phác thảo, KHÔNG phải file .sql)

```sql
-- Một phòng 1-1. Chỉ học sinh cùng lớp.
create table rooms (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references classes(id) on delete cascade,
  lesson_id     uuid not null,
  game          text not null check (char_length(game) between 1 and 40),  -- tug_of_war | kayak_rush (API kiểm)
  words         jsonb not null,            -- ảnh chụp từ của bài lúc mở phòng (1..200 từ)
  seed          text not null,             -- câu hỏi và kế hoạch bot đều sinh từ seed này
  status        text not null default 'waiting'
                check (status in ('waiting','ready','playing','finished','cancelled','expired')),
  has_bot       boolean not null default false,
  created_at    timestamptz not null default now(),
  started_at    timestamptz,
  ends_at       timestamptz,               -- hạn chơi (bắt đầu + thời lượng)
  finished_at   timestamptz,
  expires_at    timestamptz not null,      -- quá hạn mà chưa xong thì dọn
  constraint rooms_lesson_class_fkey foreign key (lesson_id, class_id) references lessons (id, class_id) on delete cascade
);
create index rooms_class_status_idx on rooms (class_id, status, created_at desc);
create index rooms_open_expiry_idx on rooms (expires_at) where status in ('waiting','ready','playing');

create table room_players (
  room_id        uuid not null references rooms(id) on delete cascade,
  seat           smallint not null check (seat in (1, 2)),
  student_id     uuid references students(id) on delete cascade,  -- null = bot
  nickname       text not null,             -- tên gọi lúc vào phòng (bot: "Bạn Máy", xem mục 6)
  is_bot         boolean not null default false,
  ready_at       timestamptz,
  last_seen_at   timestamptz not null default now(),
  left_at        timestamptz,
  correct        integer not null default 0 check (correct >= 0),
  answered       integer not null default 0 check (answered >= 0 and correct <= answered),
  wrong_word_ids text[] not null default '{}',
  finished_at    timestamptz,
  primary key (room_id, seat),
  check (is_bot = (student_id is null))
);
-- Một em chỉ ở một phòng đang mở: chặn bằng API kèm hàm khoá dòng (mục 3), vì chỉ mục duy nhất
-- không lọc được theo trạng thái của bảng khác.
create index room_players_student_idx on room_players (student_id, room_id);

-- Hàng chờ: mỗi em tối đa một dòng.
create table match_queue (
  student_id  uuid primary key references students(id) on delete cascade,
  class_id    uuid not null references classes(id) on delete cascade,
  lesson_id   uuid not null,
  game        text not null,
  enqueued_at timestamptz not null default now(),
  room_id     uuid references rooms(id) on delete set null,   -- có giá trị khi đã được ghép
  constraint match_queue_lesson_class_fkey foreign key (lesson_id, class_id) references lessons (id, class_id) on delete cascade
);
create index match_queue_pair_idx on match_queue (class_id, lesson_id, game, enqueued_at) where room_id is null;
```

Mã game 1-1 = giá trị lessons.game đã chuẩn hóa (`tug_of_war`, `kayak_rush`). Giao diện dùng tên ngắn `tug`/`kayak` và đổi qua normalizeLessonGame.

**Quyền truy cập**
- **RLS** bật trên cả 3 bảng.
- `authenticated` (gia sư): chỉ `select` phòng và người chơi thuộc lớp mình (`classes.tutor_id = auth.uid()`). Không được ghi.
- `anon`: không có quyền nào (`revoke all`).
- Học sinh đọc và ghi **chỉ qua API bằng service role**, giống S1.
- **Ghép cặp nguyên tử:** hàm `security definer room_pair(student, class, lesson, game)` chỉ cấp cho `service_role`. Hàm khoá dòng chờ cũ nhất cùng lớp, cùng bài, cùng game bằng `for update skip locked`, rồi tạo phòng và hai ghế trong một giao dịch. Nhờ vậy hai máy chủ không ghép trùng một em.

## 3. Vòng đời phòng

| Trạng thái | Vào khi | Ra khi |
|---|---|---|
| (trong hàng chờ) | Học sinh bấm "Tìm bạn". Không vào được khi lớp đang có **trận cả lớp mở** (`matches` có trạng thái khác `ended`) | Được ghép (có phòng) / bấm huỷ / quá 20 giây thì ghép bot |
| `waiting` | Phòng vừa tạo, đủ 2 ghế (người hoặc bot) | Cả hai sẵn sàng → `ready`; quá 30 giây có người chưa sẵn sàng → `cancelled` |
| `ready` | Cả hai bấm sẵn sàng (bot luôn sẵn sàng). Kiểm lại: nếu lớp vừa mở trận cả lớp thì → `cancelled` | Đếm ngược 3 giây → `playing` (đặt `started_at`, `ends_at`) |
| `playing` | Đang chơi: **10 câu cố định** (ít hơn nếu bài có dưới 10 từ), tối đa khoảng 2,5 phút (`ends_at`) | Cả hai nộp kết quả → `finished`; quá `ends_at` + 15 giây → `finished` với những gì đã có. Gia sư mở trận cả lớp giữa chừng thì trận đang chơi vẫn chơi nốt (tối đa 2,5 phút) |
| `finished` | Đã có kết quả | Giữ lại để xem; ghi `lesson_attempts` (`source='room'`, từ sai vào `wrong_word_ids`) cho mỗi em là người thật. Kết quả này **tính** vào tiến độ Bài và đề xuất ôn tập |
| `cancelled` | Có người rời trước khi bắt đầu / không sẵn sàng | Không ghi kết quả |
| `expired` | Quá `expires_at` (tạo phòng + 10 phút) mà chưa `finished` | Dọn |

**Rớt mạng (theo thiết kế đã duyệt):**
- `last_seen_at` cập nhật mỗi lần học sinh hỏi trạng thái.
- Vắng quá **60 giây** khi đang `playing`: em đó thua theo điểm đã nộp, người còn lại thắng.
- Vào lại trong 60 giây: giữ nguyên ghế.

**Dọn phòng treo:** không cần cron riêng.
- Mỗi lần gọi API phòng hoặc hàng chờ, máy chủ chuyển các phòng quá hạn của **lớp đó** sang `expired` / `finished`. Đây là dọn lười, mỗi lần tối đa 20 dòng.
- Thêm một mục vào cron có sẵn `/api/cron/retry-results` (chạy 03:00 hằng ngày) để dọn phần còn sót. Việc này sửa `vercel.json`, nên làm ở PR sau.

## 4. API đề xuất

Tất cả nằm dưới `/api/student/*` và đọc cookie `tc_student`. Không có cookie hợp lệ: **401** (xoá cookie), như S1. Lớp tắt "Luyện ở nhà": **403**. Không có database: **503**.

| Phương thức + đường dẫn | Body | Trả về | Lỗi |
|---|---|---|---|
| `POST /api/student/queue` | `{ lessonId, game }` | `{ state:'waiting', since }` hoặc `{ state:'matched', roomId }`. Ghép theo **cùng bài** (và cùng game) | 404 bài không thuộc lớp; 400 game không hợp lệ / chưa hỗ trợ 1-1; 409 `in-room` "Em đang ở một phòng khác."; **409 `class-match-open` "Lớp đang có trận cả lớp. Em vào trận với cả lớp nhé!"**; 429 |
| `DELETE /api/student/queue` | – | `{ ok:true }` (đã ghép thì trả `roomId`) | 429 |
| `GET /api/student/queue` | – | `{ state:'waiting'|'matched'|'none', roomId?, waitedSec }`. Quá 20 giây thì máy chủ tự ghép bot và trả `matched` | 429 |
| `GET /api/student/rooms/[rid]` | – | Phòng: trạng thái, game, ghế (tên gọi, sẵn sàng, điểm), `words` (chỉ khi đã `ready`), `seed`, `startsAt`, `endsAt`, `serverNow` | 404 không phải người chơi của phòng |
| `POST /api/student/rooms/[rid]/ready` | – | Phòng | 409 sai trạng thái; 409 `class-match-open` (phòng bị huỷ) |
| `POST /api/student/rooms/[rid]/progress` | `{ answered, correct }` | `{ opponent:{answered, correct} }` | 400 không hợp lý; 409 phòng không còn `playing`; 429 |
| `POST /api/student/rooms/[rid]/result` | `{ correct, total, wrongWordIds, completed }` (dạng S1) | Kết quả hai bên và thắng/thua | 400 (dùng `validateAttemptInput`); 409; 429 |
| `POST /api/student/rooms/[rid]/leave` | – | `{ ok:true }` | – |
| `GET /api/classes/[id]/rooms` (gia sư) | – | Các phòng đang mở và vừa xong của lớp | 404 lớp không phải của mình |

**Polling hay Realtime: đề xuất polling cho V1**, tái dùng broadcast có ký ở bản sau.
- **Hàng chờ:** hỏi mỗi 2 giây, tối đa 20 giây. Mỗi em khoảng 10 lần gọi.
- **Trong phòng:** hỏi `progress` mỗi 1,5–2 giây. Kéo co và đua thuyền chỉ cần số câu đúng của đối thủ, nên trễ 2 giây vẫn chấp nhận được.
- **Vì sao không dùng Realtime ngay:**
  - Gói **FREE** của Supabase giới hạn số kết nối Realtime đồng thời (khoảng 200) và số tin mỗi tháng. Khi chạy thật cần kiểm lại trang bảng giá.
  - Một lớp 30 em cộng các lớp khác cùng lúc dễ chạm trần.
  - Polling chỉ tốn lượt gọi hàm Vercel.
- Nếu sau này cần mượt hơn, dùng lại `matchBroadcast.ts` (tin đã ký, có `seq`) cho từng phòng. Mã đã có, nhưng mỗi phòng thêm 2 kết nối Realtime.

## 5. Chống gian lận tối thiểu và giới hạn tốc độ

| Rủi ro | Cách chặn (V1, học sinh tự báo điểm) |
|---|---|
| Báo điểm khống | `validateAttemptInput`: `correct ≤ total ≤ số từ`, từ sai thuộc bài. `progress` chỉ được **tăng** và không vượt `ends_at`. |
| Trả lời nhanh bất thường | Mỗi câu cần tối thiểu 1,2 giây: `answered ≤ (now − started_at) / 1,2s`. Vượt thì 400 và ghi cờ `flags` vào phòng. |
| Mở nhiều phòng để cày | Mỗi em một dòng chờ và một phòng mở; phòng cũng tính vào giới hạn 30 lần/bài/giờ của S1. |
| Vào phòng của người khác | Chỉ người ngồi ghế mới đọc được phòng (404 với người khác); lớp lấy từ cookie, không lấy từ body. |
| Gửi dồn dập | Chủ yếu giới hạn **theo từng học sinh**: `queue` 20/phút, `rooms/*` 120/phút. Theo IP chỉ là chặn thô, khoảng **3000/phút** (cả lớp dùng chung một Wi-Fi). Dùng `rateLimitShared` như S1. |
| Xếp hạng | Phòng ở nhà **không** vào bảng xếp hạng lớp (đã chốt). |

Ở S2, khi máy chủ chấm: câu hỏi sinh từ `seed`, máy chủ giữ đáp án như `sessionService`, và `progress` trở thành gửi từng câu trả lời.

## 6. Bot

- **Độ khó:**
  - Dùng lại `botPlan(seed, count, level)` của `race.ts`; tỉ lệ đúng theo cấp độ đã có sẵn.
  - Cấp độ chọn từ độ chính xác gần đây của chính em đó trong bài (`lesson_attempts`): dưới 50% → dễ; 50–80% → vừa; trên 80% → khó.
  - Chưa có lần làm nào thì chọn vừa.
- **Số câu:** kế hoạch bot có **đúng số câu của trận** (10, hoặc số từ của bài nếu ít hơn).
- **Bot hiện rõ là máy** (đã chốt):
  - Tên cố định "Bạn Máy" kèm biểu tượng robot, hiện ngay trong lúc chơi.
  - Học sinh và gia sư đều thấy rõ. Không dùng tên giả, không giấu.
- **Nhịp chơi:**
  - Máy chủ đưa ra điểm của bot theo thời gian thật, từng bước đúng nhịp `botStepTimes` (`frac` 0,15–1 của thời gian mỗi câu, không dưới 1,5 giây). Trận vì thế tự nhiên, không có kiểu trả lời tức thì.
  - Bot đúng tối đa 90%.

## 7. Giao diện (Anti làm hình; Claude làm logic)

| Màn hình | Nội dung | Có thể làm ngay bằng dữ liệu giả |
|---|---|---|
| Nút "Đấu với bạn" trên thẻ Bài (trang luyện ở nhà) | Chọn game (Kéo co / Đua thuyền) | Có: dùng `fixtures.ts` của home-practice |
| Hàng chờ | Đếm 20 giây, nút Huỷ, chữ "Đang tìm bạn cùng lớp…" | Có: giả lập "tìm thấy" sau 3 hoặc 20 giây |
| Phòng / sẵn sàng | Hai thẻ người chơi (tên gọi, hình), nút Sẵn sàng, đếm ngược 3 giây | Có: phòng giả với một bot |
| Trong trận | Dùng lại cảnh Kéo co / Đua thuyền 1-1 hiện có; thanh tiến độ của đối thủ lấy từ `progress` | Một phần: chơi thật với bot cục bộ (`botPlan`) |
| Kết quả | Thắng/thua/hoà, điểm hai bên, từ sai của mình, nút "Đấu lại" / "Về bài" | Có |
| Gia sư: phòng của lớp | Danh sách phòng đang mở và vừa xong | Có: bảng tĩnh |

Hợp đồng dữ liệu cho giao diện nên viết trước, trong `src/components/flashcard/home-practice/` (ví dụ `room-types.ts`), như S1 đã làm với `types.ts`.

## 8. Chia PR

| PR | Nội dung | File dự kiến | Migration | Rủi ro |
|---|---|---|---|---|
| **S2-A** | Logic thuần, chưa đụng database: trạng thái phòng, ghép cặp trong bộ nhớ, kiểm `progress` và nhịp trả lời, chọn độ khó bot, số câu (10 hoặc ít hơn), chuyển danh sách từ thành câu hỏi kéo co / đua thuyền; kèm test | `src/server/rooms.ts`, `roomStore.ts`, `roomStoreMemory.ts`, `tests/rooms.test.ts` | Không | Thấp |
| **S2-B** | Migration `rooms`, `room_players`, `match_queue`, hàm `room_pair`, RLS; `roomStoreDb.ts`. Hướng dẫn chạy an toàn nằm trong mô tả PR hoặc trong `docs/` (không dùng tmp/, vì tmp/ không vào commit) | `supabase/migrations/2026xxxx_rooms.sql`, `src/server/roomStoreDb.ts` | **Có** (chỉ tạo file, Đạt duyệt mới chạy) | Trung bình |
| **S2-C** | API học sinh (queue, rooms, ready, progress, result, leave) và API gia sư; chặn khi lớp có trận cả lớp mở (409); dọn lười; giới hạn tốc độ; ghi `lesson_attempts` với `source='room'` | `src/server/roomRoutes.ts`, `app/api/student/queue/…`, `app/api/student/rooms/…`, `app/api/classes/[id]/rooms` | Không (dùng S2-B) | Trung bình |
| **S2-D** | Giao diện: hàng chờ, phòng, trận 1-1, kết quả; gắn kéo co / đua thuyền với đối thủ người thật | Màn hình mới dưới `src/components/flashcard/home-practice/` và `app/student/…`, cùng phần nối với cảnh game (Anti) | Không | Cao (đụng game) |

Sau S2-D mới chuyển sang máy chủ chấm (S2-E, ngoài phạm vi này).

## 9. Đã chốt (Đạt duyệt 16/12/2026)

| # | Quyết định | Ảnh hưởng trong tài liệu |
|---|---|---|
| 1 | Trận 1-1 **cố định 10 câu** (ít hơn nếu bài có dưới 10 từ), tối đa khoảng **2,5 phút**. Kế hoạch bot dùng đúng số câu đó | Mục 3 (`playing`, `ends_at`), mục 6 |
| 2 | Bot **hiện rõ là máy**: tên "Bạn Máy" kèm biểu tượng robot, ngay trong lúc chơi; học sinh và gia sư đều thấy. Không dùng tên giả. Giữ nhịp trả lời thật và đúng tối đa 90% | Mục 2 (`nickname`), mục 6 |
| 3 | Ghép theo **cùng bài** (và cùng game) | Mục 2 (`match_queue_pair_idx`), mục 4 |
| 4 | Kết quả phòng **tính** vào `lesson_attempts` (`source='room'`) và vào đề xuất ôn tập; từ sai trong phòng vào `wrongWordIds` | Mục 3 (`finished`) |
| 5 | **Không** cho vào hàng chờ / vào phòng khi lớp đang có **trận cả lớp mở**: lỗi 409 `class-match-open` kèm thông báo tiếng Việt | Mục 3, mục 4 |

Đạt cũng duyệt 3 sửa:
- Gộp cách làm bot vào quyết định 2.
- Giới hạn theo IP khoảng 3000/phút; dựa chủ yếu vào giới hạn theo từng học sinh (mục 5).
- Hướng dẫn chạy migration S2-B nằm trong mô tả PR hoặc `docs/` (mục 8).

**Còn để ngỏ (cần làm rõ khi code S2-A):** cách biến danh sách từ của Bài thành câu hỏi cho engine kéo co / đua thuyền (mục 1, "Chưa rõ").
