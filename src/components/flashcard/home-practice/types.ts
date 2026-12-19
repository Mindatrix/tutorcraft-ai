// Chơi một mình từ Bài (PR S3): attempt sources in the tutor's report, added only.
import type { AttemptSourceCounts, SoloGameCount } from './attempt-sources';

/**
 * Hợp đồng kiểu dữ liệu cho tính năng "Luyện lại bài ở nhà" (S4 + S3).
 *
 * Lưu ý cho bước S1 (máy chủ / Supabase):
 * - Các kiểu dưới đây định nghĩa cấu trúc tối thiểu mà tầng máy chủ cần lưu và trả về
 *   để giao diện "Bài của tôi" + "Đề xuất cho bạn" chạy mà không phải đổi luật.
 * - Mỗi bài học lưu bản chụp (snapshot) đầy đủ danh sách từ và tên chủ đề tại thời điểm
 *   dạy trên lớp, đảm bảo gia sư sửa bộ thẻ sau này không làm hỏng bài cũ của học sinh.
 */

/** Một từ vựng nằm trong bản chụp bài học trên lớp */
export interface LessonWordSnapshot {
  /** Mã từ ổn định (theo bộ thẻ gốc lúc dạy) */
  id: string;
  /** Từ hoặc cụm từ tiếng Anh */
  en: string;
  /** Nghĩa tiếng Việt */
  vi: string;
  /** Phiên âm IPA (tùy chọn) */
  ipa?: string;
  /** Câu ví dụ tiếng Anh (tùy chọn) */
  exampleEn?: string;
}

/** Cài đặt của bài học tại thời điểm gia sư tổ chức trên lớp */
export interface LessonSnapshotSettings {
  /** Số từ/câu mỗi lượt luyện (tùy chọn) */
  roundSize?: number;
  /** Chiều hỏi mặc định (tùy chọn) */
  direction?: 'en-vi' | 'vi-en' | 'mixed';
  /** Cài đặt bổ sung tùy theo game đã chơi trên lớp */
  extra?: Record<string, string | number | boolean>;
}

/**
 * Bản chụp một bài học đã dạy trên lớp.
 * S1 ánh xạ trực tiếp từ bảng bài học/phiên lớp sang kiểu này.
 */
export interface LessonSnapshot {
  /** Mã duy nhất của bài học */
  id: string;
  /** Mã lớp học */
  classId: string;
  /** Tên bài hiển thị cho học sinh */
  title: string;
  /** Mã chủ đề theo danh mục trong src/components/flashcard/topics.ts */
  topicId: string;
  /** Tên chủ đề tại thời điểm học (lưu snapshot để không mất ngữ cảnh khi đổi tên) */
  topicName: string;
  /** Danh sách từ đầy đủ tại thời điểm học (gia sư sửa bộ gốc không làm mất bài cũ) */
  words: LessonWordSnapshot[];
  /** Mã game đã chơi trên lớp (vd: 'fishing', 'tug', 'climb', 'boss', 'kayak', 'practice') */
  gameId: string;
  /** Thời điểm học trên lớp (chuỗi ISO-8601) */
  taughtAt: string;
  /** Cài đặt của bài học */
  settings: LessonSnapshotSettings;
}

/** Một lượt luyện tập của học sinh cho một bài học */
export interface LessonAttempt {
  /** Thời điểm hoàn thành lượt luyện (ISO-8601) */
  at: string;
  /** Số câu trả lời đúng */
  correct: number;
  /** Tổng số câu đã trả lời */
  total: number;
}

/**
 * Tiến độ của MỘT học sinh với MỘT bài học.
 * S1 tổng hợp từ kết quả luyện tập của học sinh theo (studentId, lessonId).
 */
export interface LessonProgress {
  /** Mã bài học tương ứng với LessonSnapshot.id */
  lessonId: string;
  /** Lịch sử các lượt luyện (có thể không theo thứ tự, thuật toán tự lấy lượt mới nhất) */
  attempts: LessonAttempt[];
  /** Danh sách mã từ học sinh làm sai (có thể lặp lại theo số lần sai) */
  wrongWordIds: string[];
  /** Thời điểm luyện gần nhất (ISO-8601) hoặc null nếu chưa luyện */
  lastPracticedAt: string | null;
  /** false = học sinh đang làm dở bài, true = đã hoàn thành lượt gần nhất */
  completed: boolean;
}

/** Chi tiết một từ yếu của học sinh được gom qua các bài học */
export interface WeakWordDetail {
  wordId: string;
  en: string;
  vi: string;
  /** Tổng số lần làm sai từ này qua các bài */
  wrongCount: number;
  /** Danh sách mã bài học có chứa từ yếu này */
  lessonIds: string[];
}

/** 5 loại đề xuất theo thứ tự ưu tiên từ cao đến thấp (1 -> 5) */
export type HomeSuggestionKind =
  | 'new-not-practiced'
  | 'low-accuracy'
  | 'weak-words'
  | 'due-review'
  | 'unfinished';

/** Một thẻ đề xuất hiển thị trong mục "Đề xuất cho bạn" */
export interface HomeSuggestion {
  kind: HomeSuggestionKind;
  /** Mã bài học gắn với đề xuất này (mỗi bài chỉ xuất hiện 1 lần trong danh sách) */
  lessonId: string;
  /** Mã chủ đề của bài */
  topicId: string;
  /** Tên chủ đề hiển thị */
  topicName: string;
  /** Độ ưu tiên (số nhỏ = ưu tiên cao: 1..5) */
  priority: number;
  /** Câu giải thích tiếng Việt ngắn gọn, dễ hiểu cho học sinh */
  reason: string;
  /** Dữ liệu phụ cho kind = 'low-accuracy': tỷ lệ đúng lần gần nhất (0–100) */
  accuracyPercent?: number;
  /** Dữ liệu phụ cho kind = 'weak-words': danh sách từ yếu nhất của em */
  weakWords?: WeakWordDetail[];
  /** Dữ liệu phụ cho kind = 'weak-words': tất cả bài có chứa các từ yếu này */
  weakLessonIds?: string[];
  /** Dữ liệu phụ cho kind = 'due-review': số ngày kể từ lần luyện gần nhất hoặc ngày học */
  dueDays?: number;
  /** Dữ liệu phụ cho kind = 'due-review': mốc ôn lại đã tới hạn (1, 3 hoặc 7 ngày) */
  dueMilestone?: number;
}

/** Tùy chọn cho hàm thuần buildHomeSuggestions */
export interface BuildHomeSuggestionsOptions {
  /** Số đề xuất tối đa trả về (mặc định 8) */
  limit?: number;
  /** Ngưỡng tỷ lệ đúng thấp (mặc định 70; đúng 70% KHÔNG bị coi là thấp) */
  lowAccuracyThreshold?: number;
  /** Các mốc ngày đến hạn ôn lại (mặc định [1, 3, 7]) */
  reviewIntervalsDays?: readonly number[];
  /** Số từ yếu tối đa đưa vào đề xuất "Ôn từ yếu" (mặc định 6) */
  maxWeakWords?: number;
}

/** Một nhóm bài học hoặc đề xuất gom theo chủ đề */
export interface TopicGroupBucket<T> {
  topicId: string;
  topicName: string;
  items: T[];
}

// =========================================================================
// HỢP ĐỒNG BÁO CÁO LUYỆN Ở NHÀ CHO GIA SƯ (S5 -> S1)
// =========================================================================

/**
 * Cài đặt bật/tắt Luyện ở nhà theo từng lớp học.
 * Mặc định `homePracticeEnabled = true`; khi tắt, học sinh sẽ không thấy mục Luyện ở nhà.
 */
export interface HomeClassSettings {
  /** Mã lớp học */
  classId: string;
  /** Bật/tắt chế độ Luyện ở nhà cho lớp này (mặc định true) */
  homePracticeEnabled: boolean;
}

/** Thông tin định danh tối giản của một học sinh trong lớp (chỉ dùng tên gọi/biệt danh) */
export interface HomePracticeStudentRef {
  /** Mã học sinh */
  id: string;
  /** Tên gọi / biệt danh hiển thị */
  label: string;
  /** Chuỗi ngày luyện liên tiếp do server tính (UTC+7, gồm cả luyện ở nhà và phòng 1-1) */
  streakDays?: number;
  /** Danh sách ngày đã luyện trong 30 ngày gần nhất (YYYY-MM-DD, mới nhất trước) */
  practiceDates?: string[];
  /** Chơi một mình (S3): số lượt theo nguồn do server đếm (thiếu ở server cũ) */
  sources?: AttemptSourceCounts;
  /** Chơi một mình (S3): các game em đã chơi một mình và số lượt */
  soloGames?: SoloGameCount[];
}

/** Tổng hợp kết quả luyện ở nhà của MỘT học sinh */
export interface HomePracticeStudentSummary {
  studentId: string;
  /** Tên gọi hiển thị của học sinh */
  label: string;
  /** Số bài học đã có ít nhất 1 lượt luyện ở nhà */
  practicedLessonCount: number;
  /** Tổng số lượt luyện ở nhà qua tất cả các bài */
  totalAttempts: number;
  /** Tỷ lệ đúng tổng hợp (0–100, làm tròn 1 chữ số), null nếu chưa có lượt hợp lệ */
  accuracyPercent: number | null;
  /** Số ngày luyện liên tiếp (chuỗi ngày theo ngày lịch) */
  streakDays: number;
  /** Các ngày đã luyện trong 30 ngày gần nhất (YYYY-MM-DD, mới nhất trước) */
  practiceDates?: string[];
  /** Thời điểm luyện gần nhất (ISO-8601) hoặc null nếu chưa luyện */
  lastPracticedAt: string | null;
  /** Danh sách từ yếu nhất của riêng học sinh này */
  weakWords: WeakWordDetail[];
  /** true nếu học sinh đã luyện ở nhà ít nhất 1 lần */
  hasPracticed: boolean;
  /** Chơi một mình (S3): số lượt theo nguồn (home/class/room/solo), khi server gửi */
  sources?: AttemptSourceCounts;
  /** Chơi một mình (S3): game chơi một mình và số lượt, khi có */
  soloGames?: SoloGameCount[];
}

/** Một từ yếu chung của cả lớp (xếp theo số học sinh sai giảm dần) */
export interface HomeClassWeakWordRow {
  wordId: string;
  en: string;
  vi: string;
  /** Số học sinh trong lớp bị sai từ này */
  studentCount: number;
  /** Tỷ lệ % học sinh trong lớp bị sai từ này (0–100, làm tròn 1 chữ số) */
  studentPercent: number;
  /** Tổng số lần sai của cả lớp */
  totalWrong: number;
  /** Danh sách tên gọi các học sinh bị sai từ này */
  studentLabels: string[];
}

/** Bản tổng hợp báo cáo luyện ở nhà của cả lớp dành cho gia sư */
export interface HomePracticeClassReport {
  /** Tổng số học sinh trong danh sách lớp */
  totalStudents: number;
  /** Số học sinh đã luyện ở nhà ít nhất 1 lần */
  practicedStudentCount: number;
  /** Tỷ lệ đúng trung bình của các học sinh đã có dữ liệu (0–100, làm tròn 1 chữ số), null nếu chưa ai luyện */
  averageAccuracyPercent: number | null;
  /** Bảng tổng hợp từng học sinh */
  students: HomePracticeStudentSummary[];
  /** Danh sách học sinh chưa luyện ở nhà */
  unpracticedStudents: HomePracticeStudentSummary[];
  /** Học sinh luyện nhiều nhất, null nếu chưa có học sinh nào luyện */
  mostActiveStudent: HomePracticeStudentSummary | null;
  /** Từ yếu chung của cả lớp, xếp theo số em sai giảm dần */
  classWeakWords: HomeClassWeakWordRow[];
}

/** Tùy chọn cho hàm thuần buildHomePracticeReport */
export interface BuildHomePracticeReportOptions {
  /** Độ lệch múi giờ tính bằng phút so với UTC để tách ngày lịch (mặc định 0 = ngày ISO UTC; Việt Nam UTC+7 = 420) */
  timezoneOffsetMinutes?: number;
  /** Số từ yếu tối đa cho từng học sinh (mặc định 5) */
  maxStudentWeakWords?: number;
  /** Số từ yếu chung tối đa của cả lớp (mặc định 20) */
  maxClassWeakWords?: number;
}
