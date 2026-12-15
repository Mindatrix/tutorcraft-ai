-- Danh sách tên khi đăng nhập (S1 phần B2, nhánh feat/s1-may-chu-b2, 16/12/2026).
-- CHƯA ÁP. Chủ dự án duyệt rồi mới chạy. Các bước chạy an toàn: tmp/s1-chay-migration.md (không commit).
--
--   classes.roster_visible  gia sư cho phép học sinh CHỌN TÊN từ danh sách khi đăng nhập (sau khi nhập
--                           đúng mã lớp). MẶC ĐỊNH BẬT. Tắt thì học sinh gõ tên như cũ.
--
-- Chỉ THÊM một cột có hằng số mặc định (Postgres 11+ chỉ đổi metadata, không viết lại bảng).
-- Code đọc cột này theo kiểu "không có = bật" nên chạy code trước migration vẫn an toàn; chỉ thao
-- tác bật/tắt của gia sư ghi vào cột, và thao tác đó báo lỗi cho tới khi migration được áp.
-- Phiên bản 20261217 (không phải 20261216) vì Supabase CLI coi phần số là phiên bản, phải duy nhất.

begin;

alter table public.classes
  add column if not exists roster_visible boolean not null default true;

commit;

-- HOÀN TÁC (chỉ khi chủ dự án quyết định; mất các lựa chọn tắt danh sách đã lưu):
--
-- begin;
-- alter table public.classes drop column if exists roster_visible;
-- commit;
