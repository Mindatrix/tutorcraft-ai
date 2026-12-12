-- Tài khoản học sinh theo lớp (nhánh feat/student-accounts, bước A, 07/12/2026).
-- CHƯA ÁP. Chủ dự án duyệt rồi mới chạy. Thiết kế: docs/student-accounts-design.md.
--
--   classes   một lớp của một gia sư, có mã lớp (6 ký tự) để học sinh đăng nhập.
--   students  học sinh của một lớp: tên gọi (biệt danh), PIN dạng băm scrypt, đếm lần sai, khoá tạm.
--             Không có email hay thông tin cá nhân nào khác.
--
-- Quyền (RLS):
--   - gia sư (authenticated) chỉ thấy và sửa lớp của mình, và học sinh trong lớp của mình;
--     cột pin_hash KHÔNG cấp cho trình duyệt (chỉ máy chủ đọc được);
--   - học sinh không có tài khoản Supabase: mọi việc của học sinh đi qua API của máy chủ (service
--     role) bằng cookie đăng nhập niêm phong, chỉ mở được dữ liệu của chính em đó;
--   - anon: không có chính sách nào, không đọc được gì.
--
-- Hoàn tác: khối "HOÀN TÁC" ở cuối file (đang để trong chú thích).

-- ---------------------------------------------------------------------------------------------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  code text not null check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index if not exists classes_code_key on public.classes (code);
create index if not exists classes_tutor_idx on public.classes (tutor_id, created_at desc);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  -- Tên gọi như gia sư gõ (NFC, tối đa 24 ký tự); name_key = chữ thường, giữ dấu, dùng khi đăng nhập.
  nickname text not null check (char_length(nickname) between 1 and 24),
  name_key text not null check (char_length(name_key) between 1 and 24),
  -- "scrypt$N$r$p$salt$hash" (src/server/studentAccounts.ts). Không bao giờ lưu PIN gốc.
  pin_hash text not null check (pin_hash like 'scrypt$%'),
  failed_attempts smallint not null default 0 check (failed_attempts between 0 and 100),
  locked_until timestamptz,
  -- Tăng khi cấp PIN mới: mọi cookie cũ hết hiệu lực.
  session_version integer not null default 0,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  unique (class_id, name_key)
);
create index if not exists students_class_idx on public.students (class_id, created_at);

comment on table public.classes is 'Lớp của gia sư (mã lớp để học sinh đăng nhập). RLS: gia sư chỉ thấy lớp của mình; học sinh đi qua API (service role).';
comment on table public.students is 'Học sinh theo lớp: tên gọi + PIN băm scrypt, đếm sai và khoá tạm. Không lưu email hay thông tin cá nhân khác. RLS: gia sư của lớp; pin_hash chỉ máy chủ đọc.';

-- ---------------------------------------------------------------------------------------------
-- RLS
alter table public.classes enable row level security;
alter table public.students enable row level security;

drop policy if exists classes_tutor_all on public.classes;
create policy classes_tutor_all on public.classes for all to authenticated
  using (tutor_id = (select auth.uid()))
  with check (tutor_id = (select auth.uid()));

drop policy if exists students_tutor_all on public.students;
create policy students_tutor_all on public.students for all to authenticated
  using (exists (select 1 from public.classes c where c.id = class_id and c.tutor_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = class_id and c.tutor_id = (select auth.uid())));

-- Cột: trình duyệt (anon, authenticated) không bao giờ đọc hay ghi pin_hash, số lần sai, khoá.
revoke all on public.students from anon, authenticated;
grant select (id, class_id, nickname, last_login_at, locked_until, created_at) on public.students to authenticated;
grant delete on public.students to authenticated;
revoke all on public.classes from anon;

-- ---------------------------------------------------------------------------------------------
-- Một lần PIN sai, đếm trong một câu lệnh (nhiều lần thử cùng lúc không lọt qua giới hạn).
-- Khoá đã hết hạn thì đếm lại từ 1. Chỉ service role gọi được.
create or replace function public.student_pin_failed(p_student uuid, p_max integer, p_lock_seconds integer)
returns table (failed_attempts smallint, locked_until timestamptz)
language sql
security definer
set search_path = public
as $$
  update public.students s
  set failed_attempts = least(100, case when s.locked_until is not null and s.locked_until <= now() then 1 else s.failed_attempts + 1 end),
      locked_until = case
        when (case when s.locked_until is not null and s.locked_until <= now() then 1 else s.failed_attempts + 1 end) >= p_max
          then now() + make_interval(secs => p_lock_seconds)
        when s.locked_until is not null and s.locked_until <= now() then null
        else s.locked_until
      end
  where s.id = p_student
  returning s.failed_attempts, s.locked_until;
$$;

-- PIN mới: xoá đếm sai, mở khoá, tăng session_version (đăng xuất mọi máy). Chỉ service role.
create or replace function public.student_set_pin(p_student uuid, p_hash text)
returns setof public.students
language sql
security definer
set search_path = public
as $$
  update public.students s
  set pin_hash = p_hash, failed_attempts = 0, locked_until = null, session_version = s.session_version + 1
  where s.id = p_student
  returning s.*;
$$;

revoke all on function public.student_pin_failed(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.student_set_pin(uuid, text) from public, anon, authenticated;
grant execute on function public.student_pin_failed(uuid, integer, integer) to service_role;
grant execute on function public.student_set_pin(uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- HOÀN TÁC (chạy tay nếu cần gỡ; xoá luôn mọi lớp và học sinh đã tạo):
--
-- drop function if exists public.student_set_pin(uuid, text);
-- drop function if exists public.student_pin_failed(uuid, integer, integer);
-- drop table if exists public.students;
-- drop table if exists public.classes;
