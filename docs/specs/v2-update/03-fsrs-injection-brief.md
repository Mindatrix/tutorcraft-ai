# SPEC 03: FSRS, câu ôn, Pre-Class Brief (việc A4, A6, A8)

Giữ `weak_knowledge_matrix` (SM-2) như cũ. FSRS chỉ cho bảng mới.

## FSRS (`src/server/v2/fsrs.ts`)
`R(t,S) = (1 + (19/81) * t / max(S,0.5)) ^ -0.5`, `ratio = t/S`.
Chưa tới `next_review_at` → scheduled; `ratio<=1` → due; `1<ratio<=3` → overdue_recoverable; `>3` → stalled.
S mới: confident → `clamp(S*(1.8+0.4*min(ratio,3)), 3, 60)`; fragile → 2; near_miss, blind_spot → `max(1, S*0.35)`, ôn sau 1 ngày, `lapse_count+1`.

## Brief (A6)
- Nội dung: tối đa 5 mục `fragile` (đúng mà do dự) từ buổi gần nhất, H cao xếp trước. Lớp nhiều em: gom theo từ, ghi "X/Y bạn". Thiếu 5 thì hiện số đang có, không độn.
- `GET /api/v2/brief?classId=`: `requireTutor`, kiểm lớp của gia sư.
- Giao diện: một khối mới ở trang "Lớp của tôi", mở bằng nút. Mỗi dòng: từ + gợi ý hỏi miệng (mặc định "Hỏi: <từ> nghĩa là gì?") + nút Nhớ, Quên tối thiểu 44×44px.
- Bấm: gạch dòng, cho hoàn tác 3 giây, rồi gọi `resolve_stalled_item`.
- Không hiện số giây, điểm H, hay tổng số từ quá hạn.

## Câu ôn (A8, chỉ chơi một mình)
- `số câu = clamp(round(N*0.25), 0, 5)`, lấy từ `due` và `overdue_recoverable` của chính em; nếu có `active_focus_tags` thì chỉ lấy đúng tag.
- Ưu tiên `P = w * (0.6 + 0.4*H/100)`, `w = 1` khi R 0.55..0.85, `0.6` khi cao hơn, `0.3` khi thấp hơn. `stalled` tối đa 1 từ mỗi lượt khi hết từ khác.
- Không tiêm vào trận lớp hay phòng 1-1.
- Trận ẩn của bài đang dùng chung mọi em: phải chèn ở mức phiên. Nếu audit cho thấy phải sửa bộ máy game thì dừng và báo.

## Nghiệm thu
Test FSRS và lọc Top 5. Hoàn tác trong 3 giây không đổi database. Không quá 5 câu tiêm. 9 game không đổi khi cờ tắt.
