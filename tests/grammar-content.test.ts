import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXAMS, loadTopics, validateCollection, validateTopic, type GrammarTopic } from '../src/components/grammar/schema';
import { examsOf, filterTopics, groupTopics, navSearch, parseNav, scoreQuickCheck } from '../src/components/grammar/grammarNav';
import { GRAMMAR_TOPICS } from '../src/components/grammar/topics';

const DIR = path.resolve(process.cwd(), 'content/grammar');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
const raws = files.map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as GrammarTopic);
const good = raws.find((t) => t.id === 'present-simple')!;
const withChange = (change: Record<string, unknown>) => ({ ...structuredClone(good), ...change });

test('kho ngữ pháp: mọi file đúng schema, tên file trùng id, đã khai báo trong topics.ts', () => {
  assert.deepEqual(validateCollection(raws), []);
  files.forEach((f, i) => assert.equal(f, `${raws[i].id}.json`));
  assert.deepEqual(GRAMMAR_TOPICS.map((t) => t.id).sort(), raws.map((t) => t.id).sort());
});

test('validateTopic bắt từng loại lỗi', () => {
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ id: 'Present Simple' }, /id phải là kebab-case/],
    [{ title_vi: ' ' }, /title_vi/],
    [{ group: 'toString' }, /group không hợp lệ/],
    [{ cefr: 'A3' }, /cefr không hợp lệ/],
    [{ exams: ['IELTS', 'KET'] }, /exams\[1\] không hợp lệ/],
    [{ tracks: ['cert'] }, /không khớp ở "school"/],
    [{ form: { affirmative: 'S + V', negative: '' } }, /form\.negative/],
    [{ usage: [] }, /usage phải có ít nhất 1/],
    [{ examples: good.examples.slice(1) }, /examples phải có đúng 3/],
    [{ quick_check: good.quick_check.slice(1) }, /quick_check phải có đúng 5/],
    [{ quick_check: good.quick_check.map((q) => ({ ...q, answerIndex: 4 })) }, /answerIndex nằm ngoài/],
    [{ quick_check: good.quick_check.map((q) => ({ ...q, options: ['go', 'go'], answerIndex: 0 })) }, /options có mục trùng/],
    [{ related: ['present-simple'] }, /chính nó/],
    [{ reviewStatus: 'done' }, /reviewStatus/],
    [{ sources: [{ kind: 'viết gốc', date: '14/12/2026' }] }, /YYYY-MM-DD/],
    [{ signal: [] }, /trường lạ: signal/],
  ];
  for (const [change, message] of cases) assert.match(validateTopic(withChange(change)).join('\n'), message);
  for (const junk of [null, 'x', [], {}]) assert.ok(validateTopic(junk).length > 0);
});

test('validateCollection: id trùng, related không có; loadTopics bỏ file hỏng', () => {
  assert.match(validateCollection([good, good]).join('\n'), /id trùng/);
  assert.match(validateCollection([good]).join('\n'), /related không có trong kho: present-continuous/);
  assert.deepEqual(loadTopics([good, { id: 'hong' }, null]).map((t) => t.id), ['present-simple']);
});

test('lọc: hướng, rồi kỳ thi; nhóm theo thứ tự cố định', () => {
  const a = { ...good, id: 'a', tracks: ['cert'], exams: ['SAT'], group: 'clauses' } as GrammarTopic;
  const b = { ...good, id: 'b', tracks: ['school'], exams: ['Vao10'], group: 'tenses' } as GrammarTopic;
  const c = { ...good, id: 'c', tracks: ['cert', 'school'], exams: ['IELTS', 'Vao10'], group: 'tenses' } as GrammarTopic;
  const ids = (xs: GrammarTopic[]) => xs.map((t) => t.id);
  assert.deepEqual(ids(filterTopics([a, b, c], 'cert', null)), ['a', 'c']);
  assert.deepEqual(ids(filterTopics([a, b, c], 'cert', 'SAT')), ['a']);
  assert.deepEqual(ids(filterTopics([a, b, c], 'school', 'Vao10')), ['b', 'c']);
  assert.deepEqual(ids(filterTopics([a, b, c], 'cert', 'PTE')), []);
  assert.deepEqual(groupTopics([a, b, c]).map((g) => [g.id, ids(g.topics)]), [['tenses', ['b', 'c']], ['clauses', ['a']]]);
  assert.deepEqual([examsOf('cert').length, examsOf('school').length, EXAMS.length], [8, 4, 12]);
});

test('URL: vào thẳng, đi rồi về như cũ, giữ ?from, bỏ giá trị lạ', () => {
  assert.deepEqual(parseNav(''), { tab: 'tu-dien', track: 'cert', exam: null, topic: null });
  assert.deepEqual(parseNav('?tab=ngu-phap&ky-thi=Vao10'), { tab: 'ngu-phap', track: 'school', exam: 'Vao10', topic: null });
  assert.equal(parseNav('?tab=ngu-phap&huong=chung-chi&ky-thi=Vao10').exam, null);
  assert.equal(parseNav('?tab=ngu-phap&huong=xyz&ky-thi=xyz').track, 'cert');
  const nav = { tab: 'ngu-phap', track: 'school', exam: 'THPT', topic: 'present-simple' } as const;
  const search = navSearch(nav, '?from=student&muc=cu');
  assert.match(search, /from=student/);
  assert.deepEqual(parseNav(search), nav);
  assert.equal(navSearch({ ...nav, tab: 'tu-dien' }, search), '?from=student');
  assert.equal(navSearch({ ...nav, tab: 'tu-dien' }), '');
});

test('chấm phần luyện: chỉ tính câu chọn đúng, câu bỏ trống không tính', () => {
  const answers = good.quick_check.map((q) => q.answerIndex);
  assert.equal(scoreQuickCheck(good, answers), 5);
  assert.equal(scoreQuickCheck(good, [answers[0], undefined, answers[2]]), 2);
  assert.equal(scoreQuickCheck(good, answers.map((a) => (a + 1) % 4)), 0);
});

test('ngữ pháp đợt 3: đủ 14 điểm câu bị động và mệnh đề quan hệ, không trùng id, đủ ví dụ và đồng bộ nhãn theo CEFR (không gán THPT)', () => {
  const batch3Ids = [
    'passive-present-past-simple',
    'passive-continuous',
    'passive-perfect',
    'passive-future',
    'passive-modals',
    'passive-get',
    'causative-have-get',
    'passive-two-objects',
    'relative-pronouns-who-which-that',
    'relative-whose-where-when',
    'defining-relative-clauses',
    'non-defining-relative-clauses',
    'reduced-relative-clauses',
    'relative-preposition-whom-which',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 26, 'Kho ngữ pháp phải có ít nhất 26 chủ điểm (12 thì + 14 đợt 3)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  let passiveCount = 0;
  let clausesCount = 0;

  for (const id of batch3Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 3: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn đồng bộ với 12 thì`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.group === 'passive') passiveCount += 1;
    if (topic.group === 'clauses') clausesCount += 1;
  }

  assert.equal(passiveCount, 8);
  assert.equal(clausesCount, 6);
});

test('ngữ pháp đợt 4: đủ 12 điểm câu điều kiện, tổng kho >= 38, không trùng id, đồng bộ nhãn CEFR (không gán THPT)', () => {
  const batch4Ids = [
    'zero-conditional',
    'first-conditional',
    'second-conditional',
    'third-conditional',
    'mixed-conditionals',
    'conditional-conjunctions',
    'wish-if-only',
    'wish-would',
    'conditional-inversion',
    'implied-reduced-conditionals',
    'polite-conditional-requests',
    'conditional-common-mistakes',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 38, 'Kho ngữ pháp phải có ít nhất 38 chủ điểm (12 thì + 14 đợt 3 + 12 đợt 4)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  for (const id of batch4Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 4: ${id}`);
    assert.equal(topic.group, 'conditionals');
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn đồng bộ với 12 thì`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
  }
});

test('ngữ pháp đợt 5: đủ 14 điểm động từ khuyết thiếu (8) và câu tường thuật (6), tổng kho >= 52, không trùng id, đồng bộ nhãn CEFR', () => {
  const batch5Ids = [
    'modals-ability',
    'modals-permission-possibility',
    'modals-obligation-prohibition',
    'modals-advice',
    'modals-habits-preferences',
    'modals-polite-requests',
    'modals-deduction',
    'modals-perfect',
    'reported-statements-backshift',
    'reported-time-place-changes',
    'reported-questions',
    'reported-commands-requests',
    'reporting-verbs-patterns',
    'impersonal-reporting-passive',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 52, 'Kho ngữ pháp phải có ít nhất 52 chủ điểm (38 cũ + 14 đợt 5)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  let modalsCount = 0;
  let reportedCount = 0;

  for (const id of batch5Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 5: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.group === 'modals') modalsCount += 1;
    if (topic.group === 'reported-speech') reportedCount += 1;
  }

  assert.equal(modalsCount, 8);
  assert.equal(reportedCount, 6);
});

test('ngữ pháp đợt 6: đủ 15 điểm dạng động từ (5), so sánh (4), mạo từ & lượng từ (6), tổng kho >= 67, đồng bộ nhãn CEFR', () => {
  const batch6Ids = [
    'verbs-followed-by-gerund',
    'verbs-followed-by-to-infinitive',
    'gerund-vs-infinitive-meaning',
    'to-infinitive-purpose-adjectives',
    'bare-infinitive-patterns',
    'comparatives-and-superlatives',
    'as-as-equality-multipliers',
    'double-comparatives',
    'comparison-common-mistakes',
    'articles-a-an-the',
    'zero-article',
    'few-a-few-little-a-little',
    'some-any-no-much-many',
    'each-every-all-both-either-neither',
    'enough-and-too',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 67, 'Kho ngữ pháp phải có ít nhất 67 chủ điểm (52 cũ + 15 đợt 6)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  const counts: Record<string, number> = { 'verb-patterns': 0, adjectives: 0, nouns: 0 };

  for (const id of batch6Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 6: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.group in counts) counts[topic.group] += 1;
  }

  assert.equal(counts['verb-patterns'], 5);
  assert.equal(counts.adjectives, 4);
  assert.equal(counts.nouns, 6);
});

test('ngữ pháp đợt 7: đủ 15 điểm câu hỏi & trật tự từ (6), từ nối (5), giới từ (4), tổng kho >= 81, đồng bộ nhãn CEFR', () => {
  const batch7Ids = [
    'yes-no-questions-auxiliaries',
    'wh-questions',
    'subject-vs-object-questions',
    'indirect-embedded-questions',
    'question-tags',
    'word-order-adverb-position',
    'connectors-contrast',
    'connectors-cause-effect',
    'connectors-addition-sequence',
    'connectors-purpose-time',
    'connectors-common-mistakes',
    'prepositions-time-in-on-at',
    'prepositions-place-in-on-at',
    'prepositions-movement-direction',
    'adjective-verb-prepositions',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 81, 'Kho ngữ pháp phải có ít nhất 81 chủ điểm (67 cũ + 15 đợt 7 = 82)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  const counts: Record<string, number> = { sentences: 0, clauses: 0, prepositions: 0 };

  for (const id of batch7Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 7: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.group in counts) counts[topic.group] += 1;
  }

  assert.equal(counts.sentences, 6);
  assert.equal(counts.clauses, 5);
  assert.equal(counts.prepositions, 4);
});

test('ngữ pháp đợt 8: đủ 14 điểm danh từ & đại từ (5), tính từ & trạng từ (9), tổng kho >= 96, đồng bộ nhãn CEFR', () => {
  const batch8Ids = [
    'plural-nouns',
    'countable-vs-uncountable-nouns',
    'possessive-s-and-of',
    'personal-possessive-reflexive-pronouns',
    'demonstratives-and-one-ones',
    'adjective-order',
    'adjectives-ed-vs-ing',
    'compound-adjectives',
    'adjectives-after-linking-verbs',
    'nominalized-adjectives-and-mistakes',
    'adverbs-of-manner',
    'adverbs-of-frequency',
    'adverbs-of-degree-so-such',
    'still-yet-already-just-ever-never',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 96, 'Kho ngữ pháp phải có ít nhất 96 chủ điểm (82 cũ + 14 đợt 8 = 96)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  const counts: Record<string, number> = { nouns: 0, adjectives: 0 };

  for (const id of batch8Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 8: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.group in counts) counts[topic.group] += 1;
  }

  assert.equal(counts.nouns, 5);
  assert.equal(counts.adjectives, 9);
});

test('ngữ pháp đợt 9: đủ 10 chủ điểm mới (tổng kho = 106), đồng bộ nhãn CEFR (không gán THPT) và related hợp lệ', () => {
  const batch9Ids = [
    'subject-verb-agreement',
    'word-formation-word-form',
    'phrasal-verbs-grammar',
    'negative-restrictive-inversion',
    'special-passive-make-let-perception-need',
    'cleft-sentences-and-emphasis',
    'subjunctive-mood',
    'participle-clauses',
    'grammar-collocations-make-do-take-have-get',
    'noun-clauses-that-what-whether',
  ];

  assert.ok(GRAMMAR_TOPICS.length >= 106, 'Kho ngữ pháp phải có ít nhất 106 chủ điểm (96 cũ + 10 đợt 9 = 106)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  for (const id of batch9Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 9: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
  }

  assert.ok(byId.get('negative-restrictive-inversion')?.related.includes('conditional-inversion'));
  assert.ok(byId.get('special-passive-make-let-perception-need')?.related.includes('causative-have-get'));
  assert.ok(byId.get('participle-clauses')?.related.includes('reduced-relative-clauses'));
});

test('ngữ pháp đợt 10: đủ 10 chủ điểm mới (4 A1, 2 A2, 1 B2, 3 C1), tổng kho = 116, không gán THPT', () => {
  const batch10Ids = [
    'verb-to-be-present',
    'there-is-there-are',
    'imperatives',
    'have-got-and-have',
    'be-going-to-and-future-plans',
    'so-neither-nor-agreement',
    'used-to-be-used-to-get-used-to',
    'nominalisation-academic-style',
    'ellipsis-and-substitution',
    'hedging-cautious-language',
  ];

  assert.equal(GRAMMAR_TOPICS.length, 116, 'Kho ngữ pháp phải có đúng 116 chủ điểm (106 cũ + 10 đợt 10)');
  assert.equal(new Set(GRAMMAR_TOPICS.map((t) => t.id)).size, GRAMMAR_TOPICS.length);

  const byId = new Map(GRAMMAR_TOPICS.map((t) => [t.id, t]));
  const batch10Cefr: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };

  for (const id of batch10Ids) {
    const topic = byId.get(id);
    assert.ok(topic, `Thiếu chủ điểm đợt 10: ${id}`);
    assert.equal(topic.reviewStatus, 'draft');
    assert.equal(topic.examples.length, 3);
    assert.equal(topic.quick_check.length, 5);
    assert.ok(!topic.exams.includes('THPT'), `${id} không được gán nhãn THPT`);
    assert.ok(topic.exams.includes('IELTS') && topic.exams.includes('VSTEP'), `${id} phải dùng bộ nhãn CEFR đồng bộ`);
    for (const ex of topic.examples) {
      assert.ok(ex.en.trim().length > 0 && ex.vi.trim().length > 0, `${id} có ví dụ rỗng`);
    }
    if (topic.cefr in batch10Cefr) batch10Cefr[topic.cefr] += 1;
  }

  assert.deepEqual(batch10Cefr, { A1: 4, A2: 2, B1: 0, B2: 1, C1: 3 });

  const totalCefr: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
  for (const topic of GRAMMAR_TOPICS) {
    if (topic.cefr in totalCefr) totalCefr[topic.cefr] += 1;
  }
  assert.deepEqual(totalCefr, { A1: 6, A2: 30, B1: 46, B2: 26, C1: 8 });
});

test('toan kho ngu phap: tam thoi khong chu diem nao gan nhan THPT khi chua doi chieu van ban Bo', () => {
  const withThpt = raws.filter((t) => t.exams.includes('THPT')).map((t) => t.id);
  assert.deepEqual(withThpt, [], 'Không chủ điểm nào trong content/grammar được gắn nhãn THPT');
  assert.deepEqual(filterTopics(GRAMMAR_TOPICS, 'school', 'THPT'), []);
});
