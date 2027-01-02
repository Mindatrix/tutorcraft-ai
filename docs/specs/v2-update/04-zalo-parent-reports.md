# SPEC 04: Thẻ Zalo cho phụ huynh (việc A7)

## Chọn mẫu (`src/server/v2/report-builder.ts`), theo thứ tự
1. `missed_homework`: làm dưới 50% bài hoặc 0 câu. Hiện "Bài tập X/Y", không hiện 0%.
2. `foundation_recovery`: đúng dưới 60% hoặc từ 5 mục yếu. Gom theo tag nếu có, hiện 2 mục ưu tiên.
3. `hesitant_week`: đúng từ 60% và từ 2 mục fragile hoặc near_miss. Tối đa 2 từ H cao nhất kèm lý do.
4. `good_week`: khối hai là "Bước tiếp theo".

Đoạn nhận xét dưới 60 chữ, có số liệu, sinh bằng mẫu câu (không dùng AI). Câu chốt tối đa 18 chữ, 2–3 gợi ý mỗi mẫu, gia sư sửa được.
Thẻ không có QR, voice, điểm H, đoạn dài.

## Ảnh
- `GET /api/v2/reports/[id]/image`, `next/og`, 1080×1350, chỉ Flexbox, nhúng Be Vietnam Pro, chữ từ 28px. Cần thêm file phông Be Vietnam Pro `.ttf` riêng cho `next/og` (phông nạp bằng `next/font` trong `app/layout.tsx` không dùng được ở đây).
- `requireTutor`, đúng gia sư của báo cáo. `Cache-Control: private, no-store` (thẻ có tên trẻ em).
- Máy khách tải ảnh bằng fetch kèm token rồi: chia sẻ (`navigator.share`), sao chép, hoặc tải về. Luôn có nút tải về. Ghi `shared_via_zalo_at`.

## Màn xem trước
Màn mới bằng component sẵn có, mở từ trang lớp.

## Nghiệm thu
Tiếng Việt đủ dấu, đọc trong 3 giây. Gia sư khác nhận 403 hoặc 404. Thử dán vào Zalo trên điện thoại và máy tính (chủ dự án).
