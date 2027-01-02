@AGENTS.md

# TutorCraft AI

Trả lời bằng tiếng Việt, ngắn. Khi đưa lệnh phải ghi rõ cửa sổ: "Terminal trong VS Code" hay "app Terminal của Mac".

## Bản đồ dự án
- Trang web: `app/**` và `src/components/{home,tutor,student,studio,flashcard,dictionary,...}`; thành phần chung ở `src/components/ui`.
- Mini-game 2D: `src/components/games/**`, `src/components/{BattleArena,BattleCanvas,RaceTrack}.tsx`, `hud/`, `modes/`, `app/game-kit-demo`.
- Luật game: `src/engine/**`. Server: `app/api/**`, `src/server/**`, `proxy.ts`, `supabase/`.
- Thiết kế: `DESIGN.md` thắng mọi skill thiết kế. `project_state.md` có phần cũ (game 3D), đối chiếu mã trước khi tin.

## Tool & Skill Routing
Tự chọn theo bảng, không chờ được nhắc tên công cụ. Công cụ chưa đăng nhập hoặc không có thì nói rõ rồi dùng cách thay thế.

| Tác vụ | Ưu tiên |
|---|---|
| Sửa UI trang chính | `tutorcraft-design-system`, `tutorcraft-role-layouts`; `hallmark` khi thiết kế mới hoặc làm lại; xong chạy `tutorcraft-ui-check` |
| Sửa mini-game | `tutorcraft-design-system`, `tutorcraft-role-layouts` (màn chơi), test của `src/engine`; không dùng `hallmark` |
| DB & RLS | MCP `supabase` (đọc schema thật); đối chiếu `supabase/migrations` |
| Bảo mật & review code | `/review-ship` (Open Code Review delegation); `npm run test:security` khi đụng API hoặc auth |
| Đọc tài liệu ngoài | Next.js: `node_modules/next/dist/docs/`; còn lại: `ctx_fetch_and_index` của context-mode |
| Deploy & PR | MCP `vercel` (log, trạng thái); MCP `github` (PR, CI) |

Quy tắc:
- `context-mode` tự chạy ngầm; không gọi thủ công các lệnh `ctx-*` trừ khi debug.
- Không chạy `open-code-review` sau từng sửa nhỏ; chỉ khi xong tính năng hoặc trước commit/push.
- Có MCP phù hợp trong bảng thì dùng, không đoán schema, log hay trạng thái.
- MCP dùng để đọc. Ghi DB, chạy migration, deploy, tạo hoặc merge PR: phải hỏi Đạt trước.

## Git
- Không commit, không push khi Đạt chưa bảo. PR vào `feat/gop`.
- Không `git add -A`. Không stage `README.md`, `AGENTS.md`, `.impeccable/`, `_canh-viet-nam/`, `certificates/`, `tmp/`, `.env*`.

## Big Update V2 (luật bắt buộc)
Đọc `docs/specs/v2-update/README.md`, rồi chỉ đọc đúng một file spec của việc đang làm.

- Một việc, một phiên (`/clear`). Không sửa gì ngoài phạm vi việc đó. Lập kế hoạch trước, chờ "OK triển khai".
- Nhánh V2 tách từ `origin/feat/gop`. Không commit, push, chạy SQL khi chưa được duyệt. Không đưa gì lên `main`.
- Game: không sửa vòng lặp vẽ, cảnh, vật lý, layout của 9 game.
- Giao diện: được thêm màn hoặc khối mới bằng component sẵn có; không đổi màn, màu, bố cục đang có.
- Database: chỉ thêm. Cấm DROP, cấm đổi kiểu cột. Bảng mới bật RLS ngay, anon không đọc không ghi.
- Học sinh không có tài khoản Supabase: đọc, ghi qua API máy chủ bằng cookie `tc_student`.
- H, FSRS, khóa bí mật ở `src/server/`, có `import "server-only"`.
- Không gửi dữ liệu học sinh cho AI (Gemini cấm app có người dưới 18 truy cập).
- Khi luật V2 mâu thuẫn với bảng skill ở trên (ví dụ hallmark), luật V2 thắng.
- Trước khi báo xong: `npm test`, `npx tsc --noEmit`, `npm run build` đều 0 lỗi. Sửa một lỗi 2 lần không hết thì dừng, báo lại, không tự xóa thay đổi.
