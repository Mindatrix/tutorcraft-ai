---
name: "tutorcraft-design-system"
description: "Khi thiết kế hoặc sửa giao diện TutorCraft AI (màu, font, hình khối, nút, menu, chuyển động): áp Hướng 1 \"Lục Bích & Nắng Vàng\" cho cả Sáng và Tối."
---

# TutorCraft AI: luật thiết kế (Hướng 1 "Lục Bích & Nắng Vàng")

Duyệt 22/12/2026. Thay DESIGN bản 2 và bảng màu Cove/Abyss cũ. Nếu DESIGN.md trong repo đã ghi Hướng 1 và mới hơn, DESIGN.md thắng; DESIGN.md còn theo luật cũ hoặc trống thì dùng bản này.

Tinh thần: tươi, sáng rõ, xúc giác; chuyên nghiệp với gia sư, vui với học sinh; mang cảnh sắc Việt Nam.

## Trước khi làm
1. Màn này có đúng một mục tiêu hành động nào? Ghi ra một câu.
2. Ai dùng: gia sư hay học sinh (5 tuổi đến người lớn, một tay trên điện thoại)?

## Nguyên lý
- Hiểu và hành động được trong 3 giây; bỏ bớt thay vì thêm.
- Bố cục, thứ bậc chữ (Display > Title > Body > Caption), khoảng trắng quan trọng hơn trang trí; giữa các tầng lớn 80–120px.
- Một hệ thống nhất quán, không trộn linh kiện mẫu mặc định.

## Màu (Sáng / Tối, người dùng chọn một chủ đề cho cả web)
| Vai trò | Sáng | Tối |
|---|---|---|
| Nền chính | #F8FAFC | #0B131A |
| Bề mặt nổi | #FFFFFF | #13202B |
| Mảng không khí | #EEF6F4 | chưa chốt: đề xuất rồi hỏi |
| Chữ chính | #0F172A | #F1F5F9 |
| Chữ phụ | #475569 | #94A3B8 |
| Nhấn gia sư, thương hiệu | #0D6E6E, chữ #FFFFFF | #2DD4BF, chữ #0B131A |
| Nhấn học sinh | #F2B632, chữ #0F172A | #F5C451, chữ #0B131A |
| Sai, cảnh báo | #C2410C, chữ #FFFFFF | chưa chốt |
| Viền ô tương tác | #64748B | #64748B |

Màu "đúng" chưa chốt. Cảnh bên trong game giữ màu riêng.

## Font (kiểm đủ dấu tiếng Việt)
- Tiêu đề: Bricolage Grotesque 600/700, line-height 1,15.
- Giao diện, nội dung: Plus Jakarta Sans 400–700 (chữ nhỏ có thể dùng Be Vietnam Pro).
- IPA và mã phòng: Noto Sans.

## Hình khối
- Nút chính: gờ đáy 3px (border-b-[3px]), ấn thì translate-y-[2px]; không bóng mờ nặng.
- Trang bìa: dải lượn sóng SVG nhẹ giữa các phần, khung cảnh game 16:9, huy hiệu viên thuốc, góc cắt bất đối xứng.
- Chỉ đóng khung thứ bấm được hoặc cần so sánh ngang hàng. Còn lại dùng khoảng trắng, hairline, dải nền tràn lề, bố cục lệch 60/40.
- Không lặp thẻ bo góc viền giống hệt quá 2 lần một màn.

## Luật cấm
- Không quá 2 CTA trong một khối, và chỉ một cái là nút chính.
- Không nhãn nội bộ ("Nhánh", "Mục", "Demo", tên task).
- Không dùng cùng một hiệu ứng hover cho mọi nút và thẻ.
- Chữ menu không rớt 2 dòng; bàn phím ảo không che nút chính.
- Không đoạn giới thiệu quá 3 dòng liền mà không có điểm neo thị giác.

## Chuyển động
- Trượt ngăn/tab 240ms cubic-bezier(0.22, 1, 0.36, 1); chuyển màn 300ms (opacity + translateY 8px).
- Chung 220–420ms, chỉ transform và opacity. Ngoại lệ: phản hồi ấn nút 120ms.
- Tôn trọng prefers-reduced-motion.

## Tham khảo
Giữ logo hiện có (chữ T ghép từ trang giấy và cây bút). Trang khác (kể cả styles.refero.design) chỉ để học cấu trúc, thang chữ, nhịp khoảng cách; không chép logo, font, mã màu, bố cục đặc trưng, câu chữ. Ghi tham chiếu vào DESIGN.md kèm tên và ngày.

## Kiểm trước khi giao
Dùng skill tutorcraft-ui-check nếu có. Tối thiểu: không tràn ngang ở 360, 375, 414, 1440; nút ≥44px; ô nhập 16px; chữ ≥4,5:1 cả Sáng và Tối; trang mới có liên kết từ menu hoặc trang cha.