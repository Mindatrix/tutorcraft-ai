# Tổng kết kiểm tra tự động & lấy mẫu duyệt từ điển (9.282 mục)

- **Phạm vi:** Toàn bộ **9,282 mục** trong `public/data/dictionary/levels/a1..c2.json` (chỉ đọc, chưa đổi `reviewStatus`).
- **Tổng số mục có ít nhất 1 cảnh báo tự động:** **107** / 9282 (**1.15%**).
- **File mẫu 120 mục (seed `20261221`):** [dictionary-sample-review.md](./dictionary-sample-review.md) và [dictionary-sample-review.csv](./dictionary-sample-review.csv).

## 1. Tỷ lệ mục vi phạm theo cấp độ CEFR

| Cấp | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo | Thiếu/lạ IPA | Thiếu/khác từ loại | Ví dụ không chứa từ khóa | Ví dụ trùng | Nghĩa VI = EN | Ghi chú/rỗng |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1035 | 67 | 6.47% | 0 | 57 | 1 | 2 | 0 | 7 |
| A2 | 1407 | 16 | 1.14% | 0 | 12 | 0 | 0 | 0 | 4 |
| B1 | 2444 | 9 | 0.37% | 0 | 4 | 0 | 0 | 0 | 5 |
| B2 | 2637 | 8 | 0.30% | 0 | 2 | 4 | 0 | 0 | 2 |
| C1 | 938 | 5 | 0.53% | 0 | 0 | 1 | 0 | 0 | 4 |
| C2 | 821 | 2 | 0.24% | 0 | 0 | 0 | 0 | 0 | 2 |
| **Tổng** | **9282** | **107** | **1.15%** | **0** | **75** | **6** | **2** | **0** | **24** |

## 2. Thống kê theo loại từ (từ loại chính)

| Loại từ | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo |
|---|---:|---:|---:|
| `noun` | 4176 | 18 | 0.43% |
| `adjective` | 1902 | 16 | 0.84% |
| `verb` | 1397 | 7 | 0.50% |
| `phrase` | 996 | 0 | 0.00% |
| `adverb` | 663 | 4 | 0.60% |
| `preposition` | 65 | 1 | 1.54% |
| `other` | 60 | 60 | 100.00% |
| `conjunction` | 23 | 1 | 4.35% |

## 3. Phân bổ theo 7 quy tắc kiểm tra tự động

| Quy tắc | Số mục | Tỷ lệ | Ví dụ tiêu biểu |
|---|---:|---:|---|
| Thiếu từ loại (hoặc 'other') | 75 | 0.81% | `a` (A1, other) — thiếu/khác từ loại |
| Ví dụ rỗng hoặc có ghi chú/dẫn chiếu | 24 | 0.26% | `apple` (A1, noun) — ví dụ EN rỗng |
| Ví dụ không chứa từ khóa/biến thể | 6 | 0.06% | `leaf` (A1, noun) — ví dụ không chứa từ khóa |
| Ví dụ trùng nhau giữa các mục | 2 | 0.02% | `name` (A1, noun) — ví dụ trùng (2 mục) |
| Thiếu nghĩa tiếng Việt | 0 | 0.00% | — |
| Thiếu IPA hoặc IPA có ký tự lạ | 0 | 0.00% | — |
| Nghĩa tiếng Việt trùng hoàn toàn tiếng Anh | 0 | 0.00% | — |

## 4. Top 20 mục đáng ngờ nhất nên xem trước

| # | Cấp | Từ | Loại từ | IPA | Nghĩa VI (rút gọn) | Cảnh báo |
|---:|---|---|---|---|---|---|
| 1 | B1 | `ambitious` | adjective | /æmˈbɪʃəs/ | Có nhiều hoài bão, có nhiều khát vọng. | ví dụ EN rỗng |
| 2 | A1 | `apple` | noun | /ˈæpəl/ | Quả táo, quả táo tây. [từ thế kỷ IX] | ví dụ EN rỗng |
| 3 | B1 | `assume` | verb | /əˈsum/ | cho rằng, giả sử (chưa có bằng chứng) | nghĩa có ghi chú/dẫn chiếu |
| 4 | A1 | `book` | noun | /bʊk/ | Sách. | ví dụ EN rỗng |
| 5 | A2 | `confident` | adjective | /ˈkɑnfədənt/ | Tin chắc, chắc chắn. | ví dụ EN rỗng |
| 6 | C2 | `conjecture` | noun | /kənˈdʒɛktʃɚ/ | Sự phỏng đoán, giả thuyết chưa có bằng chứng xác thực. | nghĩa có ghi chú/dẫn chiếu |
| 7 | B2 | `consistent` | adjective | /kənˈsɪstənt/ | Đặc, chắc. | ví dụ EN rỗng |
| 8 | B1 | `curious` | adjective | /ˈkjʊɹiəs/ | Ham biết, muốn tìm biết. | ví dụ EN rỗng |
| 9 | B1 | `deadline` | noun | /ˈdɛdˌlaɪn/ | Đường giới hạn không được vượt qua. | ví dụ EN rỗng |
| 10 | B1 | `efficient` | adjective | /ɪˈfɪʃənt/ | Có hiệu lực, có hiệu quả. | ví dụ EN rỗng |
| 11 | A2 | `explore` | verb | /ɪkˈsplɔɹ/ | Thăm dò, thám hiểm. | ví dụ EN rỗng |
| 12 | A1 | `habit` | noun | /ˈhæbət/ | Thói quen, tập quán. | ví dụ EN rỗng |
| 13 | A2 | `journey` | noun | /ˈdʒɝni/ | Cuộc hành trình (thường là bằng đường bộ). | ví dụ EN rỗng |
| 14 | A1 | `library` | noun | /ˈlaɪbɹɛˌɹi/ | Thư viện, phòng đọc sách. | ví dụ EN rỗng |
| 15 | A1 | `light` | noun | /laɪt/ | Ánh sáng, ánh sáng mặt trời, ánh sáng ban ngày. | ví dụ EN rỗng |
| 16 | C2 | `meticulous` | adjective | /məˈtɪkjələs/ | Tỉ mỉ, quá kỹ càng. | ví dụ EN rỗng |
| 17 | A1 | `name` | noun | /neɪm/ | tên, họ tên | ví dụ trùng (2 mục) |
| 18 | C1 | `resilient` | adjective | /ɹɪˈzɪljənt/ | Bật nảy; co giãn, đàn hồi. | ví dụ EN rỗng |
| 19 | A1 | `run` | noun | /ɹʌn/ | Sự chạy. | ví dụ EN rỗng |
| 20 | A2 | `schedule` | noun | /ˈskɛdʒʊl/ | Bản danh mục, bảng liệt kê; bản phụ lục. | ví dụ EN rỗng |

## 5. Đề xuất nhóm duyệt hàng loạt vs nhóm cần xem kỹ

- **Nhóm ít cảnh báo (< 3% — có thể cân nhắc duyệt hàng loạt sau khi Đạt kiểm nhanh mẫu 120 mục):** C2 (0.24%), B2 (0.30%), B1 (0.37%), C1 (0.53%), A2 (1.14%).
- **Nhóm cảnh báo trung bình (3% – < 8% — nên rà nhanh danh sách cảnh báo trước khi duyệt):** A1 (6.47%).
- **Nhóm cảnh báo cao (>= 8% — cần xem kỹ trước khi gỡ nhãn chưa duyệt):** không có.
- **Gợi ý quy trình an toàn:** Xử lý sạch các mục lỗi nặng ở Mục 4 (thiếu/lạ IPA, nghĩa VI trùng EN, ví dụ trùng) trước, rồi mới chốt gỡ nhãn `chưa duyệt` theo từng cấp độ thay vì gỡ đồng loạt toàn bộ 9.282 mục.
