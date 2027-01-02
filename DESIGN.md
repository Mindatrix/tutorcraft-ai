# TutorCraft AI: luật thiết kế (Hướng 1 "Lục Bích & Nắng Vàng")

Duyệt 22/12/2026. Nguồn: skill `tutorcraft-design-system` (chép nguyên văn ở `.claude/skills/`), tài liệu chiến lược thiết kế TutorCraft ngày 22/12/2026 (Hướng 1, cộng nguyên tắc không card lồng card của Hướng 3 cho khu gia sư và Studio) và các quyết định của Đạt ngày 22/12/2026.

**Thứ tự ưu tiên:** file này mới hơn skill. Khi hai bên khác nhau, DESIGN.md thắng. Skill chỉ dùng khi DESIGN.md còn trống hoặc theo luật cũ.

Tinh thần: tươi, sáng rõ, xúc giác; chuyên nghiệp với gia sư, vui với học sinh; mang cảnh sắc Việt Nam.

## Trước khi làm một màn
1. Ghi một câu: màn này có đúng một mục tiêu hành động nào.
2. Ai dùng: gia sư, hay học sinh (5 tuổi đến người lớn, một tay trên điện thoại)?

## Nguyên lý
- Hiểu và hành động được trong 3 giây; bỏ bớt thay vì thêm.
- Bố cục, thứ bậc chữ (Display > Title > Body > Caption) và khoảng trắng quan trọng hơn trang trí; giữa các tầng lớn 80–120px.
- Một hệ thống nhất quán, không trộn linh kiện mẫu mặc định.

## Phạm vi: chuyển từng trang, không đổi cả web một lúc
Đổi giá trị `--tc-*` sẽ đổi màu mọi trang đang dùng token. Vì vậy Hướng 1 chỉ bật trên trang có thuộc tính riêng:

- `data-tc-h1` trên phần tử gốc của trang. Khi trang có nó, cả tài liệu (`html:has([data-tc-h1])`) nhận bảng màu và font Hướng 1, nên nền trang và thanh cuộn cũng khớp.
- `data-tc-zone="tutor"` hoặc `data-tc-zone="student"` chọn màu nhấn (`tc-accent`) cho nút chính và mục đang chọn: xanh gia sư hoặc vàng học sinh.
- Trang không có `data-tc-h1` giữ nguyên các giá trị `--tc-*` cũ (DESIGN bản 2: nền giấy ấm, straw).

Mã nằm ở cuối `app/globals.css` (khối "Hướng 1"). Các khối cũ phía trên không sửa.

Component dùng chung (`src/components/ui`) giữ nguyên lớp cũ và thêm lớp có tiền tố `tc-h1:`. Biến thể Tailwind này chỉ khớp khi trang có `data-tc-h1`, nên trang chưa chuyển hiển thị y như cũ. Khi viết component mới cho trang Hướng 1, dùng thẳng token (`bg-tc-accent`…). Chỉ cần `tc-h1:` khi component còn dùng chung với trang chưa chuyển.

### Trang đã chuyển sang Hướng 1
Danh sách này phải khớp mã: test `tests/huong-1-tokens.test.ts` so mọi file có `data-tc-h1` với danh sách bên dưới.

- Trang bìa `/`: `app/page.tsx` (`data-tc-h1`, `data-tc-zone="tutor"`; bước 3, 22/12/2026). Hero vẫn là rạp chiếu tối (`data-theme="dark"`), các dải dưới theo Sáng/Tối của người dùng.
- Khu gia sư, 7 trang (bước 4, 22/12/2026), `data-tc-h1` + `data-tc-zone="tutor"` đặt ở khung chung `src/components/tutor/TutorShell.tsx`:
  - `/tutor` (Bàn làm việc; khung chờ và màn chưa cấu hình trong `src/components/tutor/TutorHome.tsx`);
  - `/tutor/create`, `/tutor/classes`, `/tutor/battles`;
  - `/tutor/match` (khung chờ trong `app/tutor/match/page.tsx`);
  - `/flashcard-demo/giao-bai` (khung chờ trong `app/flashcard-demo/giao-bai/page.tsx`);
  - `/flashcard-demo/bao-cao-o-nha` (khung chờ trong `app/flashcard-demo/bao-cao-o-nha/page.tsx`).
- Khu học sinh (bước 5, 23/12/2026), `data-tc-h1` + `data-tc-zone="student"` (nút chính vàng, chữ #0F172A sáng / #0B131A tối):
  - `/student` (Góc học sinh): `src/components/student/StudentHome.tsx`; khung 960px, máy tính 60/40, một nút vàng "Vào trận", "Bắt đầu chơi thử" là nút viền;
  - `/student/login` (đăng nhập lớp): `src/components/student/StudentLogin.tsx`, khung chờ trong `app/student/login/page.tsx`; ô PIN bàn phím số, nút chính không bị bàn phím che (`keepGoVisible`);
  - `/student/me` (Của em): `src/components/student/StudentMe.tsx`; khi mở "Đổi PIN", "Lưu PIN mới" là nút vàng duy nhất;
  - `/student/play` (nhập mã trận): `app/student/play/page.tsx`;
  - màn chờ vào trận `/student/play?code=…` và `/student/[id]`: chỉ khung ngoài trong `src/components/BattleLoader.tsx` (đang vào, sai mã, trận đã đóng, mất mạng), khung chờ trong `app/student/[id]/page.tsx`; màn đang chơi giữ nguyên.
- Luyện viết, Luyện nghe và 2 trang giới thiệu (22/12/2026), `data-tc-h1` + `data-tc-zone="tutor"`:
  - `/writing-demo` (Luyện viết): `src/components/writing/WritingDemoView.tsx`;
  - `/listening-demo` (Luyện nghe): `src/components/listening/ListeningDemoView.tsx`;
  - `/gioi-thieu/luyen-viet` và `/gioi-thieu/luyen-nghe`: khung chung `src/components/intro/FeatureIntroPage.tsx`.
- Từ điển, Ngữ pháp và IPA (22/12/2026), `data-tc-h1` + `data-tc-zone="tutor"`:
  - `/dictionary-demo` (Từ điển và Ngữ pháp): `src/components/dictionary/DictionaryHome.tsx`;
  - `/dictionary-demo/dang-bai-ky-thi` (Dạng bài theo kỳ thi): `src/components/grammar/ExamFormatsPage.tsx`;
  - `/ipa-demo` (Bảng 44 âm IPA): `src/components/ipa/IpaChartView.tsx`;
  - `/ipa-demo/listening` (Luyện nghe IPA): `src/components/ipa/ListeningView.tsx`;
  - `/ipa-demo/review` (Rà nội dung IPA & Nghe): `src/components/ipa/ReviewView.tsx`.
- Khu Flashcard (01/01/2027), `data-tc-h1` + `data-tc-zone` đặt tại trang route:
  - Khu gia sư (`data-tc-zone="tutor"`): `app/flashcard-demo/page.tsx`, `app/flashcard-demo/deck/[id]/page.tsx`, `app/flashcard-demo/edit/[id]/page.tsx`, `app/flashcard-demo/deck/[id]/print/page.tsx`, `app/flashcard-demo/phong-cua-lop/page.tsx`, `app/flashcard-demo/report/page.tsx`;
  - Khu học sinh (`data-tc-zone="student"`): `app/flashcard-demo/bai-cua-toi/page.tsx`, `app/flashcard-demo/luyen-nhanh/page.tsx`, `app/flashcard-demo/dau-voi-ban/page.tsx`, `app/flashcard-demo/review/page.tsx`, `app/flashcard-demo/deck/[id]/flip/page.tsx`, `app/flashcard-demo/deck/[id]/learn/page.tsx`, `app/flashcard-demo/deck/[id]/match/page.tsx`, `app/flashcard-demo/deck/[id]/practice/page.tsx`, `app/flashcard-demo/deck/[id]/quiz/page.tsx`, `app/flashcard-demo/deck/[id]/type/page.tsx`, khung chờ `app/student/lessons/[lid]/play/page.tsx`.
- Trang lỗi (02/01/2027, nút quay về): `src/components/site/PageProblem.tsx`, dùng cho `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`; một nút chính, một link phụ, không hiện chi tiết lỗi.

Còn lại trong kế hoạch ba màn đầu: màn đang chơi Đua thuyền.

### Gỡ thuộc tính khi đã nhân rộng xong
1. Khi mọi trang đã có `data-tc-h1`, chép các giá trị Hướng 1 vào hai khối gốc (`:root, [data-theme="light"]…` và `[data-theme="dark"]`).
2. Xoá khối `html:has([data-tc-h1])` và các khối `data-tc-zone` chỉ dùng để chuyển dần.
3. Gỡ `data-tc-h1` khỏi các trang.
4. Giữ `data-tc-zone`, vì vẫn cần để chọn màu nhấn gia sư/học sinh.
5. Bỏ `preload: false` của font mới, rồi bỏ Baloo 2 và Be Vietnam Pro khỏi `app/layout.tsx` nếu không còn nơi dùng.
6. Sửa các test khoá giá trị cũ (`design-tokens`, `tc-theme`…), ghi lý do trong PR.

## Màu
Người dùng chọn một chủ đề (Sáng hoặc Tối) cho cả web. Mọi màu dùng qua lớp `tc-*`, không viết mã màu trong component.

| Vai trò | Token | Sáng | Tối |
|---|---|---|---|
| Nền chính | `tc-paper` | #F8FAFC | #0B131A |
| Bề mặt nổi (thẻ) | `tc-card` | #FFFFFF | #13202B |
| Mảng không khí (sương vịnh) | `tc-air`, `tc-sea-surface` | #EEF6F4 | #10222A |
| Chữ chính | `tc-ink` | #0F172A | #F1F5F9 |
| Chữ phụ | `tc-ash` | #475569 | #94A3B8 |
| Đường kẻ mảnh (trang trí, không phải viền ô) | `tc-line` | #E2E8F0 | #1F2F3C |
| Viền ô tương tác | `tc-line-strong`, `tc-line-input` | #64748B | #64748B |
| Nhấn gia sư, thương hiệu | `tc-accent` trong zone tutor | #0D6E6E, chữ #FFFFFF | #2DD4BF, chữ #0B131A |
| Nhấn học sinh | `tc-accent` trong zone student, `tc-straw` | #F2B632, chữ #0F172A | #F5C451, chữ #0B131A |
| Gờ đáy nút gia sư | `tc-accent-edge` | #094848 | #149A8A |
| Gờ đáy nút học sinh | `tc-accent-edge` | #B7841A | #C9962A |
| Sai, cảnh báo | `tc-danger` | #C2410C (nền nút: chữ #FFFFFF) | #FB923C (nền nút: chữ #0B131A) |
| Nền báo sai | `tc-danger-surface` | #FFF4ED | #2B1A10 |
| Đúng | `tc-success` | #15803D | #4ADE80 |
| Nền báo đúng | `tc-success-surface` | #EDF7F0 | #0F2A1C |
| Chữ trên mảng không khí | `tc-sea-text` | #0D6E6E | #5EEAD4 |
| Viền vòng focus | `tc-focus` | #0B5FD8 (giữ như cũ) | #6AA9FF (giữ như cũ) |

Luật dùng màu:
- `tc-on-accent` luôn là chữ trên `tc-accent`.
- `tc-accent` và `tc-straw` chỉ làm nền (nút, mục đang chọn, tiến độ), không làm màu chữ.
- #64748B chỉ dùng cho viền ô và thẻ, không dùng cho chữ. Trên #13202B nó đạt 3,48:1: đủ cho viền, thiếu cho chữ.
- Cảnh bên trong game giữ màu riêng.

### Tương phản đã tính (test kiểm lại mỗi lần chạy)
**Chữ:**
- #0F172A trên #F8FAFC: 17,1:1
- #475569 trên #FFFFFF: 7,6:1
- #FFFFFF trên #0D6E6E: 6,05:1
- #0B131A trên #2DD4BF: 10,05:1
- #0F172A trên #F2B632: 9,79:1
- #0B131A trên #F5C451: 11,49:1
- #FFFFFF trên #C2410C: 5,18:1
- #C2410C trên #FFF4ED: 4,79:1
- #15803D trên #EDF7F0: 4,58:1
- #F1F5F9 trên #10222A: 14,93:1
- #94A3B8 trên #10222A: 6,38:1
- #FB923C trên #2B1A10: 7,38:1
- #4ADE80 trên #0F2A1C: 8,81:1

**Viền ô:**
- #64748B trên #FFFFFF: 4,76:1
- trên #F8FAFC: 4,55:1
- trên #13202B: 3,48:1
- trên #0B131A: 3,93:1

## Font (kiểm đủ dấu tiếng Việt)
Khai báo bằng `next/font/google` trong `app/layout.tsx`, tự phục vụ từ site, không gọi Google từ trình duyệt.

| Dùng cho | Font | Biến | Lớp Tailwind |
|---|---|---|---|
| Tiêu đề (h1–h3), line-height 1,15 | Bricolage Grotesque 600/700 | `--font-h1-display` | `font-tc-display` |
| Giao diện, nội dung | Plus Jakarta Sans 400–700 | `--font-h1-body` | `font-tc-body` (và chữ mặc định của trang) |
| IPA và mã phòng | Noto Sans 400/600 (có latin-ext cho ký tự IPA) | `--font-h1-code` | `font-tc-code` |

- Trên trang Hướng 1, `--font-body` và `--font-display` trỏ sang font mới. Trang khác vẫn là Be Vietnam Pro và Baloo 2.
- Font mới để `preload: false` cho tới khi nhân rộng xong.
- Trang bìa còn `homeFont.ts` (Bricolage riêng của bản v2). Bước trang bìa sẽ chuyển sang biến chung và bỏ file đó.

## Hình khối
- Nút chính có gờ đáy 3px (`border-b-[3px]`, màu `tc-accent-edge`). Ấn thì `translate-y-[2px]` trong 120ms. Không bóng mờ nặng.
- Trang bìa:
  - dải lượn sóng SVG nhẹ giữa các phần;
  - giữ hero video toàn màn (bản v2, chữ trắng trên scrim);
  - nút chính ở hero là `tc-accent` xanh gia sư;
  - "Tôi là học sinh" và các nút trên thanh trên là nút viền.
- Chỉ đóng khung thứ bấm được hoặc cần so sánh ngang hàng. Còn lại dùng khoảng trắng, hairline, dải nền tràn lề, bố cục lệch 60/40.
- Không lặp thẻ bo góc viền giống hệt quá 2 lần trong một màn.

## Bố cục theo vai trò (chi tiết: skill `tutorcraft-role-layouts`)
**Khu gia sư và Studio:** không card lồng card.
- Máy tính: thanh bên 220px, 6 mục.
- Điện thoại: thanh dưới 4 mục: Bàn làm việc, Bài, Lớp, Thêm. "Thêm" mở ngăn kéo chứa Kết quả, Chơi trên lớp, Công cụ, Tài khoản/Đăng xuất.
- Máy tính: thanh bên 220px, 6 mục một cấp: Bàn làm việc, Bài, Lớp, Kết quả, Chơi trên lớp, Công cụ.
- Thanh dưới ẩn khi một ô nhập đang được chọn (bàn phím ảo không đẩy nó lên che ô). Thanh dính đáy của trang (nút xem trước của Studio) được đẩy lên trên thanh dưới (`app/globals.css`).
- Mỗi mục ≥44px, có `aria-expanded`; đóng thì con trỏ trở lại đúng nút mở.

**Màu theo khu:**
- Khung gia sư (TutorShell, cả 7 trang): xanh.
- Khu học sinh: vàng.

## Luật cấm
- Không quá 2 CTA trong một khối, và chỉ một cái là nút chính.
- Không nhãn nội bộ ("Nhánh", "Mục", "Demo", tên task).
- Không dùng cùng một hiệu ứng hover cho mọi nút và thẻ.
- Chữ menu không rớt 2 dòng; bàn phím ảo không che nút chính.
- Không đoạn giới thiệu quá 3 dòng liền mà không có điểm neo thị giác.
- Không gọi công cụ là "miễn phí".
  - Ngoại lệ tạm: `HOME_TOOLS_LEAD` và FAQ trang bìa giữ "dùng thử miễn phí" theo lời Đạt ("2 tháng dùng thử miễn phí"). Câu chữ chờ Đạt xác nhận sau.

## Chuyển động
- Trượt ngăn/tab 240ms cubic-bezier(0.22, 1, 0.36, 1); chuyển màn 300ms (opacity + translateY 8px).
- Chung 220–420ms, chỉ transform và opacity. Ngoại lệ: phản hồi ấn nút 120ms.
- Tôn trọng prefers-reduced-motion.

## Bắt buộc mọi màn
- Chữ ≥4,5:1, viền tương tác ≥3:1, cả Sáng và Tối.
- Không tràn ngang ở 360, 375, 414 (và 1440).
- Nút ≥44px, học sinh ≥48px; ô nhập chữ ≥16px.
- Mỗi màn một nút chính.
- Mọi danh sách có đang tải (skeleton), lỗi (có Thử lại), rỗng (gợi ý bước tiếp).
- Không nút chết, không tính năng mới.

Nghiệm thu bằng skill `tutorcraft-ui-check`.

## Tham khảo
- Giữ logo hiện có (chữ T ghép từ trang giấy và cây bút).
- Trang khác chỉ để học cấu trúc, thang chữ, nhịp khoảng cách. Không chép logo, font, mã màu, bố cục đặc trưng hay câu chữ.
- Tham chiếu đã dùng:
  - Tài liệu chiến lược thiết kế TutorCraft (22/12/2026): bảng màu, font, bố cục 7 màn của Hướng 1. Các quy định cần dùng đã ghi trong file này.
  - Chuẩn mỹ thuật cảnh Vịnh Hạ Long: bản mẫu của Đạt, không nằm trong repo; bước nào cần thì xin Đạt.
