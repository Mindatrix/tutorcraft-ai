import { randomInt } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { COOKIE_NAME, createStudentAccounts } from '../../src/server/studentAccounts';
import { SupabaseStudentAccountStore } from '../../src/server/studentAccountsDb';
import { SupabaseMatchStore } from '../../src/server/matchStore';
import { accountResultsFrom } from '../../src/server/studentRoutes';
import { accountKey, linkedAccount, resultsByStudent } from '../../src/server/studentLink';
import { strongPassword } from '../../src/config/passwordPolicy';

// Live check of feat/student-match-link on the REAL database (08/12/2026). Not part of `npm test`.
// It checks what the memory tests cannot: the tc_student cookie against real rows, the open match
// read from `matches`, the acct:<id> key in battle_results, and the tutor's results query (the join
// battle_results → battles, filtered by battles.tutor_id).
//
// Everything it makes is test data: tutors zz_test_link_a / _b @example.com ("ZZ_TEST_ …"), a class,
// students, battles, a match and results, all named "ZZ_TEST_ …". Deleting the two tutors removes
// the rest (profiles → classes → students; profiles → battles → matches, battle_results: cascade).
// PINs, cookies and keys are never printed.
//
//   rm -rf .test-build && npx tsc -p tsconfig.test.json
//   node --env-file=.env.local .test-build/tests/live/studentMatchLinkLive.js run       check, then clean
//   node --env-file=.env.local .test-build/tests/live/studentMatchLinkLive.js cleanup   clean only

const TEST_EMAIL = /^zz_test_link_[ab]@example\.com$/;
const EMAILS = ['zz_test_link_a@example.com', 'zz_test_link_b@example.com'];
const TOPIC_A = 'ZZ_TEST_ Nối trận (gia sư A)';
const TOPIC_B = 'ZZ_TEST_ Trận của gia sư B';

let failures = 0;
function check(ok: boolean, what: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${what}`);
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Thiếu biến môi trường ${name} (chạy với --env-file=.env.local).`);
  return v;
}

async function cleanup(admin: SupabaseClient) {
  let removed = 0;
  for (let page = 1; page < 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Không đọc được danh sách tài khoản: ${error.message}`);
    for (const u of data.users) {
      if (u.email && TEST_EMAIL.test(u.email)) {
        const { error: e } = await admin.auth.admin.deleteUser(u.id);
        if (e) throw new Error(`Không xoá được tài khoản thử: ${e.message}`);
        removed += 1;
      }
    }
    if (data.users.length < 200) break;
  }
  // Leftovers made under another tutor (should be none): their matches and results go with them.
  const battles = await admin.from('battles').delete().like('raw_input', 'ZZ\\_TEST\\_%').select('id');
  if (battles.error) throw new Error(`Không xoá được đấu trường thử: ${battles.error.message}`);
  const classes = await admin.from('classes').delete().like('name', 'ZZ\\_TEST\\_%').select('id');
  if (classes.error) throw new Error(`Không xoá được lớp thử: ${classes.error.message}`);
  const left = await Promise.all([
    admin.from('battles').select('id', { count: 'exact', head: true }).like('raw_input', 'ZZ\\_TEST\\_%'),
    admin.from('classes').select('id', { count: 'exact', head: true }).like('name', 'ZZ\\_TEST\\_%'),
    admin.from('battle_results').select('id', { count: 'exact', head: true }).like('nickname', 'ZZ\\_TEST\\_%'),
  ]);
  console.log(
    `DỌN: xoá ${removed} gia sư thử, ${battles.data?.length ?? 0} đấu trường và ${classes.data?.length ?? 0} lớp ZZ_TEST_ còn sót. ` +
      `Còn lại: ${left[0].count ?? '?'} đấu trường, ${left[1].count ?? '?'} lớp, ${left[2].count ?? '?'} kết quả ZZ_TEST_.`,
  );
}

async function testTutor(admin: SupabaseClient, email: string, label: string): Promise<string> {
  // Never used to sign in here; strong anyway (the project's password rule), never printed.
  const password = strongPassword((max) => randomInt(max), 24);
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `ZZ_TEST_ ${label}` } });
  if (error || !data.user) throw new Error(`Không tạo được gia sư thử: ${error?.message}`);
  await admin.from('profiles').upsert({ id: data.user.id, role: 'tutor', full_name: `ZZ_TEST_ ${label}` }, { onConflict: 'id', ignoreDuplicates: true });
  return data.user.id;
}

async function testBattle(admin: SupabaseClient, tutorId: string, topic: string): Promise<string> {
  const { data, error } = await admin.from('battles').insert([{ tutor_id: tutorId, raw_input: topic, questions: [], config: { classCode: 'ZZ_TEST_' } }]).select('id').single();
  if (error || !data) throw new Error(`Không tạo được đấu trường thử: ${error?.message}`);
  return String(data.id);
}

async function testMatch(admin: SupabaseClient, battleId: string, tutorId: string): Promise<string> {
  const { data, error } = await admin.from('matches').insert([{ battle_id: battleId, tutor_id: tutorId, class_code: 'ZZ_TEST_', seed_key: 'zz-test-seed', status: 'lobby' }]).select('id').single();
  if (error || !data) throw new Error(`Không tạo được trận thử: ${error?.message}`);
  return String(data.id);
}

async function scenario(admin: SupabaseClient) {
  const A = await testTutor(admin, EMAILS[0], 'Gia sư A');
  const B = await testTutor(admin, EMAILS[1], 'Gia sư B');
  const accounts = createStudentAccounts({ store: new SupabaseStudentAccountStore(admin) });
  const cls = await accounts.createClass(A, 'ZZ_TEST_ Lớp nối trận');
  const [an, binh] = await accounts.addStudents(A, cls.id, 'ZZ_TEST_ An\nZZ_TEST_ Bình');
  const login = await accounts.login(cls.code, 'ZZ_TEST_ An', an.pin);
  check(login.ok, 'học sinh ZZ_TEST_ An đăng nhập được (cookie tc_student, không in ra)');
  if (!login.ok) return;
  const req = new Request('https://tutorcraft.test/api/session', { method: 'POST', headers: { cookie: `${COOKIE_NAME}=${encodeURIComponent(login.cookie)}` } });

  const battleA = await testBattle(admin, A, TOPIC_A);
  const battleB = await testBattle(admin, B, TOPIC_B);
  const store = new SupabaseMatchStore(admin);
  const openMatch = async (battleId: string) => {
    const m = await store.forBattle(battleId);
    return { open: !!m && m.status !== 'ended', tutorId: m?.tutorId ?? null };
  };
  const deps = { accounts: () => accounts, openMatch };

  check((await linkedAccount(req, battleA, deps)) === null, 'chưa mở trận lớp: không gắn tài khoản (chơi luyện tập như cũ)');
  await testMatch(admin, battleA, A);
  await testMatch(admin, battleB, B);
  const linked = await linkedAccount(req, battleA, deps);
  check(linked?.studentId === an.id && linked.tutorId === A, 'trận lớp đang mở của gia sư A: gắn đúng tài khoản An');
  check((await linkedAccount(req, battleB, deps)) === null, 'trận của gia sư B: không gắn (tài khoản không lộ sang gia sư khác)');

  // Results as the server stores them at the end of a match (persistResult writes rec.studentKey).
  const row = (battleId: string, key: string, nickname: string, correct: number, answered: number) => ({
    battle_id: battleId,
    class_code: 'ZZ_TEST_',
    student_key: key,
    nickname,
    avatar: '🐣',
    correct,
    answered,
    accuracy: answered ? correct / answered : 0,
    gems: 0,
    exp: 0,
  });
  const ins = await admin.from('battle_results').insert([
    row(battleA, accountKey(an.id), 'ZZ_TEST_ An', 4, 5),
    row(battleB, accountKey(an.id), 'ZZ_TEST_ An', 3, 3),
    row(battleA, 'zz-test-device-key', 'ZZ_TEST_ Máy lạ', 5, 5),
  ]);
  check(!ins.error, `battle_results nhận khoá acct:<id> (${accountKey(an.id).length} ký tự)${ins.error ? `: ${ins.error.message}` : ''}`);

  const keys = [accountKey(an.id), accountKey(binh.id)];
  const forA = await accountResultsFrom(admin, keys, A);
  check(forA.length === 1 && forA[0].battleId === battleA && forA[0].topic === TOPIC_A, 'gia sư A chỉ thấy kết quả trên đấu trường của A (nối battles, lọc tutor_id)');
  const forB = await accountResultsFrom(admin, keys, B);
  check(forB.length === 1 && forB[0].battleId === battleB, 'gia sư B chỉ thấy kết quả trên đấu trường của B');
  const byStudent = resultsByStudent([{ id: an.id, nickname: an.nickname }, { id: binh.id, nickname: binh.nickname }], forA);
  check(byStudent[0].played === 1 && byStudent[0].correct === 4 && byStudent[0].answered === 5, 'bảng theo học sinh: An 1 trận, đúng 4/5');
  check(byStudent[1].played === 0, 'bảng theo học sinh: Bình chưa có trận; kết quả của máy lạ không bị tính cho ai');
}

async function main() {
  const cmd = process.argv[2];
  if (cmd !== 'run' && cmd !== 'cleanup') {
    console.log('Dùng: run | cleanup');
    process.exitCode = 2;
    return;
  }
  const admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  if (cmd === 'cleanup') return cleanup(admin);
  await cleanup(admin); // leftovers from an earlier run
  try {
    await scenario(admin);
  } catch (e) {
    failures += 1;
    console.log(`LỖI  ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    await cleanup(admin);
  }
  console.log(failures ? `\n${failures} mục LỖI.` : '\nTất cả ĐẠT. Dữ liệu ZZ_TEST_ đã được dọn.');
  process.exitCode = failures ? 1 : 0;
}

void main();
