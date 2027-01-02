-- Chơi một mình từ Bài, PR S1 (docs/choi-mot-minh-ke-hoach.md, Q6 + Q7 đã duyệt 19/12/2026).
-- File migration DUY NHẤT của kế hoạch. Chỉ thêm, không làm hỏng mã cũ:
--   1) lesson_attempts.source nhận thêm 'solo' (lần chơi game một mình từ Bài). Mọi dòng cũ
--      ('home', 'class', 'room') vẫn hợp lệ; mã cũ không ghi 'solo'.
--   2) lesson_attempts.session_id (text, để trống được) + chỉ mục duy nhất khi có giá trị: một
--      phiên chơi một mình chỉ ghi một lần, dù chốt hai lần hay lượt quét gửi lại. Mã cũ không ghi
--      cột này nên không đụng chỉ mục.
-- Bảng battles KHÔNG đổi: "trận ẩn của Bài" dùng các cột sẵn có (tutor_id và code để trống).
-- Chạy bằng tay trên Supabase (SQL editor), TRƯỚC khi merge PR S1. Chạy lại nhiều lần vẫn an toàn.

-- 1) Nguồn 'solo' ---------------------------------------------------------------------------------
-- Ràng buộc cũ là ràng buộc cột không đặt tên (20261216_home_lessons.sql), Postgres đặt tên
-- lesson_attempts_source_check. Bỏ rồi tạo lại với danh sách rộng hơn trong cùng một giao dịch.
begin;
alter table public.lesson_attempts drop constraint if exists lesson_attempts_source_check;
alter table public.lesson_attempts
  add constraint lesson_attempts_source_check check (source in ('home', 'class', 'room', 'solo'));
commit;

-- 2) Phiên chơi một mình ------------------------------------------------------------------------
alter table public.lesson_attempts add column if not exists session_id text;
alter table public.lesson_attempts drop constraint if exists lesson_attempts_session_id_len;
alter table public.lesson_attempts
  add constraint lesson_attempts_session_id_len check (session_id is null or char_length(session_id) between 1 and 64);
create unique index if not exists lesson_attempts_session_key
  on public.lesson_attempts (session_id) where session_id is not null;

-- Kiểm sau khi chạy (chỉ đọc):
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.lesson_attempts'::regclass and conname like 'lesson_attempts_s%';
-- select indexname from pg_indexes where tablename = 'lesson_attempts' and indexname = 'lesson_attempts_session_key';

-- Gỡ (rollback), chỉ khi chưa có dòng 'solo' nào (xoá chúng trước nếu cần):
-- drop index if exists public.lesson_attempts_session_key;
-- alter table public.lesson_attempts drop constraint if exists lesson_attempts_session_id_len;
-- alter table public.lesson_attempts drop column if exists session_id;
-- alter table public.lesson_attempts drop constraint if exists lesson_attempts_source_check;
-- alter table public.lesson_attempts add constraint lesson_attempts_source_check check (source in ('home', 'class', 'room'));
