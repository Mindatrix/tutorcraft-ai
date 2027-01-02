// Ngữ pháp (tab của trang Từ điển): kiểu dữ liệu và bộ kiểm của một chủ điểm. Mỗi chủ điểm là một file
// content/grammar/<id>.json, khai báo trong topics.ts; tests/grammar-content.test.ts kiểm mọi file.

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type GrammarCefr = (typeof CEFR_LEVELS)[number];

export const TRACKS = { cert: 'Chứng chỉ', school: 'Thi trường' } as const;
export type GrammarTrack = keyof typeof TRACKS;

/** Kỳ thi theo thứ tự hiện trên bộ lọc. */
export const EXAMS = [
  { id: 'IELTS', label: 'IELTS', track: 'cert' },
  { id: 'TOEIC', label: 'TOEIC', track: 'cert' },
  { id: 'VSTEP', label: 'VSTEP', track: 'cert' },
  { id: 'TOEFL', label: 'TOEFL', track: 'cert' },
  { id: 'Cambridge', label: 'Cambridge English', track: 'cert' },
  { id: 'Aptis', label: 'Aptis', track: 'cert' },
  { id: 'PTE', label: 'PTE', track: 'cert' },
  { id: 'SAT', label: 'SAT', track: 'cert' },
  { id: 'GiuaKy', label: 'Giữa kỳ', track: 'school' },
  { id: 'CuoiKy', label: 'Cuối kỳ', track: 'school' },
  { id: 'Vao10', label: 'Vào lớp 10', track: 'school' },
  { id: 'THPT', label: 'Tốt nghiệp THPT', track: 'school' },
] as const satisfies readonly { id: string; label: string; track: GrammarTrack }[];
export type GrammarExam = (typeof EXAMS)[number]['id'];

/** Nhóm chủ điểm, theo thứ tự hiện trong danh sách. */
export const GROUPS = {
  tenses: 'Các thì',
  modals: 'Động từ khuyết thiếu',
  'verb-patterns': 'Dạng động từ',
  passive: 'Câu bị động',
  conditionals: 'Câu điều kiện',
  'reported-speech': 'Câu tường thuật',
  clauses: 'Mệnh đề và liên từ',
  nouns: 'Danh từ và mạo từ',
  adjectives: 'Tính từ và trạng từ',
  prepositions: 'Giới từ',
  sentences: 'Cấu trúc câu',
} as const;
export type GrammarGroup = keyof typeof GROUPS;

export const QUESTION_KINDS = {
  'multiple-choice': 'Trắc nghiệm',
  'gap-fill': 'Điền từ',
  'verb-form': 'Chia động từ',
  'error-correction': 'Tìm lỗi sai',
  'sentence-rewrite': 'Viết lại câu',
  writing: 'Viết',
  speaking: 'Nói',
} as const;
export type GrammarQuestionKind = keyof typeof QUESTION_KINDS;

export interface GrammarMistake {
  wrong: string;
  right: string;
  note: string;
}
export interface GrammarExample {
  en: string;
  vi: string;
}
export interface GrammarQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface GrammarTopic {
  /** Trùng tên file, dạng kebab-case. */
  id: string;
  title_vi: string;
  title_en: string;
  group: GrammarGroup;
  cefr: GrammarCefr;
  tracks: GrammarTrack[];
  exams: GrammarExam[];
  question_types: GrammarQuestionKind[];
  /** Công thức; xuống dòng bằng \n. */
  form: { affirmative: string; negative: string; question: string };
  usage: string[];
  signals: string[];
  exam_traps: string[];
  /** Dạng sai hay gặp: hiện gạch ngang trong hộp "Không dùng". */
  common_mistakes: GrammarMistake[];
  examples: GrammarExample[];
  quick_check: GrammarQuestion[];
  related: string[];
  reviewStatus: 'draft' | 'approved';
  sources: { kind: string; date: string }[];
}

export const EXAMPLE_COUNT = 3;
export const QUICK_CHECK_COUNT = 5;

const KEYS = [
  'id', 'title_vi', 'title_en', 'group', 'cefr', 'tracks', 'exams', 'question_types', 'form', 'usage', 'signals',
  'exam_traps', 'common_mistakes', 'examples', 'quick_check', 'related', 'reviewStatus', 'sources',
] as const satisfies readonly (keyof GrammarTopic)[];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Mọi lỗi của một chủ điểm, bằng lời; mảng rỗng là đạt. */
export function validateTopic(raw: unknown): string[] {
  if (!isObj(raw)) return ['chủ điểm phải là một object'];
  const errors: string[] = [];
  const bad = (ok: boolean, message: string) => {
    if (!ok) errors.push(message);
  };
  const list = (v: unknown, name: string, min: number, max = Infinity): unknown[] => {
    if (!Array.isArray(v)) {
      errors.push(`${name} phải là mảng`);
      return [];
    }
    bad(v.length >= min && v.length <= max, min === max ? `${name} phải có đúng ${min} mục` : `${name} phải có ít nhất ${min} mục`);
    return v;
  };
  const texts = (v: unknown, name: string, min: number) =>
    list(v, name, min).forEach((x, i) => bad(isText(x), `${name}[${i}] phải là chuỗi không rỗng`));
  const oneOf = (v: unknown, name: string, allowed: readonly string[], min: number) => {
    const items = list(v, name, min);
    items.forEach((x, i) => bad(allowed.includes(x as string), `${name}[${i}] không hợp lệ: ${String(x)}`));
    bad(new Set(items).size === items.length, `${name} có mục trùng`);
  };
  const fields = (v: unknown, name: string, keys: readonly string[]) => {
    if (!isObj(v)) errors.push(`${name} phải là object`);
    else for (const k of keys) bad(isText(v[k]), `${name}.${k} phải là chuỗi không rỗng`);
  };

  for (const k of Object.keys(raw)) bad((KEYS as readonly string[]).includes(k), `trường lạ: ${k}`);
  bad(typeof raw.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw.id), 'id phải là kebab-case');
  bad(isText(raw.title_vi), 'title_vi phải là chuỗi không rỗng');
  bad(isText(raw.title_en), 'title_en phải là chuỗi không rỗng');
  bad(typeof raw.group === 'string' && Object.hasOwn(GROUPS, raw.group), `group không hợp lệ: ${String(raw.group)}`);
  bad((CEFR_LEVELS as readonly unknown[]).includes(raw.cefr), `cefr không hợp lệ: ${String(raw.cefr)}`);
  oneOf(raw.tracks, 'tracks', Object.keys(TRACKS), 1);
  oneOf(raw.exams, 'exams', EXAMS.map((e) => e.id), 1);
  oneOf(raw.question_types, 'question_types', Object.keys(QUESTION_KINDS), 1);
  if (Array.isArray(raw.tracks) && Array.isArray(raw.exams)) {
    const used = new Set<unknown>(EXAMS.filter((e) => (raw.exams as unknown[]).includes(e.id)).map((e) => e.track));
    for (const t of Object.keys(TRACKS)) bad(used.has(t) === raw.tracks.includes(t), `tracks và exams không khớp ở "${t}"`);
  }
  fields(raw.form, 'form', ['affirmative', 'negative', 'question']);
  texts(raw.usage, 'usage', 1);
  texts(raw.signals, 'signals', 1);
  texts(raw.exam_traps, 'exam_traps', 1);
  list(raw.common_mistakes, 'common_mistakes', 1).forEach((m, i) => fields(m, `common_mistakes[${i}]`, ['wrong', 'right', 'note']));
  list(raw.examples, 'examples', EXAMPLE_COUNT, EXAMPLE_COUNT).forEach((e, i) => fields(e, `examples[${i}]`, ['en', 'vi']));
  list(raw.quick_check, 'quick_check', QUICK_CHECK_COUNT, QUICK_CHECK_COUNT).forEach((q, i) => {
    const name = `quick_check[${i}]`;
    fields(q, name, ['question', 'explanation']);
    if (!isObj(q)) return;
    texts(q.options, `${name}.options`, 2);
    const options = Array.isArray(q.options) ? q.options : [];
    bad(new Set(options).size === options.length, `${name}.options có mục trùng`);
    bad(Number.isInteger(q.answerIndex) && (q.answerIndex as number) >= 0 && (q.answerIndex as number) < options.length, `${name}.answerIndex nằm ngoài options`);
  });
  texts(raw.related, 'related', 0);
  bad(!Array.isArray(raw.related) || !raw.related.includes(raw.id), 'related không được trỏ về chính nó');
  bad(raw.reviewStatus === 'draft' || raw.reviewStatus === 'approved', 'reviewStatus phải là "draft" hoặc "approved"');
  list(raw.sources, 'sources', 1).forEach((s, i) => {
    fields(s, `sources[${i}]`, ['kind', 'date']);
    if (isObj(s)) bad(typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date), `sources[${i}].date phải là YYYY-MM-DD`);
  });
  return errors;
}

/** Kiểm cả kho: từng chủ điểm, id trùng, related trỏ tới id không có. */
export function validateCollection(raws: readonly unknown[]): string[] {
  const ids = raws.map((r) => (isObj(r) ? r.id : undefined));
  const errors: string[] = [];
  raws.forEach((r, i) => {
    const name = String(ids[i] ?? `#${i}`);
    errors.push(...validateTopic(r).map((e) => `${name}: ${e}`));
    if (ids.indexOf(ids[i]) !== i) errors.push(`${name}: id trùng`);
    if (isObj(r) && Array.isArray(r.related)) for (const x of r.related) if (!ids.includes(x)) errors.push(`${name}: related không có trong kho: ${String(x)}`);
  });
  return errors;
}

/** Các chủ điểm dùng được: một file hỏng bị bỏ qua, không làm hỏng cả trang. */
export function loadTopics(raws: readonly unknown[]): GrammarTopic[] {
  return raws.filter((r): r is GrammarTopic => validateTopic(r).length === 0);
}
