# S2-B: chạy migration phòng chơi 1-1

**Đã áp trên Supabase thật ngày 16/12/2026 (đã đổi tên ràng buộc thành rooms_bot_flag_check để tránh trùng tên). Không chạy lại.**

File: `supabase/migrations/20261218_rooms.sql` (bản trên repo khớp với bản đã chạy).

**Kết quả kiểm tra đã đạt (16/12/2026, 24 dòng):**
- Số cột: `match_queue` 7, `room_players` 12, `rooms` 19.
- 2 policy: `rooms_tutor_read`, `room_players_tutor_read` (SELECT cho authenticated).
- 2 hàm `room_pair`, `room_match_bot` là security definer, `search_path` rỗng; chỉ `service_role` gọi được.
- `anon` không có quyền gì trên ba bảng.
- 11 chỉ mục.
- Bảng mới trống: 0 / 0 / 0.

Lỗi gặp khi chạy bản đầu: ràng buộc đặt tên `rooms_bot_difficulty_check` trùng tên Postgres tự đặt cho `check` ở cột `bot_difficulty` (lỗi 42710). Test `tests/roomStoreDb.test.ts` giờ kiểm trùng tên ràng buộc và chỉ mục trong file.

Phần dưới giữ lại để tham khảo (cách chạy, câu kiểm tra, hoàn tác).

## Migration này làm gì

- Thêm ba bảng mới: `rooms`, `room_players`, `match_queue`.
- Thêm một cột nullable `lesson_attempts.room_id`. Các dòng cũ để trống, không viết lại bảng.
- Thêm hai hàm security definer, chỉ `service_role` gọi được:
  - `room_pair`: ghép cặp hoặc cho vào hàng chờ;
  - `room_match_bot`: mở phòng với bot.
- Bật RLS trên ba bảng mới:
  - gia sư chỉ đọc phòng và người chơi của lớp mình;
  - `anon` và gia sư không thấy hàng chờ;
  - chỉ `service_role` ghi.
- Không đổi hay xoá gì có sẵn. Chạy lại lần hai vẫn an toàn.

## Trước khi chạy

1. Kiểm tra hai migration trước đã áp: `20261216_home_lessons.sql` và `20261217_class_roster_visible.sql`. Câu kiểm tra 0 bên dưới phải ra `t`.
2. Không cần sao lưu dữ liệu cũ, vì migration chỉ thêm.

## Các bước

1. Mở Supabase Dashboard, chọn dự án, vào **SQL Editor**, bấm **New query**.
2. Mở file `supabase/migrations/20261218_rooms.sql`, chép **toàn bộ** và dán vào. Khối HOÀN TÁC ở cuối đã nằm trong chú thích nên sẽ không chạy.
3. Bấm **Run**. Kết quả đúng là `Success. No rows returned`.
4. Nếu báo lỗi: cả file nằm trong `begin; … commit;` nên không có gì được ghi. Chép nguyên câu lỗi gửi Claude, đừng sửa file tại chỗ.
5. Chạy lần lượt các câu kiểm tra bên dưới. SQL Editor chỉ hiện kết quả của câu cuối, nên mỗi lần chỉ dán và chạy **một câu**.

## Câu kiểm tra (mỗi câu một lần chạy)

**0. Migration S1 đã áp (chạy trước, khi chưa áp S2-B)**: ra `t`.

```sql
select exists (select 1 from pg_constraint where conname = 'lessons_id_class_key') as s1_ready;
```

**1. Ba bảng có đủ và bật RLS**: ra 3 dòng, cột `rls` đều là `t`.

```sql
select relname, relrowsecurity as rls
from pg_class
where relnamespace = 'public'::regnamespace and relname in ('rooms', 'room_players', 'match_queue')
order by relname;
```

**2. Số cột mỗi bảng**: `match_queue` 7, `room_players` 12, `rooms` 19.

```sql
select table_name, count(*) as columns
from information_schema.columns
where table_schema = 'public' and table_name in ('rooms', 'room_players', 'match_queue')
group by table_name
order by table_name;
```

**3. Cột mới của lesson_attempts**: ra 1 dòng `room_id | YES | uuid`.

```sql
select column_name, is_nullable, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'lesson_attempts' and column_name = 'room_id';
```

**4. Policy**: ra 2 dòng, `room_players_tutor_read` và `rooms_tutor_read`, cả hai `SELECT` cho `{authenticated}`. `match_queue` không có policy nào, đúng như thiết kế.

```sql
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename in ('rooms', 'room_players', 'match_queue')
order by tablename, policyname;
```

**5. Hai hàm là security definer và có search_path cố định**: ra 2 dòng, `prosecdef` là `t`, `proconfig` là `{search_path=""}`.

```sql
select proname, prosecdef, proconfig
from pg_proc
where pronamespace = 'public'::regnamespace and proname in ('room_pair', 'room_match_bot')
order by proname;
```

**6. Ai gọi được hai hàm**: mỗi dòng `anon = f`, `authenticated = f`, `service_role = t`.

```sql
select proname,
       has_function_privilege('anon', oid, 'execute') as anon,
       has_function_privilege('authenticated', oid, 'execute') as authenticated,
       has_function_privilege('service_role', oid, 'execute') as service_role
from pg_proc
where pronamespace = 'public'::regnamespace and proname in ('room_pair', 'room_match_bot')
order by proname;
```

**7. Quyền trên bảng của anon và gia sư**: ra đúng 2 dòng, `room_players | authenticated | SELECT` và `rooms | authenticated | SELECT`. Không có dòng nào của `anon` hay `match_queue`.

```sql
select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('rooms', 'room_players', 'match_queue')
  and grantee in ('anon', 'authenticated')
group by table_name, grantee
order by table_name, grantee;
```

**8. Chỉ mục**: ra 11 dòng.
- `lesson_attempts_room_idx`
- `match_queue_pair_idx`, `match_queue_pkey`, `match_queue_room_idx`
- `room_players_pkey`, `room_players_room_student_key`, `room_players_student_idx`
- `rooms_class_status_idx`, `rooms_lesson_class_idx`, `rooms_open_expiry_idx`, `rooms_pkey`

```sql
select indexname
from pg_indexes
where schemaname = 'public'
  and (tablename in ('rooms', 'room_players', 'match_queue') or indexname = 'lesson_attempts_room_idx')
order by indexname;
```

**9. Bảng mới còn trống**: ra `0 | 0 | 0`.

```sql
select (select count(*) from public.rooms) as rooms,
       (select count(*) from public.room_players) as players,
       (select count(*) from public.match_queue) as queue;
```

## Hoàn tác (rollback)

Chỉ chạy khi Đạt quyết định. Hoàn tác sẽ **mất mọi phòng và hàng chờ** tạo sau khi áp, và mất cột `lesson_attempts.room_id`. Các lần luyện vẫn còn nguyên.

1. Nếu muốn giữ dữ liệu phòng: vào Table Editor, xuất CSV `rooms` và `room_players` trước.
2. Dán và chạy khối sau trong SQL Editor (khối này cũng nằm ở cuối file migration, dạng chú thích):

```sql
begin;
drop function if exists public.room_match_bot(uuid, jsonb, jsonb);
drop function if exists public.room_pair(jsonb, uuid, jsonb, jsonb);
drop index if exists public.lesson_attempts_room_idx;
alter table public.lesson_attempts drop column if exists room_id;
drop table if exists public.match_queue;
drop table if exists public.room_players;
drop table if exists public.rooms;
commit;
```

3. Kiểm tra lại bằng câu 1: phải ra 0 dòng.

## Sau khi áp

- Phần mã (S2-B) chưa nối vào route nào. S2-C mới làm API, nên áp xong chưa có gì thay đổi với người dùng.
- `roomStore()` (trong `src/server/roomStoreDb.ts`) chọn Supabase khi có khoá. Không có khoá thì dùng bộ nhớ, giống phần tài khoản học sinh.
