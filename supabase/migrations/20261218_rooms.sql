-- Phòng chơi 1-1 và hàng chờ ghép trận (S2 phần B, nhánh feat/s2b-migration-phong, 18/12/2026).
-- CHƯA ÁP. Chủ dự án duyệt rồi mới chạy. Các bước chạy và câu kiểm tra: docs/s2b-chay-migration.md.
-- Thiết kế: docs/s2-phong-choi-thiet-ke.md (mục 2, 3, 5, 6).
--
-- THỨ TỰ CHẠY: sau 20261216_home_lessons.sql (cần bảng lessons, khoá (id, class_id), bảng
-- lesson_attempts) và 20261217_class_roster_visible.sql. Cần sẵn classes, students, profiles.
--
--   rooms           một phòng 1-1: ảnh chụp từ của bài, seed (câu hỏi và nhịp bot sinh từ đây),
--                   trạng thái, thời điểm, kết quả. Mã game = lessons.game đã chuẩn hoá
--                   (tug_of_war | kayak_rush); database chỉ giới hạn độ dài, API kiểm danh sách.
--   room_players    hai ghế của phòng (ghế 1, ghế 2). student_id null = bot "Bạn Máy".
--   match_queue     hàng chờ, mỗi học sinh tối đa một dòng; room_id có giá trị khi đã ghép.
--   lesson_attempts.room_id  (cột mới, nullable) lần luyện nào đến từ phòng nào. match_id cũ trỏ
--                   tới trận cả lớp (matches), nên phòng 1-1 cần cột riêng.
--   room_pair       hàm security definer: ghép hai học sinh cùng lớp, cùng bài, cùng game (người
--                   chờ lâu nhất trước) HOẶC đưa em vào hàng chờ, trong một giao dịch.
--   room_match_bot  hàm security definer: em chờ một mình quá 20 giây thì mở phòng với bot.
--
-- Chỉ THÊM: ba bảng mới, một cột nullable (Postgres 11+ chỉ đổi metadata), hai hàm. Không đổi hay
-- xoá cột, bảng, dữ liệu cũ. Chạy lại nhiều lần vẫn an toàn (if not exists / or replace).
--
-- Quyền (RLS): học sinh KHÔNG phải người dùng Supabase Auth; mọi thao tác của học sinh đi qua API
-- bằng service role, như S1. Gia sư (authenticated) chỉ ĐỌC phòng và người chơi của lớp mình.
-- Hàng chờ: không ai ngoài service role. anon: không có quyền nào.

begin;

-- 1) Phòng ----------------------------------------------------------------------------------------
create table if not exists public.rooms (
  id             uuid primary key default gen_random_uuid(),
  class_id       uuid not null references public.classes(id) on delete cascade,
  lesson_id      uuid not null,
  game           text not null check (char_length(game) between 1 and 40),
  words          jsonb not null check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) between 1 and 200),
  seed           text not null check (char_length(seed) between 1 and 100),
  status         text not null default 'waiting'
                 check (status in ('waiting', 'ready', 'playing', 'finished', 'cancelled', 'expired')),
  has_bot        boolean not null default false,
  bot_difficulty text check (bot_difficulty in ('easy', 'medium', 'hard')),
  question_count smallint not null check (question_count between 1 and 50),
  created_at     timestamptz not null default now(),
  ready_at       timestamptz,
  started_at     timestamptz,
  ends_at        timestamptz,
  finished_at    timestamptz,
  expires_at     timestamptz not null,
  cancel_reason  text check (cancel_reason in ('not-ready', 'left', 'class-match-open')),
  winner_seat    smallint check (winner_seat in (1, 2)),
  end_reason     text check (end_reason in ('score', 'disconnect', 'left', 'time')),
  constraint rooms_bot_difficulty_check check (has_bot = (bot_difficulty is not null)),
  constraint rooms_lesson_class_fkey foreign key (lesson_id, class_id)
    references public.lessons (id, class_id) on delete cascade
);
create index if not exists rooms_class_status_idx on public.rooms (class_id, status, created_at);
create index if not exists rooms_open_expiry_idx on public.rooms (expires_at)
  where status in ('waiting', 'ready', 'playing');
create index if not exists rooms_lesson_class_idx on public.rooms (lesson_id, class_id);

-- 2) Người chơi -----------------------------------------------------------------------------------
create table if not exists public.room_players (
  room_id        uuid not null references public.rooms(id) on delete cascade,
  seat           smallint not null check (seat in (1, 2)),
  student_id     uuid references public.students(id) on delete cascade,  -- null = bot
  nickname       text not null check (char_length(nickname) between 1 and 40),
  is_bot         boolean not null default false,
  ready_at       timestamptz,
  last_seen_at   timestamptz not null default now(),
  left_at        timestamptz,
  answered       integer not null default 0 check (answered between 0 and 50),
  correct        integer not null default 0 check (correct >= 0),
  wrong_word_ids text[] not null default '{}' check (cardinality(wrong_word_ids) <= 200),
  finished_at    timestamptz,
  primary key (room_id, seat),
  constraint room_players_correct_le_answered check (correct <= answered),
  constraint room_players_bot_check check (is_bot = (student_id is null)),
  constraint room_players_room_student_key unique (room_id, student_id)
);
-- "Một em chỉ một phòng đang mở" do API giữ (kèm hàm khoá dòng); chỉ mục duy nhất không lọc được
-- theo trạng thái của bảng rooms.
create index if not exists room_players_student_idx on public.room_players (student_id, room_id)
  where student_id is not null;

-- 3) Hàng chờ -------------------------------------------------------------------------------------
create table if not exists public.match_queue (
  student_id  uuid primary key references public.students(id) on delete cascade,
  class_id    uuid not null references public.classes(id) on delete cascade,
  lesson_id   uuid not null,
  game        text not null check (char_length(game) between 1 and 40),
  nickname    text not null check (char_length(nickname) between 1 and 40),
  enqueued_at timestamptz not null default now(),
  room_id     uuid references public.rooms(id) on delete set null,
  constraint match_queue_lesson_class_fkey foreign key (lesson_id, class_id)
    references public.lessons (id, class_id) on delete cascade
);
create index if not exists match_queue_pair_idx on public.match_queue (class_id, lesson_id, game, enqueued_at)
  where room_id is null;
create index if not exists match_queue_room_idx on public.match_queue (room_id) where room_id is not null;

-- 4) Lần luyện từ phòng ---------------------------------------------------------------------------
-- Nullable: lần luyện ở nhà và trận cả lớp để trống. Phòng bị dọn thì giữ lần luyện, chỉ bỏ liên kết.
alter table public.lesson_attempts
  add column if not exists room_id uuid references public.rooms(id) on delete set null;
create index if not exists lesson_attempts_room_idx on public.lesson_attempts (room_id) where room_id is not null;

-- 5) Ghép cặp (một giao dịch) ---------------------------------------------------------------------
-- p_entry: dòng hàng chờ của em (student_id, class_id, lesson_id, game, nickname, enqueued_at).
-- p_other: em chờ lâu nhất mà API vừa đọc thấy (null nếu không thấy); p_room, p_players: phòng API
-- đã dựng sẵn cho cặp đó. Trả về:
--   'waiting'  không có ai chờ: em vào hàng chờ (thay dòng cũ của em).
--   'matched'  đúng người API thấy vẫn đang chờ: tạo phòng + hai ghế, hai dòng hàng chờ trỏ tới phòng.
--   'retry'    người chờ lâu nhất đã khác (bị ghép mất, hoặc vừa có người vào): API đọc lại, dựng lại.
-- Khoá tư vấn theo (lớp, bài, game) xếp hàng các lần gọi cùng nhóm, để hai em vào cùng lúc luôn thấy
-- nhau; `for update skip locked` bỏ qua dòng đang bị room_match_bot giữ.
create or replace function public.room_pair(p_entry jsonb, p_other uuid, p_room jsonb, p_players jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid := (p_entry ->> 'student_id')::uuid;
  v_class   uuid := (p_entry ->> 'class_id')::uuid;
  v_lesson  uuid := (p_entry ->> 'lesson_id')::uuid;
  v_game    text := p_entry ->> 'game';
  v_found   uuid;
  v_room    uuid;
begin
  if v_student is null or v_class is null or v_lesson is null or v_game is null then
    raise exception 'room_pair: bad entry';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_class::text || ':' || v_lesson::text || ':' || v_game, 0));

  select q.student_id into v_found
    from public.match_queue q
   where q.class_id = v_class and q.lesson_id = v_lesson and q.game = v_game
     and q.room_id is null and q.student_id <> v_student
   order by q.enqueued_at, q.student_id
   limit 1
   for update skip locked;

  if v_found is null then
    insert into public.match_queue (student_id, class_id, lesson_id, game, nickname, enqueued_at, room_id)
    values (v_student, v_class, v_lesson, v_game, p_entry ->> 'nickname', (p_entry ->> 'enqueued_at')::timestamptz, null)
    on conflict (student_id) do update
      set class_id = excluded.class_id, lesson_id = excluded.lesson_id, game = excluded.game,
          nickname = excluded.nickname, enqueued_at = excluded.enqueued_at, room_id = null;
    return 'waiting';
  end if;

  if p_other is null or p_room is null or p_players is null or v_found <> p_other then
    return 'retry';
  end if;

  v_room := (p_room ->> 'id')::uuid;
  if v_room is null
     or (p_room ->> 'class_id')::uuid is distinct from v_class
     or (p_room ->> 'lesson_id')::uuid is distinct from v_lesson
     or (p_room ->> 'game') is distinct from v_game
     or jsonb_typeof(p_players) <> 'array'
     or (select count(*) from jsonb_array_elements(p_players) p
          where (p ->> 'student_id')::uuid in (v_student, v_found)) <> 2 then
    raise exception 'room_pair: room does not fit the pair';
  end if;

  insert into public.rooms select * from jsonb_populate_record(null::public.rooms, p_room);
  insert into public.room_players select * from jsonb_populate_recordset(null::public.room_players, p_players);

  insert into public.match_queue (student_id, class_id, lesson_id, game, nickname, enqueued_at, room_id)
  values (v_student, v_class, v_lesson, v_game, p_entry ->> 'nickname', (p_entry ->> 'enqueued_at')::timestamptz, v_room)
  on conflict (student_id) do update
    set class_id = excluded.class_id, lesson_id = excluded.lesson_id, game = excluded.game,
        nickname = excluded.nickname, enqueued_at = excluded.enqueued_at, room_id = excluded.room_id;
  update public.match_queue set room_id = v_room where student_id = v_found;
  return 'matched';
end;
$$;

-- Em vẫn đang chờ (chưa ghép) thì tạo phòng với bot và trỏ dòng hàng chờ tới phòng: true.
-- Đã ghép hoặc đã rời hàng chờ: false, không đổi gì.
create or replace function public.room_match_bot(p_student uuid, p_room jsonb, p_players jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.match_queue;
  v_room  uuid := (p_room ->> 'id')::uuid;
begin
  select * into v_entry from public.match_queue where student_id = p_student for update;
  if not found or v_entry.room_id is not null then
    return false;
  end if;

  if v_room is null
     or (p_room ->> 'class_id')::uuid is distinct from v_entry.class_id
     or (p_room ->> 'lesson_id')::uuid is distinct from v_entry.lesson_id
     or (p_room ->> 'game') is distinct from v_entry.game
     or coalesce((p_room ->> 'has_bot')::boolean, false) is not true
     or jsonb_typeof(p_players) <> 'array'
     or (select count(*) from jsonb_array_elements(p_players) p
          where (p ->> 'student_id')::uuid = p_student) <> 1 then
    raise exception 'room_match_bot: room does not fit the entry';
  end if;

  insert into public.rooms select * from jsonb_populate_record(null::public.rooms, p_room);
  insert into public.room_players select * from jsonb_populate_recordset(null::public.room_players, p_players);
  update public.match_queue set room_id = v_room where student_id = p_student;
  return true;
end;
$$;

revoke all on function public.room_pair(jsonb, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.room_match_bot(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.room_pair(jsonb, uuid, jsonb, jsonb) to service_role;
grant execute on function public.room_match_bot(uuid, jsonb, jsonb) to service_role;

-- 6) RLS ------------------------------------------------------------------------------------------
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.match_queue enable row level security;

-- Gia sư chỉ ĐỌC phòng và người chơi của lớp mình; chỉ service role (API) ghi.
drop policy if exists rooms_tutor_read on public.rooms;
create policy rooms_tutor_read on public.rooms for select to authenticated
  using (exists (select 1 from public.classes c where c.id = rooms.class_id and c.tutor_id = (select auth.uid())));

drop policy if exists room_players_tutor_read on public.room_players;
create policy room_players_tutor_read on public.room_players for select to authenticated
  using (exists (
    select 1 from public.rooms r join public.classes c on c.id = r.class_id
     where r.id = room_players.room_id and c.tutor_id = (select auth.uid())
  ));
-- match_queue: không có policy nào, nên authenticated và anon không thấy dòng nào.

revoke all on public.rooms from anon;
revoke all on public.room_players from anon;
revoke all on public.match_queue from anon;
revoke all on public.rooms from authenticated;
revoke all on public.room_players from authenticated;
revoke all on public.match_queue from authenticated;
grant select on public.rooms to authenticated;
grant select on public.room_players to authenticated;
grant select, insert, update, delete on public.rooms to service_role;
grant select, insert, update, delete on public.room_players to service_role;
grant select, insert, update, delete on public.match_queue to service_role;

commit;

-- HOÀN TÁC (chỉ chạy khi chủ dự án quyết định; MẤT mọi phòng và hàng chờ tạo sau khi áp; các lần
-- luyện vẫn còn, chỉ mất cột room_id). Sao lưu trước theo docs/s2b-chay-migration.md.
--
-- begin;
-- drop function if exists public.room_match_bot(uuid, jsonb, jsonb);
-- drop function if exists public.room_pair(jsonb, uuid, jsonb, jsonb);
-- drop index if exists public.lesson_attempts_room_idx;
-- alter table public.lesson_attempts drop column if exists room_id;
-- drop table if exists public.match_queue;
-- drop table if exists public.room_players;
-- drop table if exists public.rooms;
-- commit;
