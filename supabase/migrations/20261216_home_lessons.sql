-- Bài đã học + Luyện lại ở nhà (S1 phần B1, nhánh feat/s1-may-chu-b1, 16/12/2026).
-- CHƯA ÁP. Chủ dự án duyệt rồi mới chạy. Các bước chạy an toàn: tmp/s1-chay-migration.md (không commit).
--
--   classes.home_practice_enabled  công tắc "Luyện ở nhà" của lớp, MẶC ĐỊNH BẬT (chủ dự án duyệt).
--   topics           chủ đề riêng của gia sư (mã custom-<8 ký tự>). Chủ đề có sẵn nằm trong mã
--                    (src/components/flashcard/topics.ts), không cần dòng nào ở đây.
--   lessons          Bài = ảnh chụp danh sách từ + chủ đề + game + cài đặt, thuộc đúng một lớp.
--                    Chủ đề BẮT BUỘC. game chỉ giới hạn độ dài; API kiểm danh sách game (gameFlags.ts).
--   lesson_attempts  mỗi lần học sinh luyện một bài; tiến độ (LessonProgress) tính từ đây ở máy chủ.
--
-- Chỉ THÊM: một cột có hằng số mặc định (Postgres 11+ chỉ đổi metadata, không viết lại bảng) và
-- ba bảng mới. Không đổi hay xoá cột, bảng, dữ liệu cũ. Chạy lại nhiều lần vẫn an toàn.
--
-- Quyền (RLS): chỉ gia sư sở hữu lớp đọc/ghi được (qua classes.tutor_id). Học sinh KHÔNG phải
-- người dùng Supabase Auth: mọi thao tác của học sinh đi qua API bằng service role, như students.
--
-- lesson_attempts.class_id luôn khớp lessons.class_id: khoá ngoại ghép (lesson_id, class_id) →
-- lessons(id, class_id). Database tự chặn, không chỉ dựa vào API.
-- Học sinh thuộc đúng lớp đó: API kiểm (bước B2), không thêm ràng buộc lên bảng students cũ.

begin;

-- 1) Công tắc theo lớp ---------------------------------------------------------------------------
alter table public.classes
  add column if not exists home_practice_enabled boolean not null default true;

-- 2) Chủ đề riêng của gia sư -----------------------------------------------------------------------
create table if not exists public.topics (
  id         text primary key check (id ~ '^custom-[a-z0-9]{8}$'),
  tutor_id   uuid not null references public.profiles(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  group_id   text not null check (group_id in ('tu-vung-doi-song', 'on-thi', 'ngu-phap')),
  created_at timestamptz not null default now()
);
create index if not exists topics_tutor_idx on public.topics (tutor_id, created_at);

-- 3) Bài ------------------------------------------------------------------------------------------
create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  tutor_id    uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  topic_id    text not null check (topic_id ~ '^[a-z0-9-]{2,60}$' and topic_id <> 'chua-phan-loai'),
  topic_name  text not null check (char_length(topic_name) between 1 and 60),
  game        text not null check (char_length(game) between 1 and 40),
  words       jsonb not null check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) between 1 and 200),
  settings    jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  battle_id   uuid references public.battles(id) on delete set null,
  taught_at   timestamptz not null default now(),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Đích của khoá ngoại ghép từ lesson_attempts (id đã duy nhất nên cặp này cũng duy nhất).
  constraint lessons_id_class_key unique (id, class_id)
);
create index if not exists lessons_class_taught_idx on public.lessons (class_id, taught_at desc);
create index if not exists lessons_tutor_idx on public.lessons (tutor_id);
create index if not exists lessons_battle_idx on public.lessons (battle_id) where battle_id is not null;

-- 4) Lần luyện ------------------------------------------------------------------------------------
create table if not exists public.lesson_attempts (
  id             uuid primary key default gen_random_uuid(),
  lesson_id      uuid not null,
  class_id       uuid not null,
  student_id     uuid not null references public.students(id) on delete cascade,
  source         text not null default 'home' check (source in ('home', 'class', 'room')),
  correct        integer not null check (correct >= 0),
  total          integer not null check (total between 1 and 500),
  wrong_word_ids text[] not null default '{}' check (cardinality(wrong_word_ids) <= 200),
  completed      boolean not null default false,
  match_id       uuid references public.matches(id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint lesson_attempts_correct_le_total check (correct <= total),
  constraint lesson_attempts_lesson_class_fkey foreign key (lesson_id, class_id)
    references public.lessons (id, class_id) on delete cascade
);
create index if not exists lesson_attempts_student_lesson_idx on public.lesson_attempts (student_id, lesson_id, created_at desc);
create index if not exists lesson_attempts_lesson_class_idx on public.lesson_attempts (lesson_id, class_id);
create index if not exists lesson_attempts_class_idx on public.lesson_attempts (class_id, created_at desc);
create index if not exists lesson_attempts_match_idx on public.lesson_attempts (match_id) where match_id is not null;

-- 5) RLS ------------------------------------------------------------------------------------------
alter table public.topics enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_attempts enable row level security;

drop policy if exists topics_tutor_all on public.topics;
create policy topics_tutor_all on public.topics for all to authenticated
  using (tutor_id = (select auth.uid()))
  with check (tutor_id = (select auth.uid()));

drop policy if exists lessons_tutor_all on public.lessons;
create policy lessons_tutor_all on public.lessons for all to authenticated
  using (exists (select 1 from public.classes c where c.id = lessons.class_id and c.tutor_id = (select auth.uid())))
  with check (
    tutor_id = (select auth.uid())
    and exists (select 1 from public.classes c where c.id = lessons.class_id and c.tutor_id = (select auth.uid()))
  );

-- Gia sư chỉ ĐỌC lần luyện của lớp mình; chỉ service role (API) ghi.
drop policy if exists lesson_attempts_tutor_read on public.lesson_attempts;
create policy lesson_attempts_tutor_read on public.lesson_attempts for select to authenticated
  using (exists (select 1 from public.classes c where c.id = lesson_attempts.class_id and c.tutor_id = (select auth.uid())));

revoke all on public.topics from anon;
revoke all on public.lessons from anon;
revoke all on public.lesson_attempts from anon;
revoke insert, update, delete on public.lesson_attempts from authenticated;

commit;

-- HOÀN TÁC (chỉ chạy khi chủ dự án quyết định; MẤT mọi bài, lần luyện, chủ đề riêng tạo sau khi áp;
-- dữ liệu có từ trước không bị ảnh hưởng). Sao lưu trước theo tmp/s1-chay-migration.md.
--
-- begin;
-- drop table if exists public.lesson_attempts;
-- drop table if exists public.lessons;
-- drop table if exists public.topics;
-- alter table public.classes drop column if exists home_practice_enabled;
-- commit;
