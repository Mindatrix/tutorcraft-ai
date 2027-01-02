import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMS, type GrammarTopic } from '../src/components/grammar/schema';
import { examsOf, examsWithTopics, filterTopics, resolveSelectedExam } from '../src/components/grammar/grammarNav';
import { GRAMMAR_TOPICS } from '../src/components/grammar/topics';

test('examsWithTopics: chỉ trả về kỳ thi có ít nhất 1 chủ điểm, giữ đúng thứ tự EXAMS', () => {
  const sample: Pick<GrammarTopic, 'exams'>[] = [
    { exams: ['Vao10', 'IELTS'] },
    { exams: ['SAT'] },
  ];
  assert.deepEqual(
    examsWithTopics(sample, EXAMS).map((e) => e.id),
    ['IELTS', 'SAT', 'Vao10'],
  );
  assert.deepEqual(
    examsWithTopics(sample, examsOf('school')).map((e) => e.id),
    ['Vao10'],
  );
  assert.deepEqual(examsWithTopics([], EXAMS), []);
});

test('examsWithTopics với dữ liệu thật hiện tại: THPT không xuất hiện, các kỳ thi có chủ điểm vẫn hiện', () => {
  const allVisible = examsWithTopics(GRAMMAR_TOPICS, EXAMS).map((e) => e.id);
  assert.ok(!allVisible.includes('THPT'), 'THPT phải bị ẩn khi chưa có chủ điểm nào');

  const schoolTopics = filterTopics(GRAMMAR_TOPICS, 'school', null);
  const schoolVisible = examsWithTopics(schoolTopics, examsOf('school')).map((e) => e.id);
  assert.deepEqual(schoolVisible, ['GiuaKy', 'CuoiKy', 'Vao10']);
});

test('examsWithTopics theo dữ liệu: thêm 1 chủ điểm giả gắn THPT thì THPT xuất hiện lại', () => {
  const withMockThpt: Pick<GrammarTopic, 'exams'>[] = [
    ...GRAMMAR_TOPICS,
    { exams: ['THPT'] },
  ];
  const schoolVisible = examsWithTopics(withMockThpt, examsOf('school')).map((e) => e.id);
  assert.ok(schoolVisible.includes('THPT'), 'THPT phải tự xuất hiện khi có chủ điểm gắn nhãn');
  assert.deepEqual(schoolVisible, ['GiuaKy', 'CuoiKy', 'Vao10', 'THPT']);
});

test('resolveSelectedExam: kỳ thi đang chọn không có trong danh sách hiển thị thì quay về null (Tất cả)', () => {
  const schoolVisible = examsWithTopics(
    filterTopics(GRAMMAR_TOPICS, 'school', null),
    examsOf('school'),
  );
  assert.equal(resolveSelectedExam('THPT', schoolVisible), null);
  assert.equal(resolveSelectedExam('Vao10', schoolVisible), 'Vao10');
  assert.equal(resolveSelectedExam(null, schoolVisible), null);
  assert.equal(resolveSelectedExam('Vao10', []), null);
});
