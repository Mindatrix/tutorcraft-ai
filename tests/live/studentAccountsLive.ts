import { randomInt } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createStudentAccounts, MemoryStudentAccountStore, type LoginResult, type StudentAccountStore } from '../../src/server/studentAccounts';
import { SupabaseStudentAccountStore } from '../../src/server/studentAccountsDb';
import { strongPassword } from '../../src/config/passwordPolicy';

// Live check of student accounts on the REAL database (owner, 08/12/2026). Not part of `npm test`.
// Everything it makes is test data: two tutor accounts zz_test_tutor_a / _b @example.com (names
// "ZZ_TEST_ …"), their classes "ZZ_TEST_ …" and students "ZZ_TEST_ …". It cleans up at the end
// (deleting the two test tutors removes their classes and students: on delete cascade).
// PINs and keys are never printed.
//
//   node --env-file=.env.local .test-build/tests/live/studentAccountsLive.js run       check, then clean
//   node --env-file=.env.local .test-build/tests/live/studentAccountsLive.js cleanup   clean only
//   node .test-build/tests/live/studentAccountsLive.js memory                          dry run, no database
//
// Needs both migrations applied: 20261207_student_accounts.sql and 20261208_student_accounts_lockout.sql.

const TEST_EMAIL = /^zz_test_tutor_[ab]@example\.com$/;
const EMAILS = ['zz_test_tutor_a@example.com', 'zz_test_tutor_b@example.com'];

let failures = 0;
function check(ok: boolean, what: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${what}`);
}
const isOk = (r: LoginResult) => r.ok;
const kind = (r: LoginResult) => (r.ok ? 'ok' : r.kind);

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
  // Any ZZ_TEST_ class left anywhere (e.g. made by hand under a real tutor): its students go with it.
  const { data: left, error } = await admin.from('classes').delete().like('name', 'ZZ\\_TEST\\_%').select('id');
  if (error) throw new Error(`Không xoá được lớp thử: ${error.message}`);
  const { count } = await admin.from('classes').select('id', { count: 'exact', head: true }).like('name', 'ZZ\\_TEST\\_%');
  console.log(`DỌN: xoá ${removed} tài khoản gia sư thử, ${left?.length ?? 0} lớp ZZ_TEST_ còn sót. Còn lại: ${count ?? '?'} lớp ZZ_TEST_.`);
}

async function testTutor(admin: SupabaseClient, email: string, label: string): Promise<{ id: string; password: string }> {
  // 24 characters from node:crypto, with lower, upper, digit and special (the project's password rule).
  // Kept in memory only, never printed.
  const password = strongPassword((max) => randomInt(max), 24);
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `ZZ_TEST_ ${label}` } });
  if (error || !data.user) throw new Error(`Không tạo được gia sư thử: ${error?.message}`);
  // The signup trigger makes the profiles row; make sure (classes.tutor_id references it).
  await admin.from('profiles').upsert({ id: data.user.id, role: 'tutor', full_name: `ZZ_TEST_ ${label}` }, { onConflict: 'id', ignoreDuplicates: true });
  return { id: data.user.id, password };
}

async function scenario(store: StudentAccountStore, A: string, B: string) {
  const accounts = createStudentAccounts({ store });
  const cls = await accounts.createClass(A, 'ZZ_TEST_ Lớp thử');
  check(/^[A-HJ-NP-Z2-9]{6}$/.test(cls.code), 'tạo lớp ZZ_TEST_, mã lớp đúng định dạng');
  const pins = await accounts.addStudents(A, cls.id, 'ZZ_TEST_ An\nZZ_TEST_ Bình');
  check(pins.length === 2, 'thêm 2 học sinh, mỗi em một PIN (không in ra)');
  let dupRefused = false;
  await accounts.addStudents(A, cls.id, 'zz_test_ binh').catch(() => (dupRefused = true));
  check(dupRefused, 'từ chối tên trùng khi bỏ dấu (zz_test_ binh)');

  const [an, binh] = pins;
  const wrongPin = an.pin === '482913' ? '482914' : '482913';
  const first = await accounts.login(cls.code, 'ZZ_TEST_ An', an.pin);
  check(isOk(first), 'đăng nhập đúng');
  check(isOk(await accounts.login(cls.code.toLowerCase(), 'zz_test_ binh', binh.pin)), 'đăng nhập tên không dấu, chữ thường');
  check(kind(await accounts.login(cls.code, 'ZZ_TEST_ Không Có', an.pin)) === 'failed', 'tên không có trong lớp: câu báo chung');

  for (let i = 1; i <= 4; i += 1) await accounts.login(cls.code, 'ZZ_TEST_ An', wrongPin);
  const fifth = await accounts.login(cls.code, 'ZZ_TEST_ An', wrongPin);
  const minutes = !fifth.ok && fifth.kind === 'locked' ? Math.round((fifth.until - Date.now()) / 60_000) : -1;
  check(minutes >= 13 && minutes <= 17, `sai 5 lần: khoá khoảng 15 phút theo giờ DB (thấy ${minutes} phút)`);
  check(kind(await accounts.login(cls.code, 'ZZ_TEST_ An', an.pin)) === 'locked', 'đang khoá: PIN đúng cũng bị từ chối');
  await accounts.unlockStudent(A, cls.id, an.id);
  const afterUnlock = await accounts.login(cls.code, 'ZZ_TEST_ An', an.pin);
  check(isOk(afterUnlock), 'gia sư mở khoá: đăng nhập lại được');

  const fresh = await accounts.resetPin(A, cls.id, an.id);
  const oldSession = afterUnlock.ok ? await accounts.me(afterUnlock.cookie) : null;
  check(!!oldSession && !oldSession.ok && oldSession.reason === 'signed_out', 'cấp lại PIN: phiên cũ bị đăng xuất');
  const withNew = await accounts.login(cls.code, 'ZZ_TEST_ An', fresh.pin);
  check(isOk(withNew), 'PIN mới đăng nhập được');

  await accounts.signOutEverywhere(A, cls.id, an.id);
  const gone = withNew.ok ? await accounts.me(withNew.cookie) : null;
  check(!!gone && !gone.ok && gone.reason === 'signed_out', 'đăng xuất mọi thiết bị: phiên bị đăng xuất');
  const again = await accounts.login(cls.code, 'ZZ_TEST_ An', fresh.pin);
  check(isOk(again), 'đăng xuất mọi thiết bị: PIN vẫn dùng được');

  if (again.ok) {
    const weak = await accounts.changePin(again.cookie, fresh.pin, '123456', '123456');
    check(!weak.ok && weak.kind === 'invalid', 'học sinh đổi PIN: từ chối PIN yếu 123456');
    const own = await accounts.changePin(again.cookie, fresh.pin, '730146', '730146');
    check(own.ok && (await accounts.me(own.cookie)).ok, 'học sinh đổi PIN: máy này vẫn đăng nhập');
  }

  let crossDenied = 0;
  for (const t of [accounts.listStudents(B, cls.id), accounts.resetPin(B, cls.id, an.id), accounts.unlockStudent(B, cls.id, an.id), accounts.deleteStudent(B, cls.id, an.id), accounts.setArchived(B, cls.id, true)]) {
    await t.then(
      () => undefined,
      () => (crossDenied += 1),
    );
  }
  check(crossDenied === 5, 'gia sư B không thao tác được lớp của gia sư A (5/5 bị từ chối)');

  const moved = await accounts.changeClassCode(A, cls.id);
  check(moved.code !== cls.code && !(await accounts.login(cls.code, 'ZZ_TEST_ Bình', binh.pin)).ok, 'đổi mã lớp: mã cũ hết dùng');
  await accounts.setArchived(A, cls.id, true);
  check(kind(await accounts.login(moved.code, 'ZZ_TEST_ Bình', binh.pin)) === 'archived', 'lưu trữ lớp: học sinh được báo lớp đã lưu trữ');
  await accounts.setArchived(A, cls.id, false);
  check(isOk(await accounts.login(moved.code, 'ZZ_TEST_ Bình', binh.pin)), 'khôi phục lớp: đăng nhập lại được');
  await accounts.deleteStudent(A, cls.id, binh.id);
  check(!(await accounts.login(moved.code, 'ZZ_TEST_ Bình', binh.pin)).ok, 'xoá học sinh: không đăng nhập được nữa');
  return cls;
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'memory') {
    await scenario(new MemoryStudentAccountStore(), 'zz-test-a', 'zz-test-b');
    console.log(failures ? `\n${failures} mục LỖI.` : '\nTất cả ĐẠT (chạy trong bộ nhớ, không đụng DB).');
    process.exitCode = failures ? 1 : 0;
    return;
  }
  if (cmd !== 'run' && cmd !== 'cleanup') {
    console.log('Dùng: run | cleanup | memory');
    process.exitCode = 2;
    return;
  }
  const url = env('NEXT_PUBLIC_SUPABASE_URL');
  const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  if (cmd === 'cleanup') return cleanup(admin);

  const probe = await admin.from('students').select('last_failed_at').limit(1);
  if (probe.error) {
    console.log('DỪNG: chưa có cột students.last_failed_at. Hãy áp migration 20261208_student_accounts_lockout.sql trước.');
    process.exitCode = 1;
    return;
  }
  await cleanup(admin); // leftovers from an earlier run
  try {
    const a = await testTutor(admin, EMAILS[0], 'Gia sư A');
    const b = await testTutor(admin, EMAILS[1], 'Gia sư B');
    const cls = await scenario(new SupabaseStudentAccountStore(admin), a.id, b.id);

    // Row-level security, through the browser's key with each test tutor signed in.
    const anonKey = env('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    const as = async (email: string, password: string) => {
      const c = createClient(url, anonKey, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw new Error(`Gia sư thử chưa đăng nhập được: ${error.message}`);
      return c;
    };
    const ca = await as(EMAILS[0], a.password);
    const cb = await as(EMAILS[1], b.password);
    const nobody = createClient(url, anonKey, { auth: { persistSession: false } });
    const seesA = await ca.from('classes').select('id').eq('id', cls.id);
    check((seesA.data?.length ?? 0) === 1, 'RLS: gia sư A thấy lớp của mình');
    const seesB = await cb.from('classes').select('id').eq('id', cls.id);
    check(!seesB.error && (seesB.data?.length ?? 0) === 0, 'RLS: gia sư B không thấy lớp của A');
    const studentsB = await cb.from('students').select('id').eq('class_id', cls.id);
    check(!studentsB.error && (studentsB.data?.length ?? 0) === 0, 'RLS: gia sư B không thấy học sinh của A');
    const hash = await ca.from('students').select('pin_hash').eq('class_id', cls.id);
    check(!!hash.error, 'quyền cột: gia sư A cũng không đọc được pin_hash');
    const anon = await nobody.from('students').select('id').eq('class_id', cls.id);
    check(!!anon.error || (anon.data?.length ?? 0) === 0, 'người lạ (chưa đăng nhập) không đọc được học sinh');
    const steal = await cb.from('classes').update({ name: 'ZZ_TEST_ bị sửa' }).eq('id', cls.id).select('id');
    check((steal.data?.length ?? 0) === 0, 'RLS: gia sư B không sửa được lớp của A');
    await ca.auth.signOut();
    await cb.auth.signOut();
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
