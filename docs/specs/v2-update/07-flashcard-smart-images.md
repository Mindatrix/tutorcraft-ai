# SPEC 07: Ảnh thông minh cho flashcard (DỜI tới sau Go-Live)

Điều kiện trước: flashcard lưu trên máy chủ (đang ở trình duyệt, xem `docs/flashcard-db-proposal.md`).

## Bảng
- `flashcard_media_assets`: r2_key unique, public_url, content_hash (SHA-256) unique, source (pixabay, pexels, unsplash, tutor_upload, ai_generated), source_external_id, license_attribution, style_tag (photo, illustration, vector, minimal_pair), age_group (kids_primary, middle_school, high_school_ielts, all), width, height <=1200, size_bytes <=204800, moderation_status (pending, approved, flagged, rejected), report_count, uploaded_by, created_at.
- `flashcard_term_image_links`: normalized_term, meaning_context, visual_search_query, asset_id, segment, collocation_badge, contrast_term, select_count, review_sample_size, avg_recall_ms, retention_rate_7d, effectiveness_score default 0.5, is_curated_default, updated_at; unique (normalized_term, meaning_context, asset_id).
- `flashcard_image_reports`: asset_id, link_id, reporter_id, reason (inappropriate, wrong_meaning, age_mismatch, copyright, low_quality), note; unique (asset_id, reporter_id).
- Cột thêm: thẻ (image_asset_id, contrast_image_asset_id, collocation_badge, visual_scaffold_enabled); `question_attempts` (shown_image_asset_id, visual_hint_triggered, visual_hint_trigger_ms).
- 6 index: (normalized_term, segment, is_curated_default desc, effectiveness_score desc, select_count desc); (asset_id); (moderation_status, age_group, style_tag); (source, source_external_id) khi không null; attempts (shown_image_asset_id, created_at desc) khi không null; reports (asset_id).
- RLS mọi bảng; anon và client không ghi. RPC: link (tăng select_count), report (đủ 3 báo cáo thì flagged), recompute. Thu quyền execute như SPEC 01.
- Điểm: `raw = 0.55*retention + 0.45*clamp(1-(recall_ms-1200)/4800, 0, 1)`, `score = (n*raw + 20*0.55)/(n+20)`.

## Luồng (`src/server/v2/flashcard-images/`)
Cache trong DB (đủ 6 ảnh thì trả ngay) → Pixabay/Pexels safesearch, timeout 2.5s → khi chọn mới tải về, chỉ nhận cdn.pixabay.com, images.pexels.com, images.unsplash.com, chặn IP nội bộ và redirect → WebP <=600px, <=80KB, lên R2.
API: search, auto-fill (tối đa 50 từ, 5 luồng), select, upload-url (<=2MB, 5 phút), report; đều Auth + Zod + giới hạn tốc độ.
Mở rộng từ khóa bằng AI chỉ dùng nhà cung cấp cho phép; không gửi dữ liệu học sinh.

## Gợi ý ảnh
`T = max(3000, 0.75*expected)`. Trước T ảnh mờ 16px; quá T hoặc bấm gợi ý thì rõ dần, ghi `visual_hint_triggered`. Tính như `hint_used`; FSRS tối đa mức Hard.
Không cào Google Images; ảnh stock phải lưu ghi công.
