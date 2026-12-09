# Tài khoản học sinh theo lớp (bước A và B)

Nhánh `feat/student-accounts`. Bước A làm ngày 07/12/2026, bước B ngày 08/12/2026.

Học sinh đăng nhập bằng **mã lớp + tên gọi + PIN**. Kho từ, flashcard và bài tập để các bước sau.

Migration:

| File | Trạng thái |
|---|---|
| `20261207_student_accounts.sql` | **đã áp** |
| `20261208_student_accounts_lockout.sql` | **chưa áp**, chờ chủ dự án duyệt |

## Hiện trạng (đã đọc)

- **Gia sư** đăng nhập bằng Supabase Auth, chỉ có **email + mật khẩu**. DB thật chỉ có loại tài khoản `email`.
  - Trình duyệt gửi `Authorization: Bearer <token>`.
  - Máy chủ kiểm tra token bằng `requireTutor`, rồi ghi dữ liệu bằng service role.
- **Xoá theo dây chuyền:** xoá `auth.users` thì xoá `profiles`, kéo theo `classes`, rồi `students`.
- **Học sinh chưa đăng nhập** vẫn vào trận bằng mã đấu trường như cũ. Bước A và B **không đụng** tới chấm điểm, chống gian lận hay xem lại bài.

## Bảng

**`classes`**: lớp của gia sư.

| Cột | Ghi chú |
|---|---|
| `tutor_id` | → `profiles` |
| `name` | 1–60 ký tự |
| `code` | mã lớp duy nhất: 6 ký tự lấy từ A–Z và 2–9, bỏ 0/O, 1/I |
| `archived_at` | khác null là lớp đã lưu trữ |

**`students`**: học sinh của một lớp.

| Cột | Ghi chú |
|---|---|
| `nickname` | tên gọi, giữ nguyên như gia sư gõ |
| `name_key` | khoá so khớp; duy nhất trong lớp |
| `pin_hash` | `scrypt$N$r$p$salt$hash` |
| `failed_attempts` | số lần sai liên tiếp |
| `locked_until` | `'infinity'` nghĩa là khoá đến khi gia sư mở |
| `last_failed_at` | lần sai gần nhất (mới ở bước B) |
| `session_version` | tăng lên thì mọi phiên cũ hết hiệu lực |
| `last_login_at` | lần đăng nhập gần nhất |

Chỉ lưu tên gọi, không có email hay thông tin cá nhân nào khác. Giới hạn: 60 học sinh một lớp, 50 lớp **đang dùng** một gia sư (lớp đã lưu trữ không tính).

### So khớp tên (`src/engine/nameKey.ts`)

`name_key` = tên bỏ dấu, đổi đ thành d, chuyển chữ thường, gộp các khoảng trắng. Cùng một hàm này dùng cả khi thêm học sinh lẫn khi đăng nhập.

- "Bình", "binh" và "  BINH " là cùng một em.
- "An" và "Ân" bị coi là trùng tên. Máy chủ từ chối và gợi ý thêm chữ, ví dụ "An B".
- Ngày 08/12, DB thật chưa có học sinh nào, nên không có dòng cũ nào cần chuyển khoá.

## Khoá đăng nhập tăng dần

| Số lần sai | Khoá |
|---|---|
| 5 | 15 phút |
| 10 | 60 phút |
| 15 | đến khi gia sư mở |

- Khoá hết hạn thì **số lần sai vẫn giữ**: lần sai tiếp theo là lần thứ 6.
- Số lần sai về 0 khi:
  - đăng nhập đúng;
  - gia sư mở khoá;
  - gia sư cấp lại PIN (cho một em hoặc cả lớp);
  - học sinh tự đổi PIN.
- Lần sai gần nhất đã quá 24 giờ thì đếm lại từ 1.
- Thời gian lấy `now()` của DB, trong hàm `student_login_failed`. Hàm này khoá dòng rồi cập nhật trong một câu lệnh.
  - Bản TypeScript `nextFailure` làm đúng cùng luật đó, và có test.
- Đang khoá thì **không thử PIN** (kể cả PIN đúng) và không đếm thêm.
- Học sinh nhập sai PIN cũ khi tự đổi PIN cũng bị tính vào số lần sai.

## Thông báo không để lộ ai có trong lớp

- Sai mã lớp, sai tên, sai PIN đều nhận **một câu chung**, mã 401: "Mã lớp, tên hoặc PIN chưa đúng. Em kiểm tra lại nhé!". Thời gian xử lý cũng như nhau, vì luôn băm một PIN giả.
- Khi đang khoá, mã 423: "… Thử lại sau N phút nhé!" hoặc "… Em nhờ thầy/cô mở khoá nhé!".
  - Để chính thông báo khoá không để lộ ai có trong lớp, một **tên không có thật cũng bị "khoá" sau 5 lần**, và cũng báo số phút còn lại.
  - Bộ đếm cho tên không có thật dùng chung giữa các máy chủ (bảng `rate_limits`).
  - Giới hạn: tên không có thật chỉ giả được mức khoá 15 phút, không lên được mức 60 phút. Muốn phân biệt, kẻ dò phải thử 10 lần mỗi tên, trong khi đã bị giới hạn 40 lần/phút cho mỗi mã lớp và IP.
- Lớp đã lưu trữ: chỉ báo "Lớp đã được thầy/cô lưu trữ" (mã 403) khi **PIN đúng**. Nhờ vậy mã lớp một mình không tiết lộ gì.
- Trang đăng nhập luôn có dòng "Quên PIN? Nhờ thầy/cô cấp lại."

## API

**Gia sư.** Đường nào cũng kiểm tra lớp và học sinh thuộc đúng gia sư đó; không đúng thì trả 404.

| Đường | Việc |
|---|---|
| `GET` / `POST /api/classes` | danh sách lớp (kể cả lớp lưu trữ) / tạo lớp |
| `POST /api/classes/:id {action}` | `new-code` (đổi mã), `archive` (lưu trữ), `restore` (khôi phục) |
| `GET` / `POST /api/classes/:id/students` | danh sách học sinh (không bao giờ có PIN) / thêm nhiều em |
| `POST /api/classes/:id/pins` | cấp lại PIN cả lớp |
| `POST /api/classes/:id/students/:sid {action}` | `reset-pin`, `unlock`, `sign-out` (đăng xuất mọi thiết bị, giữ PIN), `rename` |
| `DELETE /api/classes/:id/students/:sid` | xoá học sinh |

Giới hạn tần suất theo từng gia sư:

| Thao tác | Giới hạn |
|---|---|
| Mọi đường của gia sư | 120 lần/phút |
| Cấp lại PIN, mở khoá, đăng xuất mọi thiết bị, xoá học sinh | mỗi loại 30 lần/phút |
| Đổi tên | 60 lần/phút |
| Thêm học sinh, thao tác với lớp | mỗi loại 20 lần/phút |
| Cấp lại PIN cả lớp | 5 lần/phút |

PIN chỉ xuất hiện trong câu trả lời của thao tác tạo ra nó (thêm học sinh, cấp PIN). Không bao giờ ghi PIN vào log.

**Học sinh.**

| Đường | Việc |
|---|---|
| `POST /api/student/login` | đăng nhập |
| `POST /api/student/logout` | đăng xuất |
| `GET /api/student/me` | ai đang đăng nhập; nếu không còn thì trả `reason`: `expired`, `removed`, `signed_out` hoặc `archived`, kèm xoá cookie |
| `POST /api/student/pin {old, pin, again}` | học sinh tự đổi PIN |

Luật đổi PIN:
- Từ chối PIN yếu: một số lặp lại, dãy tăng hoặc giảm, khối lặp như 121212 và 123123, cùng vài PIN phổ biến.
- Đổi xong, **các máy khác bị đăng xuất**. Máy đang dùng được cấp cookie mới.
- Giới hạn 10 lần/phút cho mỗi phiên và 60 lần/phút cho mỗi IP; `proxy.ts` cũng giới hạn 60 lần/phút.

PIN do máy cấp lấy từ `crypto.randomInt` và bỏ qua mọi PIN yếu.

## Phiên đăng nhập của học sinh

- Cookie `tc_student`: `HttpOnly`, `SameSite=Lax`, `Path=/`, có `Secure` khi chạy https, sống 14 ngày.
- Nội dung `{học sinh, lớp, session_version, hạn}` được niêm phong AES-256-GCM bằng khoá riêng (HKDF). Token trận đấu không thể dùng thay cookie này.
- Mỗi lần đọc cookie, máy chủ so `session_version` với DB và kiểm tra lớp chưa bị lưu trữ.
- Trang "của em" kiểm tra lại mỗi phút và mỗi khi em quay lại tab. Khi em bị xoá, có PIN mới, bị đăng xuất mọi máy hoặc lớp bị lưu trữ, trang tự chuyển về `/student/login?reason=…` kèm lời giải thích.
- Trang đăng nhập nhớ **chỉ mã lớp** trên máy (localStorage `tc:class-code`). Không lưu tên, không lưu PIN.

## Gia sư quên mật khẩu

Gia sư chỉ đăng nhập bằng email + mật khẩu, nên quy trình đặt lại như sau:

1. Ở trang đăng nhập, bấm "Quên mật khẩu?".
2. Máy gọi `resetPasswordForEmail` và luôn hiện **một câu chung**: "Nếu email này có tài khoản…". Riêng khi bị Supabase giới hạn số lần thì báo là thử quá nhiều lần.
3. Thư có liên kết mở trang `/tutor/reset-password`. Ở đó gia sư đặt mật khẩu mới bằng `updateUser`.
4. Khi đang đăng nhập, gia sư cũng mở được trang này để đổi mật khẩu.

Chủ dự án cần thêm địa chỉ của trang này vào Supabase: Authentication → URL Configuration → Redirect URLs.

## Màn hình

- `/tutor/classes`:
  - Lớp đang dùng; mục "Lớp đã lưu trữ" nằm riêng.
  - Mỗi lớp: Sao chép mã lớp, Đổi mã lớp, Cấp lại PIN cả lớp, Lưu trữ lớp / Khôi phục lớp.
  - Mỗi học sinh có trạng thái (đang khoá đến mấy giờ / chờ mở khoá / chưa đăng nhập lần nào / lần cuối) và nút "⋯" mở các việc: Cấp lại PIN, Mở khoá, Đăng xuất mọi thiết bị, Đổi tên, Xoá học sinh.
  - Việc nào khó hoàn tác thì phải bấm hai lần.
- Màn "Thẻ đăng nhập": in được, mỗi thẻ có mã lớp, tên, PIN.
  - Quy tắc in đặt ngay trong component, không sửa CSS chung.
  - Có cảnh báo: đóng màn này là không xem lại được PIN.
- Nút khiên ở góc phải thanh trên mở ngăn "Trợ giúp tài khoản & bảo mật".
  - Nội dung lấy từ `src/components/tutor/helpData.ts`.
  - Ô tìm kiếm không cần gõ dấu.
  - Đóng bằng X, phím Esc, hoặc bấm ra ngoài; con trỏ bàn phím được giữ trong ngăn khi đang mở.
  - Có test kiểm tra mọi nhãn nút được trích trong trợ giúp đều có thật trên giao diện.
- `/student/login`: điền sẵn mã lớp (từ `?code=` hoặc mã đã nhớ), hiện lý do bị đăng xuất, thông báo khoá, và dòng "Quên PIN? Nhờ thầy/cô cấp lại."
- `/student/me`: chào em, nút Đăng xuất, mục đổi PIN.

## Nối với trận lớp (nhánh `feat/student-match-link`, 08/12/2026)

Không cần migration: `acct:` + UUID dài 41 ký tự, vừa giới hạn 64 của `student_key`.

- **Khi nào gắn.** Ở `POST /api/session`, máy chủ đọc cookie `tc_student` (`src/server/studentLink.ts`). Phiên chơi bằng `student_key = acct:<id>` và tên gọi gia sư đặt **chỉ khi**:
  - cookie còn hiệu lực (chưa bị xoá, chưa đổi PIN, chưa đăng xuất mọi máy, lớp chưa lưu trữ);
  - đấu trường đang có trận lớp mở;
  - trận đó do **chính gia sư của lớp em** mở.
- **Không gắn:** chưa đăng nhập, luyện tập một mình, trận của gia sư khác (tài khoản không lộ sang người khác), demo. Khi đó vẫn dùng khoá thiết bị như cũ. Đọc DB lỗi thì cũng chơi không gắn, không chặn cả lớp.
- **Chống giả mạo.** Trình duyệt gửi `studentKey` bắt đầu bằng `acct:` (hoa hay thường) thì bị từ chối 400. Có kiểm tra trong `npm run test:security`.
- Từ `battle_sessions.student_key`, khoá đi tiếp sang `match_players`, `battle_results`, `weak_knowledge_matrix`, xu và điểm mùa. Vì vậy:
  - em đổi máy vẫn là **một chỗ** trong trận, điểm giữ nguyên;
  - "Mời ra" chặn em ở mọi máy.
- **Phòng chờ.** `/api/match/open` trả thêm `account: { nickname, className }` cho đúng máy đó.
  - Phòng chờ hiện "Em đang đăng nhập: … Kết quả trận này được lưu cho em." và **không có ô tự gõ tên**. Máy chủ cũng bỏ qua tên gửi kèm khi vào trận.
  - "Không phải …? Đăng xuất" (và cả "Đổi người") đăng xuất tài khoản trên máy đó.
- **Gia sư.**
  - Màn trận: tên em có tài khoản mang dấu "✓ TK" (`TutorPlayer.account`). Danh sách gửi cho học sinh không có cờ này.
  - "Lớp của tôi" → "Xem kết quả trận": mỗi em có số trận, số câu đúng/đã trả lời, lần gần nhất và 5 trận gần đây. Dữ liệu từ `GET /api/classes/:id/results`, chỉ lấy `battle_results` trên **đấu trường của gia sư đó** (nối `battles`, lọc `tutor_id`), tối đa 2000 dòng một lớp.

Rủi ro còn lại:

- Trận chơi trước khi đăng nhập (khoá thiết bị) **không gộp** vào tài khoản, vì máy dùng chung sẽ gộp nhầm.
- Gia sư xoá rồi thêm lại một em thì em có id mới: lịch sử tách làm hai. Hiện chưa có thao tác "chuyển lớp".
- Trong trận, một em chưa đăng nhập vẫn có thể đặt tên trùng em có tài khoản. Gia sư phân biệt bằng dấu "✓ TK".
- `battle_results` chưa có chỉ mục theo `student_key`. Khi bảng lớn nên thêm, bằng một migration mới.

Thử trên DB thật: `tests/live/studentMatchLinkLive.ts` (lệnh ở đầu file). Script tạo gia sư `zz_test_link_a/_b@example.com` và dữ liệu `ZZ_TEST_…`, rồi tự dọn.

## Thử trên DB thật

Script: `tests/live/studentAccountsLive.ts`. Các lệnh chạy nằm ở đầu file.

- Script tạo hai gia sư thử `zz_test_tutor_a@example.com` và `zz_test_tutor_b@example.com`, cùng lớp và học sinh tên `ZZ_TEST_…`.
- Script thử cả RLS bằng khoá của trình duyệt, đăng nhập lần lượt bằng hai gia sư thử.
- Cuối cùng script tự dọn: xoá hai gia sư thử (lớp và học sinh của họ bị xoá theo), rồi xoá mọi lớp còn tên `ZZ_TEST_`.
