# SPEC 01: Database Mốc A (việc A3)

Chỉ thêm. `profiles`, `classes`, `students` đã có, không tạo lại. Không tạo `class_enrollments`, `assignments`, `assignment_items`.
Viết file trong `supabase/migrations/` kèm khối hoàn tác. Chủ dự án chạy ở bản thử trước, rồi bản thật.

## Cột thêm
- `students`: `student_speed_factor numeric(4,2) not null default 1.00`, `active_focus_tags text[]`, `parent_consent_at timestamptz`, `parent_consent_by uuid references profiles(id) on delete set null`.
- `profiles`: `v2_enabled boolean not null default false` (xem 00, A2).

## 4 bảng mới
**learning_items**: `id uuid pk default gen_random_uuid()`, `owner_id uuid not null → profiles (cascade)`, `source_kind text check in ('lesson','battle')`, `source_id uuid not null`, `source_key text not null` (id từ trong `lessons.words`, hoặc id câu trong trận), `item_type text default 'vocab'`, `prompt_text text not null`, `answer_text text not null`, `base_expected_ms int not null default 3000`, `vietnamese_trap_tag text`, `oral_check_hint text`, `created_at`. `unique (source_kind, source_id, source_key)`. Máy chủ tự tạo dòng khi có câu trả lời đầu tiên. Chơi một mình dùng `source_kind='lesson'`, lấy id từ `config.soloLesson.wordIds`.

**question_attempts** (chỉ thêm dòng): `id`, `session_id text`, `lesson_id → lessons (set null)`, `class_id not null → classes (cascade)`, `student_id not null → students (cascade)`, `item_id not null → learning_items (cascade)`, `source text check in ('assignment','silent_injection','pre_class_oral','self_review')`, `is_correct boolean not null`, `active_ms int >= 0`, `expected_ms int > 0`, `hint_used boolean default false`, `impulsive_guess boolean default false`, `hesitation_score smallint 0..100` (null với cờ vua), `diagnostic_state text check in ('confident','fragile','near_miss','blind_spot')`, `created_at`. Unique `(session_id, item_id, source)` khi `session_id` không null, để gửi lại không nhân đôi (audit xem một phiên có hỏi lại cùng từ không; nếu có, thêm số lượt vào khóa).

**student_review_queue**: `id`, `student_id → students (cascade)`, `class_id → classes (cascade)`, `item_id → learning_items (cascade)`, `queue_status check in ('scheduled','due','overdue_recoverable','stalled') default 'scheduled'`, `stability_days numeric(6,2) default 2`, `difficulty numeric(4,2) default 5`, `last_hesitation_score smallint default 0`, `weakness_reason text`, `lapse_count smallint default 0`, `last_reviewed_at`, `next_review_at not null`. `unique (student_id, item_id)`.

**parent_reports**: `id`, `tutor_id → profiles`, `class_id → classes (cascade)`, `student_id → students (cascade)`, `week_start date`, `template_type check in ('good_week','hesitant_week','missed_homework','foundation_recovery')`, `accuracy_pct smallint` (0..100 hoặc null), `completed_assignments`, `total_assignments`, `highlight_win text`, `focus_items jsonb default '[]'`, `tutor_closing_note text`, `shared_via_zalo_at`, `created_at`. `unique (student_id, class_id, week_start)`.

## Index
`learning_items(owner_id)`; `question_attempts(student_id, created_at desc)`, `(class_id, created_at desc)`, `(item_id)`; `student_review_queue(student_id, next_review_at) where queue_status in ('due','overdue_recoverable')`, `(class_id, next_review_at)`; `parent_reports(tutor_id, week_start desc)`.

## RLS
Bật RLS cả 4 bảng. `revoke all ... from anon`. `revoke insert, update, delete ... from authenticated`. Chỉ có policy đọc cho gia sư, theo lớp của mình (`classes.tutor_id = (select auth.uid())`), `learning_items` theo `owner_id`.

## RPC (`security definer`, `set search_path = public`)
- `submit_attempt_batch(p_attempts jsonb)`: ghi `question_attempts` và cập nhật `student_review_queue` trong một transaction.
- `resolve_stalled_item(p_class_id, p_student_ids uuid[], p_item_id, p_outcome)`: `remembered` → `scheduled` +6 ngày; `forgot` → `due` +1 ngày; ghi log `pre_class_oral`.
- Bắt buộc: `revoke execute on function ... from public, anon, authenticated; grant execute ... to service_role;`. API kiểm gia sư sở hữu lớp trước khi gọi.

## Nghiệm thu
Chạy sạch ở bản thử. anon đọc, ghi, gọi RPC đều bị từ chối. Gia sư A không đọc được lớp của gia sư B. Type viết tay ở `src/server/v2/types.ts`.
