# SPEC 05: Writing và voice note (DỜI, không làm trong Mốc A)

Lý do: điều khoản Gemini, chi phí AI, quyết định 09/12 (Writing chưa dùng AI), bài viết còn lưu trong trình duyệt.

Khi mở lại:
- Bài viết lên máy chủ trước: bảng `writing_submissions` (`student_id → students`, `lesson_id` thay `assignment_id`, trạng thái submitted / ai_drafted / tutor_approved).
- AI chỉ nháp, gia sư chốt. Chọn nhà cung cấp cho phép người dưới 18, báo rõ là AI, chống chèn lệnh, trần chi phí, hạn mức theo gói.
- Voice 10–15 giây (webm/opus, mp4 cho iOS), presigned PUT lên R2 riêng tư, tối đa 200KB, hạn 5 phút, xóa sau 90 ngày, cần đồng ý phụ huynh.
