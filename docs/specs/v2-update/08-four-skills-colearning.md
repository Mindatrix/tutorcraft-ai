# SPEC 08: 4 kỹ năng Co-Learning (Mốc B, sau Pilot)

Chỉ lập kế hoạch khi Pilot đã chạy. Nguồn đầy đủ: Google Doc "Spec Kiến Trúc & Chiến Lược 4 Kỹ Năng" và Sheet Master Tracker (mã AUD, FEAT, DB, SEC, RT, UX, SRC, QA, SPR).

## Dữ liệu
- `knowledge_lessons`: slug, skill (writing, reading, listening, speaking, grammar), target_track, cefr_level, title, prompt_payload, scaffolding_steps, band_comparisons, tutor_layer, source_verification, verification_status (draft, reviewed, verified).
- `study_sessions`: lesson_id, `student_id → students` (không phải auth.users), tutor_id, class_id, mode (live_collab, async, self_study), current_step, step_unlocks, draft_blocks, revision_diffs, status.
- `inline_discussions`: session_id, parent_id, author_role (tutor, student, ai_socratic), author theo vai (gia sư hoặc học sinh), anchor_type (text_span, chart_point, reading_sentence, audio_timestamp), anchor_ref, content, suggested_fix, is_resolved.
- `tutor_knowledge_bookmarks`: tutor_id, lesson_id, personal_notes, saved_vocab_ids, mastery_status; unique (tutor_id, lesson_id).

## Quy tắc đã sửa
- Không dùng View. API máy chủ chỉ chọn cột học sinh được xem; `tutor_layer` không bao giờ rời máy chủ với học sinh.
- RLS chỉ cho gia sư; học sinh qua API cookie PIN.
- Realtime: kênh phát tin có chữ ký như trận lớp, cộng hỏi lại định kỳ. Không Presence, không Postgres Changes cho học sinh. Lưu nháp chờ 2 giây.
- Nghe: 70 bài không có file âm thanh; bấm câu nào đọc câu đó bằng giọng trình duyệt, 0.75x/1x/1.25x. Màu vàng: đáp án, đỏ: bẫy, xanh: nối âm.
- AI Socratic: chỉ hỏi gợi mở, không viết hộ, có quota, báo rõ là AI, nhà cung cấp cho phép người dưới 18.
- Học sinh có bản nháp mới mở bài mẫu; gia sư mở khóa tay được.
- Màn mới được thêm bằng component sẵn có.

## Nội dung
3 bài mẫu: đoạn văn lớp 5–6; viết lại câu lớp 9 thi vào 10 Hà Nội; IELTS Task 1 biểu đồ JSON (không dùng ảnh tĩnh).
Tự biên soạn hoặc CC BY có ghi nguồn; không chép Cambridge IELTS, Economist, BBC; không cào từ điển. Câu ngữ âm sinh bằng code từ IPA đã kiểm.
4 cổng: cấu trúc và bản quyền, đối chiếu nguồn, độ khó CEFR, xác nhận người duyệt.

## Gác
Speaking (Wave 4): chưa có dịch vụ chấm âm vị, cần đồng ý ghi âm, học sinh nhỏ thường không có điện thoại riêng.
