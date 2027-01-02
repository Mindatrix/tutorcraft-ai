# SPEC 02: Điểm do dự và ghi số liệu (việc A4, A5)

## Công thức (`src/server/v2/hesitation.ts`)
```
expected = round((base_expected_ms + số_từ_của_câu * 350 + số_ký_tự_phải_gõ * 300) * clamp(speed_factor, 0.7, 1.8))
active   = clamp(active_ms, 0, min(expected * 3, 30000))
L        = clamp((active - expected) / (2 * expected), 0, 1)
H        = min(100, round(100 * L) + (hint_used ? 10 : 0))
impulsive = active <= 0.25 * expected && sai
đúng & H<35 → confident | đúng & H>=35 → fragile | sai & H>=35 → near_miss | còn lại → blind_spot
```
Câu chọn đáp án: `số_ký_tự_phải_gõ = 0`. Cờ vua (giới hạn 5 giây): không tính H (null), đúng → confident, sai → blind_spot.
Ngưỡng 35 xem lại sau 2 tuần số liệu thật.
`weakness_reason`: có gợi ý → "cần gợi ý mới nhớ"; impulsive → "làm nhanh dễ chọn nhầm"; còn lại → "chọn còn hơi chậm".

## Đo thời gian
- Máy khách gửi thêm `clientMs` cùng câu trả lời sẵn có: tính từ lúc câu hỏi hiện trên màn tới lúc chạm, trừ thời gian tab bị ẩn. Dùng `useRef` + `performance.now()`, không `useState`.
- Máy chủ lấy `min(clientMs, thời gian máy chủ đo)`; thiếu `clientMs` thì dùng số máy chủ. `clientMs` không ảnh hưởng điểm game.
- Chỗ chạm: `QuestionScreen` / `AnswerPanel` và `ChessQuestionPanel`. Không sửa vòng lặp hay cảnh game.

## Ghi (máy chủ, nơi lượt chơi kết thúc theo audit)
- Chỉ ghi khi phiên là `acct:<student id>`, có đồng ý phụ huynh, gia sư bật V2.
- Tạo `learning_items` nếu chưa có, tính H và FSRS, gọi `submit_attempt_batch`.
- Ghi lỗi thì ghi log, không làm hỏng việc lưu kết quả trận.
- Không có API batch công khai, không hàng đợi offline, không `share_token`.

## Nghiệm thu
Test: 4 trạng thái, impulsive, `clientMs` âm hoặc quá lớn, cờ vua. Chờ 15 giây ngoài màn câu hỏi rồi trả lời sau 2 giây thì `active_ms` khoảng 2000. Gửi lại không nhân đôi. Học sinh không đăng nhập không sinh dòng nào.
