import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  EXAM_FORMATS,
  REFERENCE_NOTICE,
  UNVERIFIED_LABEL,
  filterExamFormats,
  sumNumericQuestions,
  validateExamFormats,
} from '../src/components/grammar/examFormats';

test('exam-formats.json: du lieu hop le, du 6 ky thi, reviewStatus draft, co verifiedAt va nguon, THPT = 40 cau', () => {
  assert.deepEqual(validateExamFormats(EXAM_FORMATS), []);
  assert.equal(EXAM_FORMATS.length, 6);

  for (const exam of EXAM_FORMATS) {
    assert.equal(exam.reviewStatus, 'draft', `${exam.id} phải để reviewStatus = draft`);
    assert.ok(exam.verifiedAt.trim().length > 0, `${exam.id} thiếu verifiedAt`);
    assert.ok(exam.nguon.trim().length > 0, `${exam.id} thiếu nguon`);
  }

  const thpt = EXAM_FORMATS.find((e) => e.id === 'thpt-2026');
  assert.ok(thpt, 'Thiếu THPT 2026');
  assert.equal(sumNumericQuestions(thpt), 40, 'Tổng số câu các phần THPT 2026 phải bằng 40');

  const hn10 = EXAM_FORMATS.find((e) => e.id === 'vao-10-ha-noi-2026');
  assert.ok(hn10, 'Thiếu Vào lớp 10 Hà Nội 2026');
  assert.equal(sumNumericQuestions(hn10), 40);
  assert.ok(
    hn10.ghiChu.some((g) => g.includes('Mỗi tỉnh/thành một đề')),
    'Vào lớp 10 Hà Nội phải ghi rõ mỗi tỉnh/thành một đề',
  );

  const hcm10 = EXAM_FORMATS.find((e) => e.id === 'vao-10-tphcm-2026');
  assert.ok(hcm10, 'Thiếu Vào lớp 10 TP.HCM 2026');
  assert.equal(hcm10.tongThoiGian, '90 phút');
  assert.equal(hcm10.phanThi[0].soCau, UNVERIFIED_LABEL);
});

test('filterExamFormats: loc dung theo Huong (all / cert / school)', () => {
  const all = filterExamFormats(EXAM_FORMATS, 'all');
  const cert = filterExamFormats(EXAM_FORMATS, 'cert');
  const school = filterExamFormats(EXAM_FORMATS, 'school');

  assert.equal(all.length, 6);
  assert.deepEqual(
    cert.map((e) => e.id).sort(),
    ['ielts', 'toefl-ibt-2026', 'vstep'],
  );
  assert.deepEqual(
    school.map((e) => e.id).sort(),
    ['thpt-2026', 'vao-10-ha-noi-2026', 'vao-10-tphcm-2026'],
  );
});

test('ExamFormatsPage & route: khong dung token mau cam, nut >=44px, route khong mo coi', () => {
  const pageRoute = path.resolve(process.cwd(), 'app/dictionary-demo/dang-bai-ky-thi/page.tsx');
  const componentPath = path.resolve(process.cwd(), 'src/components/grammar/ExamFormatsPage.tsx');
  const grammarViewPath = path.resolve(process.cwd(), 'src/components/grammar/GrammarView.tsx');

  assert.ok(fs.existsSync(pageRoute), 'Route app/dictionary-demo/dang-bai-ky-thi/page.tsx phải tồn tại');

  const componentSrc = fs.readFileSync(componentPath, 'utf8');
  assert.ok(!/\bbg-background\b/.test(componentSrc), 'Không được dùng bg-background');
  assert.ok(!/\btext-background\b/.test(componentSrc), 'Không được dùng text-background');
  assert.ok(!/\btext-foreground\b/.test(componentSrc), 'Không được dùng text-foreground');
  assert.ok(componentSrc.includes('min-h-[44px]'), 'Nút tương tác phải đạt min-h-[44px] (G15)');
  assert.ok(componentSrc.includes('REFERENCE_NOTICE'), 'Phải hiển thị dòng tham khảo ở lệ phí/lịch thi');
  assert.equal(REFERENCE_NOTICE, 'Tham khảo, kiểm tại trang tổ chức thi');

  const grammarViewSrc = fs.readFileSync(grammarViewPath, 'utf8');
  assert.ok(
    grammarViewSrc.includes('/dictionary-demo/dang-bai-ky-thi'),
    'Tab Ngữ pháp phải gắn đường dẫn tới /dictionary-demo/dang-bai-ky-thi (không để trang mồ côi)',
  );
});
