# SPEC 00: Luật, đường dẫn, audit

## Đường dẫn (kho thật)
- API: `app/api/v2/`. Máy chủ: `src/server/v2/`. Client: `src/client/`. Component: `src/components/`.
- Không có `src/app`, `src/lib`, `src/hooks`. Alias `@/*` trỏ gốc kho. Next 16: dùng `proxy.ts`, đọc `AGENTS.md`.
- Nhánh: `feat/v2-...` tách từ `origin/feat/gop`, PR vào `feat/gop`.

## Có sẵn, dùng lại, không dựng song song
- `profiles` (gia sư, id = auth user), `classes`, `students` (PIN, cookie `tc_student`), `lessons` (bài giao, thay cho `assignments`), `lesson_attempts`, `battles`, `battle_sessions`, `rate_limits`.
- `requireTutor(req)` trong `src/server/auth.ts`; service role trong `src/server/supabase-server.ts`.

## A1: Audit chỉ đọc, xuất `docs/audit-phase0.md`
1. Câu SQL chỉ đọc liệt kê bảng, cột, policy, hàm trên bản thật (chủ dự án dán và gửi kết quả). Migration nào trong `supabase/migrations/` chưa chạy.
2. Mọi nơi một lượt chơi kết thúc (trận lớp, phòng 1-1, chơi một mình, cờ vua) và nơi nào có `acct:<student id>`.
3. Phiên bỏ dở có giữ câu trả lời không.
4. Gia sư có tự sửa được dòng `profiles` của mình từ trình duyệt không.
5. Chèn câu ôn riêng cho một học sinh được ở mức phiên chơi không (trận ẩn của bài đang dùng chung mọi em).

## A2: Nền
- `.github/workflows/ci.yml`: thêm `feat/gop` vào nhánh PR.
- Gói mới chỉ có `zod`, `server-only`. Script test chạy `node --conditions=react-server --test` để `server-only` không ném lỗi.
- Cờ Pilot đọc ở `src/config/v2Flags.ts` (chỉ máy chủ, không `NEXT_PUBLIC_`): `V2_ENABLED=0/1` tắt toàn bộ, và `profiles.v2_enabled` theo từng gia sư. Nếu audit mục 4 là "sửa được", thay cột bằng biến `V2_PILOT_TUTOR_IDS`.
- gitleaks pre-commit và GitHub Push Protection: đưa lệnh cho chủ dự án chạy.
- Bài học lỗi ghi ở `docs/lessons-learned.md`.

## A9: Đồng ý phụ huynh và xóa dữ liệu
- Gia sư đánh dấu "đã có đồng ý của phụ huynh" cho từng học sinh; lưu thời điểm và người đánh dấu. Chưa đánh dấu thì không ghi số liệu của em đó.
- Xóa học sinh (hàm `deleteStudent` đã có) phải xóa hết số liệu V2 của em (khóa ngoại cascade), có test.

## Còn treo, phải xử lý trước khi mời gia sư
- Tạo câu hỏi cho gia sư vẫn dùng Gemini: chuyển sang nhà cung cấp cho phép.
- Web thật chạy `main`; chủ dự án đã chốt chỉ đưa `feat/gop` lên sau khi xong Big Update. Cách cho gia sư Pilot dùng thử phải hỏi lại khi tới.
- Nghĩa vụ hồ sơ theo Luật 91/2025/QH15: cần người rành luật xác nhận.
