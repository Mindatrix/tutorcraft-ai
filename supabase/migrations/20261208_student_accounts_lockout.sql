-- Tài khoản học sinh, bước B (nhánh feat/student-accounts, 08/12/2026).
-- CHƯA ÁP. Chủ dự án duyệt rồi mới chạy. Chạy SAU 20261207_student_accounts.sql (đã áp).
--
-- Vì sao cần:
--   1. Khoá tăng dần: 5 lần sai khoá 15 phút, 10 lần khoá 60 phút, 15 lần khoá đến khi gia sư mở.
--      Đếm KHÔNG về 0 khi hết khoá; chỉ về 0 khi đăng nhập đúng, gia sư mở khoá hoặc cấp PIN mới.
--      Lần sai gần nhất đã quá 24 giờ thì đếm lại từ 1. Cần biết lúc sai gần nhất: cột last_failed_at.
--      Hàm cũ student_pin_failed đếm lại từ 1 khi hết khoá: thay bằng student_login_failed.
--   2. "Đăng xuất mọi thiết bị" mà không đổi PIN: tăng session_version trong một câu lệnh.
--   3. Cấp PIN mới cũng xoá last_failed_at.
-- Mọi mốc thời gian lấy now() của cơ sở dữ liệu.
-- "Khoá đến khi gia sư mở" = locked_until 'infinity'.
-- Hoàn tác: khối "HOÀN TÁC" ở cuối file.

alter table public.students add column if not exists last_failed_at timestamptz;

comment on column public.students.last_failed_at is 'Lần nhập PIN sai gần nhất (giờ DB). Quá 24 giờ thì đếm sai lại từ 1.';
comment on column public.students.locked_until is 'Khoá đến lúc nào; ''infinity'' = khoá đến khi gia sư mở.';
comment on column public.students.name_key is 'Khoá so khớp tên: bỏ dấu, đ thành d, chữ thường, gộp khoảng trắng (src/engine/nameKey.ts).';

-- Một lần PIN sai, đếm trong một câu lệnh (khoá dòng), theo giờ DB.
create or replace function public.student_login_failed(p_student uuid)
returns table (failed_attempts smallint, locked_until timestamptz, last_failed_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_n integer;
begin
  select case
           when s.last_failed_at is null or s.last_failed_at < now() - interval '24 hours' then 1
           else s.failed_attempts + 1
         end
    into v_n
    from public.students s
   where s.id = p_student
   for update;
  if not found then
    return;
  end if;
  v_n := least(v_n, 100);
  return query
    update public.students s
       set failed_attempts = v_n,
           last_failed_at = now(),
           locked_until = case
             when v_n >= 15 then 'infinity'::timestamptz
             when v_n = 10 then now() + interval '60 minutes'
             when v_n = 5 then now() + interval '15 minutes'
             else s.locked_until
           end
     where s.id = p_student
    returning s.failed_attempts::smallint, s.locked_until, s.last_failed_at;
end;
$$;

-- PIN mới: xoá đếm sai, mở khoá, tăng session_version (đăng xuất mọi máy).
create or replace function public.student_set_pin(p_student uuid, p_hash text)
returns setof public.students
language sql
security definer
set search_path = public
as $$
  update public.students s
     set pin_hash = p_hash, failed_attempts = 0, locked_until = null, last_failed_at = null,
         session_version = s.session_version + 1
   where s.id = p_student
  returning s.*;
$$;

-- Đăng xuất mọi thiết bị, giữ PIN.
create or replace function public.student_bump_session(p_student uuid)
returns setof public.students
language sql
security definer
set search_path = public
as $$
  update public.students s
     set session_version = s.session_version + 1
   where s.id = p_student
  returning s.*;
$$;

revoke all on function public.student_login_failed(uuid) from public, anon, authenticated;
revoke all on function public.student_set_pin(uuid, text) from public, anon, authenticated;
revoke all on function public.student_bump_session(uuid) from public, anon, authenticated;
grant execute on function public.student_login_failed(uuid) to service_role;
grant execute on function public.student_set_pin(uuid, text) to service_role;
grant execute on function public.student_bump_session(uuid) to service_role;

-- Hàm cũ (đếm lại từ 1 khi hết khoá) không còn dùng.
drop function if exists public.student_pin_failed(uuid, integer, integer);

-- ---------------------------------------------------------------------------------------------
-- HOÀN TÁC (chạy tay nếu cần gỡ bước B; về lại đúng trạng thái sau 20261207):
--
-- drop function if exists public.student_login_failed(uuid);
-- drop function if exists public.student_bump_session(uuid);
-- create or replace function public.student_set_pin(p_student uuid, p_hash text)
-- returns setof public.students language sql security definer set search_path = public as $$
--   update public.students s
--   set pin_hash = p_hash, failed_attempts = 0, locked_until = null, session_version = s.session_version + 1
--   where s.id = p_student returning s.*;
-- $$;
-- -- (student_pin_failed: chạy lại khối tạo hàm đó trong 20261207_student_accounts.sql, kể cả revoke/grant)
-- alter table public.students drop column if exists last_failed_at;
