# Tổng kết kiểm tra tự động & lấy mẫu duyệt từ điển (9.282 mục)

- **Phạm vi:** Toàn bộ **9,282 mục** trong `public/data/dictionary/levels/a1..c2.json` (chỉ đọc, chưa đổi `reviewStatus`).
- **Tổng số mục có ít nhất 1 cảnh báo tự động:** **83** / 9282 (**0.89%**).
- **File mẫu 120 mục (seed `20261221`):** [dictionary-sample-review.md](./dictionary-sample-review.md) và [dictionary-sample-review.csv](./dictionary-sample-review.csv).

## 1. Tỷ lệ mục vi phạm theo cấp độ CEFR

| Cấp | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo | Thiếu/lạ IPA | Thiếu/khác từ loại | Ví dụ không chứa từ khóa | Ví dụ trùng | Nghĩa VI = EN | Ghi chú/rỗng |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1035 | 59 | 5.70% | 0 | 57 | 0 | 2 | 0 | 0 |
| A2 | 1407 | 12 | 0.85% | 0 | 12 | 0 | 0 | 0 | 0 |
| B1 | 2444 | 5 | 0.20% | 0 | 4 | 0 | 0 | 0 | 1 |
| B2 | 2637 | 3 | 0.11% | 0 | 2 | 0 | 0 | 0 | 1 |
| C1 | 938 | 3 | 0.32% | 0 | 0 | 0 | 0 | 0 | 3 |
| C2 | 821 | 1 | 0.12% | 0 | 0 | 0 | 0 | 0 | 1 |
| **Tổng** | **9282** | **83** | **0.89%** | **0** | **75** | **0** | **2** | **0** | **6** |

## 2. Thống kê theo loại từ (từ loại chính)

| Loại từ | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo |
|---|---:|---:|---:|
| `noun` | 4175 | 6 | 0.14% |
| `adjective` | 1902 | 9 | 0.47% |
| `verb` | 1398 | 2 | 0.14% |
| `phrase` | 996 | 0 | 0.00% |
| `adverb` | 663 | 4 | 0.60% |
| `preposition` | 65 | 1 | 1.54% |
| `other` | 60 | 60 | 100.00% |
| `conjunction` | 23 | 1 | 4.35% |

## 3. Phân bổ theo 7 quy tắc kiểm tra tự động

| Quy tắc | Số mục | Tỷ lệ | Ví dụ tiêu biểu |
|---|---:|---:|---|
| Thiếu từ loại (hoặc 'other') | 75 | 0.81% | `a` (A1, other) — thiếu/khác từ loại |
| Ví dụ rỗng hoặc có ghi chú/dẫn chiếu | 6 | 0.06% | `assume` (B1, verb) — nghĩa có ghi chú/dẫn chiếu |
| Ví dụ trùng nhau giữa các mục | 2 | 0.02% | `name` (A1, noun) — ví dụ trùng (2 mục) |
| Thiếu nghĩa tiếng Việt | 0 | 0.00% | — |
| Thiếu IPA hoặc IPA có ký tự lạ | 0 | 0.00% | — |
| Ví dụ không chứa từ khóa/biến thể | 0 | 0.00% | — |
| Nghĩa tiếng Việt trùng hoàn toàn tiếng Anh | 0 | 0.00% | — |

## 4. Top 20 mục đáng ngờ nhất nên xem trước

| # | Cấp | Từ | Loại từ | IPA | Nghĩa VI (rút gọn) | Cảnh báo |
|---:|---|---|---|---|---|---|
| 1 | B1 | `assume` | verb | /əˈsum/ | cho rằng, giả sử (chưa có bằng chứng) | nghĩa có ghi chú/dẫn chiếu |
| 2 | C2 | `conjecture` | noun | /kənˈdʒɛktʃɚ/ | Sự phỏng đoán, giả thuyết chưa có bằng chứng xác thực. | nghĩa có ghi chú/dẫn chiếu |
| 3 | A1 | `name` | noun | /neɪm/ | tên, họ tên | ví dụ trùng (2 mục) |
| 4 | C1 | `speculate` | verb | /ˈspɛkjəˌleɪt/ | Suy đoán, phỏng đoán (khi chưa có đủ bằng chứng); đầu cơ tài | nghĩa có ghi chú/dẫn chiếu |
| 5 | C1 | `speculative` | adjective | /ˈspɛkjələtɪv/ | Mang tính suy đoán, chưa có bằng chứng chắc chắn; mang tính | nghĩa có ghi chú/dẫn chiếu |
| 6 | A1 | `top` | noun | /tɑp/ | Đỉnh, mặt trên cùng, chỗ cao nhất. | ví dụ trùng (2 mục) |
| 7 | C1 | `unoccupied` | adjective | /əˈnɑkjəˌpaɪd/ | Trống, chưa có người ở hoặc chưa có người ngồi. | nghĩa có ghi chú/dẫn chiếu |
| 8 | B2 | `wilderness` | noun | /ˈwɪldɚnəs/ | Vùng hoang dã, khu vực thiên nhiên chưa có người sinh sống. | nghĩa có ghi chú/dẫn chiếu |
| 9 | A1 | `a` | other | /ˈeɪ/ | Một (dùng trước danh từ đếm được số ít). | thiếu/khác từ loại |
| 10 | A1 | `an` | other | /æn/ | Một (dùng trước danh từ bắt đầu bằng nguyên âm). | thiếu/khác từ loại |
| 11 | A1 | `another` | adjective | /əˈnʌðɚ/ | Thêm một nữa, khác. | thiếu/khác từ loại |
| 12 | A1 | `anybody` | other | /ˈɛnibədi/ | Ai, người nào (trong câu hỏi và phủ định). | thiếu/khác từ loại |
| 13 | A1 | `anyone` | other | /ˈɛ.ni.ˌwən/ | Người nào, ai. | thiếu/khác từ loại |
| 14 | A1 | `anything` | other | /ˈɛniˌθɪŋ/ | thứ gì, điều gì (trong câu hỏi và phủ định) | thiếu/khác từ loại |
| 15 | A1 | `bye` | other | /baɪ/ | Tạm biệt (cách nói thân mật của goodbye). | thiếu/khác từ loại |
| 16 | A1 | `each` | adjective | /itʃ/ | mỗi | thiếu/khác từ loại |
| 17 | A1 | `everybody` | other | /ˈɛvɹiˌbɑdi/ | mọi người, tất cả mọi người | thiếu/khác từ loại |
| 18 | A1 | `everyone` | other | /ˈɛvɹiˌwʌn/ | mọi người, tất cả mọi người | thiếu/khác từ loại |
| 19 | A1 | `everything` | other | /ˈɛvɹiˌθɪŋ/ | mọi thứ, tất cả mọi vật | thiếu/khác từ loại |
| 20 | B1 | `farewell` | noun | /ˌfɛɹˈwɛl/ | lời tạm biệt, buổi chia tay | thiếu/khác từ loại |

## 5. Đề xuất nhóm duyệt hàng loạt vs nhóm cần xem kỹ

- **Nhóm ít cảnh báo (< 3% — có thể cân nhắc duyệt hàng loạt sau khi Đạt kiểm nhanh mẫu 120 mục):** B2 (0.11%), C2 (0.12%), B1 (0.20%), C1 (0.32%), A2 (0.85%).
- **Nhóm cảnh báo trung bình (3% – < 8% — nên rà nhanh danh sách cảnh báo trước khi duyệt):** A1 (5.70%).
- **Nhóm cảnh báo cao (>= 8% — cần xem kỹ trước khi gỡ nhãn chưa duyệt):** không có.
- **Gợi ý quy trình an toàn:** Xử lý sạch các mục lỗi nặng ở Mục 4 (thiếu/lạ IPA, nghĩa VI trùng EN, ví dụ trùng) trước, rồi mới chốt gỡ nhãn `chưa duyệt` theo từng cấp độ thay vì gỡ đồng loạt toàn bộ 9.282 mục.
