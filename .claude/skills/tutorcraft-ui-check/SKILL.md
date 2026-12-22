---
name: "tutorcraft-ui-check"
description: "Trước khi bàn giao bất kỳ giao diện TutorCraft AI nào: nghiệm thu tương phản, điện thoại, ba trạng thái, phân cấp nút, nút chết và câu chữ."
---

# Nghiệm thu giao diện

Kiểm từng mục bằng cách đo hoặc xem thật. Báo đạt, không đạt, hoặc chưa kiểm được; không ghi đạt cho mục chưa kiểm.

## Tương phản (cả Sáng và Tối)
- [ ] Chữ ≥4,5:1 (tính từ mã màu thật).
- [ ] Viền ô và thành phần tương tác ≥3:1.

## Điện thoại
- [ ] Không tràn ngang ở 360, 375, 414px (và 1440px trên máy tính).
- [ ] Nút ≥44px; màn học sinh ≥48px.
- [ ] Ô nhập chữ ≥16px; bàn phím ảo không che nút chính.
- [ ] Tiếng Việt đủ dấu, không bị cắt ở line-height 1,15–1,2.

## Cấu trúc
- [ ] Đúng một nút chính mỗi màn.
- [ ] Tối đa hai cấp menu; không trang mồ côi.
- [ ] Không card lồng card.
- [ ] Mọi danh sách có đang tải (skeleton), lỗi (có Thử lại), rỗng (gợi ý bước tiếp).

## Nút chết và câu chữ
- [ ] Không nút cho tính năng chưa có: trang phụ huynh, bot thoại, AI chấm viết, thanh toán.
- [ ] Không chữ "miễn phí" (dùng thử 2 tháng rồi trả phí).
- [ ] Không nhãn "Demo", "Nhánh", không thuật ngữ kỹ thuật trong thông báo.
- [ ] Phù hợp trẻ em, không quảng cáo.

## Luồng đăng nhập
- [ ] Khách chỉ xem trang bìa và trang giới thiệu; học sinh vẫn vào trận bằng mã.

## Chuyển động
- [ ] 220–420ms (ấn nút 120ms), chỉ transform và opacity, tắt được bằng prefers-reduced-motion.