import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIXTURE_CLASS_STUDENTS,
  FIXTURE_LESSONS,
  FIXTURE_NOW,
  FIXTURE_PROGRESS_BY_STUDENT,
} from '../src/components/flashcard/home-practice/fixtures';
import {
  buildHomePracticeReport,
  computeCalendarStreak,
  formatHomePracticeReportCsv,
} from '../src/components/flashcard/home-practice/home-report';
import type {
  HomePracticeStudentRef,
  LessonProgress,
  LessonSnapshot,
} from '../src/components/flashcard/home-practice/types';

const NOW = new Date('2026-12-15T12:00:00.000Z');

test('S5: computeCalendarStreak xử lý chuỗi liên tiếp, đứt chuỗi, nhiều lần trong 1 ngày và múi giờ', () => {
  // Không có dữ liệu -> 0
  assert.equal(computeCalendarStreak([], NOW), 0);

  // Liên tiếp 3 ngày kết thúc hôm nay (13, 14, 15/12) + nhiều lần trong cùng 1 ngày
  assert.equal(
    computeCalendarStreak(
      [
        '2026-12-15T08:00:00.000Z',
        '2026-12-15T09:30:00.000Z',
        '2026-12-15T11:00:00.000Z',
        '2026-12-14T19:00:00.000Z',
        '2026-12-14T20:00:00.000Z',
        '2026-12-13T07:00:00.000Z',
      ],
      NOW,
    ),
    3,
  );

  // Liên tiếp 2 ngày kết thúc hôm qua (13, 14/12; hôm nay chưa luyện) -> vẫn giữ chuỗi 2
  assert.equal(
    computeCalendarStreak(
      ['2026-12-14T18:00:00.000Z', '2026-12-13T18:00:00.000Z'],
      NOW,
    ),
    2,
  );

  // Đứt chuỗi: có hôm nay (15) và ngày 12, thiếu 14 & 13 -> chỉ tính 1
  assert.equal(
    computeCalendarStreak(
      ['2026-12-15T08:00:00.000Z', '2026-12-12T08:00:00.000Z'],
      NOW,
    ),
    1,
  );

  // Lần gần nhất cách đây 2 ngày (13/12) -> đứt chuỗi hoàn toàn = 0
  assert.equal(
    computeCalendarStreak(['2026-12-13T08:00:00.000Z'], NOW),
    0,
  );

  // Múi giờ Việt Nam UTC+7 (+420 phút): 2026-12-14T18:00Z là 01:00 ngày 15/12 giờ VN
  assert.equal(
    computeCalendarStreak(
      ['2026-12-14T18:00:00.000Z', '2026-12-14T02:00:00.000Z'],
      new Date('2026-12-15T03:00:00.000Z'), // 10:00 ngày 15/12 giờ VN
      420,
    ),
    2,
  );
});

test('S5: buildHomePracticeReport tính đủ chỉ số từng em, học sinh chưa luyện, luyện nhiều nhất và không NaN', () => {
  const report = buildHomePracticeReport(
    FIXTURE_CLASS_STUDENTS,
    FIXTURE_LESSONS,
    FIXTURE_PROGRESS_BY_STUDENT,
    FIXTURE_NOW,
  );

  assert.equal(report.totalStudents, 4);
  assert.equal(report.practicedStudentCount, 3);
  assert.equal(report.unpracticedStudents.length, 1);
  assert.equal(report.unpracticedStudents[0].label, 'Em D');
  assert.equal(report.unpracticedStudents[0].accuracyPercent, null);
  assert.equal(report.unpracticedStudents[0].streakDays, 0);
  assert.equal(report.unpracticedStudents[0].practicedLessonCount, 0);

  // Em C luyện chuỗi 4 ngày liên tiếp (12, 13, 14, 15/12)
  const emC = report.students.find((s) => s.studentId === 'stu-c');
  assert.ok(emC);
  assert.equal(emC.streakDays, 4);
  assert.equal(emC.practicedLessonCount, 4);
  assert.equal(emC.totalAttempts, 5);

  // Em A có 6 lượt luyện -> là học sinh luyện nhiều nhất
  assert.equal(report.mostActiveStudent?.studentId, 'stu-a');
  assert.equal(report.mostActiveStudent?.totalAttempts, 6);

  // Tỷ lệ đúng trung bình hợp lệ, không NaN
  assert.ok(
    report.averageAccuracyPercent !== null &&
      Number.isFinite(report.averageAccuracyPercent),
  );

  // Từ yếu chung của lớp: w-ta-3 (omelette) bị cả 3 em (Em A, Em B, Em C) sai -> đứng đầu
  assert.equal(report.classWeakWords[0].wordId, 'w-ta-3');
  assert.equal(report.classWeakWords[0].en, 'omelette');
  assert.equal(report.classWeakWords[0].studentCount, 3);
  assert.equal(report.classWeakWords[0].studentPercent, 75);
});

test('S5: danh sách rỗng và lớp chưa có ai luyện không lỗi, không NaN', () => {
  const empty = buildHomePracticeReport([], [], {}, NOW);
  assert.equal(empty.totalStudents, 0);
  assert.equal(empty.practicedStudentCount, 0);
  assert.equal(empty.averageAccuracyPercent, null);
  assert.equal(empty.mostActiveStudent, null);
  assert.deepEqual(empty.students, []);
  assert.deepEqual(empty.unpracticedStudents, []);
  assert.deepEqual(empty.classWeakWords, []);

  const nobodyPracticed = buildHomePracticeReport(
    [
      { id: 's1', label: 'Em A' },
      { id: 's2', label: 'Em B' },
    ],
    FIXTURE_LESSONS,
    {},
    NOW,
  );
  assert.equal(nobodyPracticed.practicedStudentCount, 0);
  assert.equal(nobodyPracticed.unpracticedStudents.length, 2);
  assert.equal(nobodyPracticed.averageAccuracyPercent, null);
  assert.equal(nobodyPracticed.mostActiveStudent, null);
});

test('S5: từ yếu chung xếp theo số em sai giảm dần trước tổng lần sai', () => {
  const lessons: LessonSnapshot[] = [
    {
      id: 'L1',
      classId: 'C1',
      title: 'Bài 1',
      topicId: 'dong-vat',
      topicName: 'Động vật',
      gameId: 'fishing',
      taughtAt: '2026-12-14T08:00:00.000Z',
      settings: {},
      words: [
        { id: 'w-many', en: 'dolphin', vi: 'cá heo' },
        { id: 'w-heavy', en: 'penguin', vi: 'chim cánh cụt' },
      ],
    },
  ];
  const students: HomePracticeStudentRef[] = [
    { id: 's1', label: 'Em A' },
    { id: 's2', label: 'Em B' },
  ];
  const progress: Record<string, Record<string, LessonProgress>> = {
    s1: {
      L1: {
        lessonId: 'L1',
        attempts: [{ at: '2026-12-15T08:00:00.000Z', correct: 2, total: 5 }],
        wrongWordIds: [
          'w-many',
          'w-heavy',
          'w-heavy',
          'w-heavy',
          'w-heavy',
          'w-heavy',
        ],
        lastPracticedAt: '2026-12-15T08:00:00.000Z',
        completed: true,
      },
    },
    s2: {
      L1: {
        lessonId: 'L1',
        attempts: [{ at: '2026-12-15T09:00:00.000Z', correct: 4, total: 5 }],
        wrongWordIds: ['w-many'],
        lastPracticedAt: '2026-12-15T09:00:00.000Z',
        completed: true,
      },
    },
  };

  const report = buildHomePracticeReport(students, lessons, progress, NOW);
  // w-many (2 em sai, 2 lần) đứng trên w-heavy (1 em sai, 5 lần)
  assert.equal(report.classWeakWords[0].wordId, 'w-many');
  assert.equal(report.classWeakWords[0].studentCount, 2);
  assert.equal(report.classWeakWords[1].wordId, 'w-heavy');
  assert.equal(report.classWeakWords[1].studentCount, 1);
  assert.equal(report.classWeakWords[1].totalWrong, 5);
});

test('S5: xuất CSV có UTF-8 BOM, escape dấu phẩy/ngoặc kép, chặn formula injection và bất biến', () => {
  const students: HomePracticeStudentRef[] = [
    { id: 's1', label: '=Em A, "Nhóm 1"' },
    { id: 's2', label: '+Em B' },
  ];
  const progress: Record<string, Record<string, LessonProgress>> = {
    s1: {
      'lesson-thuc-an-02': {
        lessonId: 'lesson-thuc-an-02',
        attempts: [{ at: '2026-12-15T08:00:00.000Z', correct: 4, total: 5 }],
        wrongWordIds: ['w-ta-3'],
        lastPracticedAt: '2026-12-15T08:00:00.000Z',
        completed: true,
      },
    },
    s2: {},
  };

  const r1 = buildHomePracticeReport(students, FIXTURE_LESSONS, progress, NOW);
  const r2 = buildHomePracticeReport(students, FIXTURE_LESSONS, progress, NOW);
  assert.deepEqual(r1, r2);

  const csv = formatHomePracticeReportCsv(r1);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /"'=Em A, ""Nhóm 1"""/);
  assert.match(csv, /'\+Em B/);
  assert.match(csv, /omelette,trứng tráng/);
  assert.match(csv, /Chưa luyện ở nhà,'\+Em B/);
});
