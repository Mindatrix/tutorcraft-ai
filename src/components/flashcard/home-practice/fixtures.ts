import type {
  HomeClassSettings,
  HomePracticeStudentRef,
  LessonProgress,
  LessonSnapshot,
} from './types';

/** Tên học sinh giả phục vụ hiển thị bản mẫu (không dùng tên thật của trẻ em) */
export const FIXTURE_STUDENT_NAME = 'Em A';
export const FIXTURE_CLASS_CODE = 'LOP-5A-MAU';

/** Mốc thời gian cố định để dữ liệu mẫu ổn định giữa server và client */
export const FIXTURE_NOW = new Date('2026-12-15T10:00:00.000Z');

export const FIXTURE_LESSONS: readonly LessonSnapshot[] = [
  {
    id: 'lesson-dong-vat-01',
    classId: FIXTURE_CLASS_CODE,
    title: 'Động vật quanh em',
    topicId: 'dong-vat',
    topicName: 'Động vật',
    gameId: 'fishing',
    taughtAt: '2026-12-15T08:00:00.000Z',
    settings: { roundSize: 6, direction: 'en-vi' },
    words: [
      { id: 'w-dv-1', en: 'elephant', vi: 'con voi', ipa: '/ˈel.ɪ.fənt/' },
      { id: 'w-dv-2', en: 'giraffe', vi: 'hươu cao cổ', ipa: '/dʒɪˈrɑːf/' },
      { id: 'w-dv-3', en: 'dolphin', vi: 'cá heo', ipa: '/ˈdɒl.fɪn/' },
      { id: 'w-dv-4', en: 'penguin', vi: 'chim cánh cụt', ipa: '/ˈpeŋ.ɡwɪn/' },
      { id: 'w-dv-5', en: 'turtle', vi: 'con rùa', ipa: '/ˈtɜː.təl/' },
    ],
  },
  {
    id: 'lesson-thuc-an-02',
    classId: FIXTURE_CLASS_CODE,
    title: 'Bữa sáng & Món ăn',
    topicId: 'thuc-an',
    topicName: 'Thức ăn',
    gameId: 'tug',
    taughtAt: '2026-12-14T08:30:00.000Z',
    settings: { roundSize: 6, direction: 'mixed' },
    words: [
      { id: 'w-ta-1', en: 'noodles', vi: 'mì / phở', ipa: '/ˈnuː.dəlz/' },
      { id: 'w-ta-2', en: 'sandwich', vi: 'bánh mì kẹp', ipa: '/ˈsæn.wɪdʒ/' },
      { id: 'w-ta-3', en: 'omelette', vi: 'trứng tráng', ipa: '/ˈɒm.lət/' },
      { id: 'w-ta-4', en: 'pancake', vi: 'bánh kếp', ipa: '/ˈpæn.keɪk/' },
      { id: 'w-ta-5', en: 'soup', vi: 'súp / canh', ipa: '/suːp/' },
    ],
  },
  {
    id: 'lesson-truong-hoc-03',
    classId: FIXTURE_CLASS_CODE,
    title: 'Đồ dùng lớp học',
    topicId: 'lop-hoc-va-do-dung-hoc-tap',
    topicName: 'Lớp học và đồ dùng học tập',
    gameId: 'climb',
    taughtAt: '2026-12-13T09:00:00.000Z',
    settings: { roundSize: 6, direction: 'en-vi' },
    words: [
      { id: 'w-lh-1', en: 'compass', vi: 'com-pa', ipa: '/ˈkʌm.pəs/' },
      { id: 'w-lh-2', en: 'dictionary', vi: 'từ điển', ipa: '/ˈdɪk.ʃən.ər.i/' },
      { id: 'w-lh-3', en: 'notebook', vi: 'vở ghi', ipa: '/ˈnəʊt.bʊk/' },
      { id: 'w-lh-4', en: 'sharpener', vi: 'gọt bút chì', ipa: '/ˈʃɑː.pən.ər/' },
      { id: 'w-lh-5', en: 'scissors', vi: 'cái kéo', ipa: '/ˈsɪz.əz/' },
    ],
  },
  {
    id: 'lesson-du-lich-04',
    classId: FIXTURE_CLASS_CODE,
    title: 'Chuyến đi biển',
    topicId: 'du-lich',
    topicName: 'Du lịch',
    gameId: 'boss',
    taughtAt: '2026-12-10T08:00:00.000Z',
    settings: { roundSize: 6, direction: 'en-vi' },
    words: [
      { id: 'w-dl-1', en: 'suitcase', vi: 'va-li', ipa: '/ˈsuːt.keɪs/' },
      { id: 'w-dl-2', en: 'passport', vi: 'hộ chiếu', ipa: '/ˈpɑːs.pɔːt/' },
      { id: 'w-dl-3', en: 'ticket', vi: 'vé tàu / máy bay', ipa: '/ˈtɪk.ɪt/' },
      { id: 'w-dl-4', en: 'island', vi: 'hòn đảo', ipa: '/ˈaɪ.lənd/' },
    ],
  },
  {
    id: 'lesson-thoi-tiet-05',
    classId: FIXTURE_CLASS_CODE,
    title: 'Thời tiết bốn mùa',
    topicId: 'thoi-tiet',
    topicName: 'Thời tiết',
    gameId: 'practice',
    taughtAt: '2026-12-14T15:00:00.000Z',
    settings: { roundSize: 6, direction: 'vi-en' },
    words: [
      { id: 'w-tt-1', en: 'sunny', vi: 'có nắng', ipa: '/ˈsʌn.i/' },
      { id: 'w-tt-2', en: 'cloudy', vi: 'nhiều mây', ipa: '/ˈklaʊ.di/' },
      { id: 'w-tt-3', en: 'stormy', vi: 'có bão', ipa: '/ˈstɔː.mi/' },
      { id: 'w-tt-4', en: 'breeze', vi: 'gió nhẹ', ipa: '/briːz/' },
    ],
  },
  {
    id: 'lesson-thi-dong-tu-06',
    classId: FIXTURE_CLASS_CODE,
    title: 'Thì hiện tại đơn (cơ bản)',
    topicId: 'thi-dong-tu',
    topicName: 'Thì động từ',
    gameId: 'boss',
    taughtAt: '2026-12-12T08:00:00.000Z',
    settings: { roundSize: 6, direction: 'en-vi' },
    words: [
      { id: 'w-td-1', en: 'always', vi: 'luôn luôn', ipa: '/ˈɔːl.weɪz/' },
      { id: 'w-td-2', en: 'usually', vi: 'thường xuyên', ipa: '/ˈjuː.ʒu.ə.li/' },
      { id: 'w-td-3', en: 'sometimes', vi: 'thỉnh thoảng', ipa: '/ˈsʌm.taɪmz/' },
      { id: 'w-td-4', en: 'never', vi: 'không bao giờ', ipa: '/ˈnev.ər/' },
    ],
  },
];

/**
 * Tiến độ giả của "Em A" được sắp xếp để cả 5 luật đề xuất đều xuất hiện:
 * - lesson-dong-vat-01: chưa có tiến độ -> Luật 1 (new-not-practiced)
 * - lesson-thuc-an-02: gần nhất đúng 60% (< 70%) -> Luật 2 (low-accuracy)
 * - lesson-truong-hoc-03: đúng 80%, mới luyện hôm nay nhưng sai lặp từ khó -> Luật 3 (weak-words)
 * - lesson-du-lich-04: đúng 100%, luyện cách đây 3 ngày -> Luật 4 (due-review, mốc 3 ngày)
 * - lesson-thoi-tiet-05: đúng 80%, mới luyện hôm nay nhưng completed=false -> Luật 5 (unfinished)
 * - lesson-thi-dong-tu-06: đúng 100%, luyện hôm nay, hoàn thành tốt (chỉ hiện trong Bài của tôi)
 */
export const FIXTURE_PROGRESS_BY_LESSON: Readonly<
  Record<string, LessonProgress>
> = {
  'lesson-thuc-an-02': {
    lessonId: 'lesson-thuc-an-02',
    attempts: [
      { at: '2026-12-14T19:00:00.000Z', correct: 2, total: 5 },
      { at: '2026-12-15T07:30:00.000Z', correct: 3, total: 5 },
    ],
    wrongWordIds: ['w-ta-3', 'w-ta-4'],
    lastPracticedAt: '2026-12-15T07:30:00.000Z',
    completed: true,
  },
  'lesson-truong-hoc-03': {
    lessonId: 'lesson-truong-hoc-03',
    attempts: [
      { at: '2026-12-15T06:00:00.000Z', correct: 4, total: 5 },
    ],
    wrongWordIds: ['w-lh-1', 'w-lh-1', 'w-lh-4'],
    lastPracticedAt: '2026-12-15T06:00:00.000Z',
    completed: true,
  },
  'lesson-du-lich-04': {
    lessonId: 'lesson-du-lich-04',
    attempts: [
      { at: '2026-12-12T09:00:00.000Z', correct: 4, total: 4 },
    ],
    wrongWordIds: [],
    lastPracticedAt: '2026-12-12T09:00:00.000Z',
    completed: true,
  },
  'lesson-thoi-tiet-05': {
    lessonId: 'lesson-thoi-tiet-05',
    attempts: [
      { at: '2026-12-15T08:30:00.000Z', correct: 3, total: 4 },
    ],
    wrongWordIds: [],
    lastPracticedAt: '2026-12-15T08:30:00.000Z',
    completed: false,
  },
  'lesson-thi-dong-tu-06': {
    lessonId: 'lesson-thi-dong-tu-06',
    attempts: [
      { at: '2026-12-15T09:00:00.000Z', correct: 4, total: 4 },
    ],
    wrongWordIds: [],
    lastPracticedAt: '2026-12-15T09:00:00.000Z',
    completed: true,
  },
};

// =========================================================================
// DỮ LIỆU MẪU NHIỀU HỌC SINH CHO MÀN BÁO CÁO LUYỆN Ở NHÀ (S5)
// Chỉ dùng tên giả ("Em A", "Em B", "Em C", "Em D")
// =========================================================================

export const FIXTURE_CLASS_SETTINGS: HomeClassSettings = {
  classId: FIXTURE_CLASS_CODE,
  homePracticeEnabled: true,
};

export const FIXTURE_CLASS_STUDENTS: readonly HomePracticeStudentRef[] = [
  { id: 'stu-a', label: 'Em A' },
  { id: 'stu-b', label: 'Em B' },
  { id: 'stu-c', label: 'Em C' },
  { id: 'stu-d', label: 'Em D' },
] as const;

/**
 * Tiến độ giả của 4 học sinh cho màn Báo cáo luyện ở nhà:
 * - Em A: luyện đều (nhiều bài, chuỗi 2 ngày 14–15/12, có vài từ yếu)
 * - Em B: luyện ít, tỷ lệ thấp (1 bài, đúng 40%, sai trùng từ yếu với Em A)
 * - Em C: luyện đều chuỗi 4 ngày liên tiếp (12–15/12), tỷ lệ cao (~92%)
 * - Em D: chưa luyện ở nhà lần nào
 */
export const FIXTURE_PROGRESS_BY_STUDENT: Readonly<
  Record<string, Readonly<Record<string, LessonProgress>>>
> = {
  'stu-a': FIXTURE_PROGRESS_BY_LESSON,
  'stu-b': {
    'lesson-thuc-an-02': {
      lessonId: 'lesson-thuc-an-02',
      attempts: [
        { at: '2026-12-14T18:00:00.000Z', correct: 2, total: 5 },
      ],
      wrongWordIds: ['w-ta-3', 'w-ta-4', 'w-ta-2'],
      lastPracticedAt: '2026-12-14T18:00:00.000Z',
      completed: true,
    },
  },
  'stu-c': {
    'lesson-dong-vat-01': {
      lessonId: 'lesson-dong-vat-01',
      attempts: [
        { at: '2026-12-15T08:45:00.000Z', correct: 5, total: 5 },
      ],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-15T08:45:00.000Z',
      completed: true,
    },
    'lesson-thuc-an-02': {
      lessonId: 'lesson-thuc-an-02',
      attempts: [
        { at: '2026-12-14T09:00:00.000Z', correct: 4, total: 5 },
        { at: '2026-12-15T07:00:00.000Z', correct: 5, total: 5 },
      ],
      wrongWordIds: ['w-ta-3'],
      lastPracticedAt: '2026-12-15T07:00:00.000Z',
      completed: true,
    },
    'lesson-truong-hoc-03': {
      lessonId: 'lesson-truong-hoc-03',
      attempts: [
        { at: '2026-12-13T10:00:00.000Z', correct: 4, total: 5 },
      ],
      wrongWordIds: ['w-lh-1'],
      lastPracticedAt: '2026-12-13T10:00:00.000Z',
      completed: true,
    },
    'lesson-du-lich-04': {
      lessonId: 'lesson-du-lich-04',
      attempts: [
        { at: '2026-12-12T10:00:00.000Z', correct: 4, total: 4 },
      ],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-12T10:00:00.000Z',
      completed: true,
    },
  },
  'stu-d': {},
};

// =========================================================================
// LỚP MẪU & BỘ THẺ MẪU DỰ PHÒNG CHO MÀN GIAO BÀI (S6a)
// =========================================================================

export interface HomeClassOption {
  id: string;
  name: string;
  studentCount: number;
}

export interface FixtureSourceDeck {
  id: string;
  title: string;
  topicId?: string;
  words: LessonSnapshot['words'];
}

export const FIXTURE_CLASSES: readonly HomeClassOption[] = [
  { id: FIXTURE_CLASS_CODE, name: 'Lớp 5A (mẫu)', studentCount: 4 },
  { id: 'LOP-6B-MAU', name: 'Lớp 6B (mẫu)', studentCount: 6 },
  { id: 'LOP-8C-MAU', name: 'Lớp 8C (mẫu)', studentCount: 5 },
] as const;

export const FIXTURE_SOURCE_DECKS: readonly FixtureSourceDeck[] =
  FIXTURE_LESSONS.map((lesson) => ({
    id: `deck-mau-${lesson.id}`,
    title: lesson.title,
    topicId: lesson.topicId,
    words: lesson.words.map((w) => ({ ...w })),
  }));
