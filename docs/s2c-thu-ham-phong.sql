-- S2-C: chạy thử hai hàm room_pair và room_match_bot trên Supabase thật, KHÔNG để lại dữ liệu.
-- Hướng dẫn và kết quả mong đợi: docs/s2c-thu-ham-phong.md. Chưa chạy; Đạt chạy khi muốn kiểm.
--
-- Cách giữ sạch dữ liệu (hai lớp):
--   1) Mọi việc ghi (lớp thử, 4 học sinh thử, 1 bài thử, hàng chờ, phòng) nằm trong một khối con
--      của hàm tạm pg_temp.s2c_thu_ham_phong(). Cuối khối, hàm tự gây một lỗi có chủ đích
--      ('s2c-huy'): Postgres huỷ MỌI dòng khối con đã ghi (như rollback), còn kết quả từng bước đã
--      giữ trong biến nên vẫn trả ra được. Bước cuối kiểm lại: dữ liệu thử còn 0 dòng.
--   2) Cả file nằm trong begin; … rollback; nên các hàm tạm cũng bị bỏ.
-- Dữ liệu thật: chỉ ĐỌC một gia sư có sẵn (profiles) để làm chủ lớp thử. Game thử là 's2c_thu' (không
-- dòng thật nào dùng), nên room_pair không bao giờ ghép với một học sinh thật đang chờ.

begin;

-- Phòng dạng JSON đủ 19 cột, như máy chủ gửi (roomStoreDb.roomRowOf).
create function pg_temp.s2c_phong(p_id uuid, p_class uuid, p_lesson uuid, p_game text, p_bot boolean)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id, 'class_id', p_class, 'lesson_id', p_lesson, 'game', p_game,
    'words', '[{"id":"w1","en":"cat","vi":"mèo"},{"id":"w2","en":"dog","vi":"chó"},{"id":"w3","en":"bird","vi":"chim"},{"id":"w4","en":"fish","vi":"cá"}]'::jsonb,
    'seed', 's2c-thu', 'status', 'waiting', 'has_bot', p_bot,
    'bot_difficulty', case when p_bot then 'medium' end, 'question_count', 4,
    'created_at', now(), 'ready_at', null, 'started_at', null, 'ends_at', null, 'finished_at', null,
    'expires_at', now() + interval '10 minutes', 'cancel_reason', null, 'winner_seat', null, 'end_reason', null)
$$;

-- Một ghế dạng JSON đủ 12 cột (roomStoreDb.playerRowOf). p_student null = bot "Bạn Máy".
create function pg_temp.s2c_ghe(p_room uuid, p_seat int, p_student uuid, p_nick text)
returns jsonb language sql as $$
  select jsonb_build_object(
    'room_id', p_room, 'seat', p_seat, 'student_id', p_student, 'nickname', p_nick,
    'is_bot', p_student is null, 'ready_at', case when p_student is null then now() end,
    'last_seen_at', now(), 'left_at', null, 'answered', 0, 'correct', 0,
    'wrong_word_ids', '[]'::jsonb, 'finished_at', null)
$$;

-- Dòng hàng chờ dạng JSON (roomStoreDb.queueRowOf, không có room_id).
create function pg_temp.s2c_cho(p_student uuid, p_class uuid, p_lesson uuid, p_game text, p_nick text)
returns jsonb language sql as $$
  select jsonb_build_object('student_id', p_student, 'class_id', p_class, 'lesson_id', p_lesson,
                            'game', p_game, 'nickname', p_nick, 'enqueued_at', clock_timestamp())
$$;

create function pg_temp.s2c_thu_ham_phong()
returns table (buoc int, viec text, mong_doi text, thuc_te text, dat boolean)
language plpgsql as $fn$
declare
  kq      jsonb := '[]';
  v_tutor uuid;
  v_code  text;
  v_class uuid := gen_random_uuid();
  v_khac  uuid := gen_random_uuid();   -- một lớp không tồn tại (phòng sai)
  v_bai   uuid := gen_random_uuid();
  s1      uuid := gen_random_uuid();
  s2      uuid := gen_random_uuid();
  s3      uuid := gen_random_uuid();
  s4      uuid := gen_random_uuid();
  p1      uuid := gen_random_uuid();
  p2      uuid := gen_random_uuid();
  p3      uuid := gen_random_uuid();
  p4      uuid := gen_random_uuid();
  g       text := 's2c_thu';
  v       text;
begin
  begin -- khối con: mọi dòng ghi ở đây bị huỷ ở cuối
    select id into v_tutor from public.profiles order by id limit 1;
    if v_tutor is null then
      raise exception 's2c: chưa có gia sư nào trong profiles để làm chủ lớp thử';
    end if;
    loop
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
        into v_code from generate_series(1, 6);
      exit when not exists (select 1 from public.classes where code = v_code);
    end loop;
    insert into public.classes (id, tutor_id, name, code) values (v_class, v_tutor, 'Lớp thử S2-C (tự huỷ)', v_code);
    insert into public.students (id, class_id, nickname, name_key, pin_hash) values
      (s1, v_class, 'Thử Một', 'thử một', 'scrypt$thu'),
      (s2, v_class, 'Thử Hai', 'thử hai', 'scrypt$thu'),
      (s3, v_class, 'Thử Ba', 'thử ba', 'scrypt$thu'),
      (s4, v_class, 'Thử Bốn', 'thử bốn', 'scrypt$thu');
    insert into public.lessons (id, class_id, tutor_id, title, topic_id, topic_name, game, words)
    values (v_bai, v_class, v_tutor, 'Bài thử S2-C', 'gia-dinh', 'Gia đình', 'tug_of_war',
            '[{"id":"w1","en":"cat","vi":"mèo"},{"id":"w2","en":"dog","vi":"chó"},{"id":"w3","en":"bird","vi":"chim"},{"id":"w4","en":"fish","vi":"cá"}]');

    -- 1. Em 1 vào hàng chờ khi chưa có ai.
    v := public.room_pair(pg_temp.s2c_cho(s1, v_class, v_bai, g, 'Thử Một'), null, null, null);
    kq := kq || jsonb_build_object('b', 1, 'v', 'room_pair: em 1 vào khi chưa có ai', 'm', 'waiting', 't', v);
    select coalesce(room_id::text, 'null') into v from public.match_queue where student_id = s1;
    kq := kq || jsonb_build_object('b', 2, 'v', 'hàng chờ của em 1 chưa có phòng', 'm', 'null', 't', v);

    -- 3. Em 2 vào mà máy chủ chưa thấy ai (p_other null) trong khi em 1 đang chờ: đọc lại.
    v := public.room_pair(pg_temp.s2c_cho(s2, v_class, v_bai, g, 'Thử Hai'), null, null, null);
    kq := kq || jsonb_build_object('b', 3, 'v', 'room_pair: máy chủ chưa thấy ai nhưng em 1 đang chờ', 'm', 'retry', 't', v);

    -- 4. Em 2 vào với người chờ đã khác (máy chủ tưởng em 3): đọc lại, không ghi phòng.
    v := public.room_pair(pg_temp.s2c_cho(s2, v_class, v_bai, g, 'Thử Hai'), s3,
                          pg_temp.s2c_phong(p1, v_class, v_bai, g, false),
                          jsonb_build_array(pg_temp.s2c_ghe(p1, 1, s3, 'Thử Ba'), pg_temp.s2c_ghe(p1, 2, s2, 'Thử Hai')));
    kq := kq || jsonb_build_object('b', 4, 'v', 'room_pair: người chờ đã khác', 'm', 'retry', 't', v);
    select count(*)::text into v from public.rooms where id = p1;
    kq := kq || jsonb_build_object('b', 5, 'v', 'sau retry: chưa có phòng nào', 'm', '0', 't', v);

    -- 6. Em 2 vào, đúng em 1 đang chờ: ghép.
    v := public.room_pair(pg_temp.s2c_cho(s2, v_class, v_bai, g, 'Thử Hai'), s1,
                          pg_temp.s2c_phong(p1, v_class, v_bai, g, false),
                          jsonb_build_array(pg_temp.s2c_ghe(p1, 1, s1, 'Thử Một'), pg_temp.s2c_ghe(p1, 2, s2, 'Thử Hai')));
    kq := kq || jsonb_build_object('b', 6, 'v', 'room_pair: ghép em 1 với em 2', 'm', 'matched', 't', v);
    select string_agg(case when room_id = p1 then 'phong1' else coalesce(room_id::text, 'null') end, ',' order by nickname desc)
      into v from public.match_queue where student_id in (s1, s2);
    kq := kq || jsonb_build_object('b', 7, 'v', 'hàng chờ em 1, em 2 trỏ tới phòng', 'm', 'phong1,phong1', 't', v);
    select status || '/' || question_count || '/' || has_bot || '/' || jsonb_array_length(words) || '/' ||
           (select count(*) from public.room_players where room_id = p1)
      into v from public.rooms where id = p1;
    kq := kq || jsonb_build_object('b', 8, 'v', 'phòng 1: trạng thái/số câu/bot/số từ/số ghế', 'm', 'waiting/4/false/4/2', 't', v);
    select string_agg(seat || ':' || nickname || ':' || is_bot || ':' || answered || ':' || cardinality(wrong_word_ids), ',' order by seat)
      into v from public.room_players where room_id = p1;
    kq := kq || jsonb_build_object('b', 9, 'v', 'phòng 1: hai ghế', 'm', '1:Thử Một:false:0:0,2:Thử Hai:false:0:0', 't', v);

    -- 10. Em 3 vào khi không còn ai chờ.
    v := public.room_pair(pg_temp.s2c_cho(s3, v_class, v_bai, g, 'Thử Ba'), null, null, null);
    kq := kq || jsonb_build_object('b', 10, 'v', 'room_pair: em 3 vào, em 1 và em 2 đã ghép', 'm', 'waiting', 't', v);

    -- 11. Em 4 ghép với em 3 nhưng phòng mang lớp khác: phải báo lỗi, không ghi gì.
    begin
      v := public.room_pair(pg_temp.s2c_cho(s4, v_class, v_bai, g, 'Thử Bốn'), s3,
                            pg_temp.s2c_phong(p2, v_khac, v_bai, g, false),
                            jsonb_build_array(pg_temp.s2c_ghe(p2, 1, s3, 'Thử Ba'), pg_temp.s2c_ghe(p2, 2, s4, 'Thử Bốn')));
    exception when others then v := 'LỖI: ' || sqlerrm;
    end;
    kq := kq || jsonb_build_object('b', 11, 'v', 'room_pair: phòng sai lớp', 'm', 'LỖI: room_pair: room does not fit the pair', 't', v);

    -- 12. Em 4 ghép với em 3 nhưng ghế không phải hai em: phải báo lỗi.
    begin
      v := public.room_pair(pg_temp.s2c_cho(s4, v_class, v_bai, g, 'Thử Bốn'), s3,
                            pg_temp.s2c_phong(p2, v_class, v_bai, g, false),
                            jsonb_build_array(pg_temp.s2c_ghe(p2, 1, s1, 'Thử Một'), pg_temp.s2c_ghe(p2, 2, s4, 'Thử Bốn')));
    exception when others then v := 'LỖI: ' || sqlerrm;
    end;
    kq := kq || jsonb_build_object('b', 12, 'v', 'room_pair: ghế không phải hai em', 'm', 'LỖI: room_pair: room does not fit the pair', 't', v);
    select count(*)::text || '/' || coalesce((select room_id::text from public.match_queue where student_id = s3), 'null')
      into v from public.rooms where id = p2;
    kq := kq || jsonb_build_object('b', 13, 'v', 'sau hai lỗi: không có phòng 2, em 3 vẫn chờ', 'm', '0/null', 't', v);

    -- 14. Em 3 chờ một mình: mở phòng với bot.
    v := public.room_match_bot(s3, pg_temp.s2c_phong(p3, v_class, v_bai, g, true),
                               jsonb_build_array(pg_temp.s2c_ghe(p3, 1, s3, 'Thử Ba'), pg_temp.s2c_ghe(p3, 2, null, 'Bạn Máy')))::text;
    kq := kq || jsonb_build_object('b', 14, 'v', 'room_match_bot: em 3 còn trong hàng chờ', 'm', 'true', 't', v);
    select (select case when room_id = p3 then 'phong3' else coalesce(room_id::text, 'null') end from public.match_queue where student_id = s3)
           || '/' || (select bot_difficulty from public.rooms where id = p3)
           || '/' || (select is_bot || ':' || coalesce(student_id::text, 'null') || ':' || nickname from public.room_players where room_id = p3 and seat = 2)
      into v;
    kq := kq || jsonb_build_object('b', 15, 'v', 'phòng bot: hàng chờ/độ khó/ghế 2', 'm', 'phong3/medium/true:null:Bạn Máy', 't', v);

    -- 16. Gọi lại cho em 3 (đã ghép): không đổi gì.
    v := public.room_match_bot(s3, pg_temp.s2c_phong(p4, v_class, v_bai, g, true),
                               jsonb_build_array(pg_temp.s2c_ghe(p4, 1, s3, 'Thử Ba'), pg_temp.s2c_ghe(p4, 2, null, 'Bạn Máy')))::text;
    kq := kq || jsonb_build_object('b', 16, 'v', 'room_match_bot: em 3 đã ghép', 'm', 'false', 't', v);
    -- 17. Em 1 đã ghép với em 2: không đổi gì.
    v := public.room_match_bot(s1, pg_temp.s2c_phong(p4, v_class, v_bai, g, true),
                               jsonb_build_array(pg_temp.s2c_ghe(p4, 1, s1, 'Thử Một'), pg_temp.s2c_ghe(p4, 2, null, 'Bạn Máy')))::text;
    kq := kq || jsonb_build_object('b', 17, 'v', 'room_match_bot: em 1 đã ghép', 'm', 'false', 't', v);
    select count(*)::text into v from public.rooms where id = p4;
    kq := kq || jsonb_build_object('b', 18, 'v', 'sau hai lần false: không có phòng 4', 'm', '0', 't', v);

    -- 19. Em 4 chờ rồi được mở "phòng bot" mà has_bot = false: phải báo lỗi.
    perform public.room_pair(pg_temp.s2c_cho(s4, v_class, v_bai, g, 'Thử Bốn'), null, null, null);
    begin
      v := public.room_match_bot(s4, pg_temp.s2c_phong(p4, v_class, v_bai, g, false),
                                 jsonb_build_array(pg_temp.s2c_ghe(p4, 1, s4, 'Thử Bốn'), pg_temp.s2c_ghe(p4, 2, null, 'Bạn Máy')))::text;
    exception when others then v := 'LỖI: ' || sqlerrm;
    end;
    kq := kq || jsonb_build_object('b', 19, 'v', 'room_match_bot: phòng không có bot', 'm', 'LỖI: room_match_bot: room does not fit the entry', 't', v);

    raise exception using errcode = 'P0001', message = 's2c-huy';
  exception
    when raise_exception then
      if sqlerrm <> 's2c-huy' then raise; end if;
  end;

  -- 20. Sau khi huỷ: không còn dòng thử nào.
  select (select count(*) from public.classes where id = v_class) || '/' ||
         (select count(*) from public.students where id in (s1, s2, s3, s4)) || '/' ||
         (select count(*) from public.lessons where id = v_bai) || '/' ||
         (select count(*) from public.match_queue where student_id in (s1, s2, s3, s4)) || '/' ||
         (select count(*) from public.rooms where id in (p1, p2, p3, p4))
    into v;
  kq := kq || jsonb_build_object('b', 20, 'v', 'dữ liệu thử đã huỷ: lớp/học sinh/bài/hàng chờ/phòng', 'm', '0/0/0/0/0', 't', v);

  return query
    select (e ->> 'b')::int, e ->> 'v', e ->> 'm', e ->> 't', (e ->> 'm') is not distinct from (e ->> 't')
      from jsonb_array_elements(kq) e
     order by 1;
end;
$fn$;

select * from pg_temp.s2c_thu_ham_phong();

rollback;
