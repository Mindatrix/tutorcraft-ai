import { EXAMS, GROUPS, TRACKS, type GrammarExam, type GrammarGroup, type GrammarTopic, type GrammarTrack } from './schema';

// Tab, bộ lọc và chủ điểm đang mở của trang Từ điển nằm trên URL (?tab=ngu-phap&huong=…&ky-thi=…&muc=…):
// vào thẳng được, nút Back chạy đúng. Không có DOM ở đây.

export interface GrammarNav {
  tab: 'tu-dien' | 'ngu-phap';
  track: GrammarTrack;
  /** null: mọi kỳ thi của hướng này. */
  exam: GrammarExam | null;
  /** Chủ điểm đang mở; null: danh sách. */
  topic: string | null;
}

const TRACK_PARAM: Record<GrammarTrack, string> = { cert: 'chung-chi', school: 'thi-truong' };
const OWN = ['tab', 'huong', 'ky-thi', 'muc'];

export type GrammarExamItem = (typeof EXAMS)[number];

export const examsOf = (track: GrammarTrack) => EXAMS.filter((e) => e.track === track);

/** Chỉ giữ các kỳ thi có ít nhất 1 chủ điểm trong `topics`, giữ nguyên thứ tự của `exams`. */
export function examsWithTopics(
  topics: readonly Pick<GrammarTopic, 'exams'>[],
  exams: readonly GrammarExamItem[] = EXAMS,
): GrammarExamItem[] {
  const present = new Set<GrammarExam>();
  for (const topic of topics) {
    for (const id of topic.exams) present.add(id);
  }
  return exams.filter((e) => present.has(e.id));
}

/** Nếu kỳ thi đang chọn không có trong danh sách hiển thị thì quay về `null` ("Tất cả"). */
export function resolveSelectedExam(
  selected: GrammarExam | null,
  visibleExams: readonly Pick<GrammarExamItem, 'id'>[],
): GrammarExam | null {
  if (!selected) return null;
  return visibleExams.some((e) => e.id === selected) ? selected : null;
}

export function parseNav(search: string): GrammarNav {
  const q = new URLSearchParams(search);
  const exam = EXAMS.find((e) => e.id === q.get('ky-thi'));
  const asked = (Object.keys(TRACKS) as GrammarTrack[]).find((t) => TRACK_PARAM[t] === q.get('huong'));
  const track = asked ?? exam?.track ?? 'cert';
  return {
    tab: q.get('tab') === 'ngu-phap' ? 'ngu-phap' : 'tu-dien',
    track,
    exam: exam?.track === track ? exam.id : null,
    topic: q.get('muc') || null,
  };
}

/** Query của `nav`; các tham số khác trên URL (vd. from) được giữ. */
export function navSearch(nav: GrammarNav, current = ''): string {
  const q = new URLSearchParams(current);
  for (const k of OWN) q.delete(k);
  if (nav.tab === 'ngu-phap') {
    q.set('tab', 'ngu-phap');
    q.set('huong', TRACK_PARAM[nav.track]);
    if (nav.exam) q.set('ky-thi', nav.exam);
    if (nav.topic) q.set('muc', nav.topic);
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function filterTopics(topics: readonly GrammarTopic[], track: GrammarTrack, exam: GrammarExam | null): GrammarTopic[] {
  return topics.filter((t) => t.tracks.includes(track) && (!exam || t.exams.includes(exam)));
}

/** Theo nhóm, đúng thứ tự của GROUPS; nhóm trống không hiện. */
export function groupTopics(topics: readonly GrammarTopic[]): { id: GrammarGroup; label: string; topics: GrammarTopic[] }[] {
  return (Object.keys(GROUPS) as GrammarGroup[])
    .map((id) => ({ id, label: GROUPS[id], topics: topics.filter((t) => t.group === id) }))
    .filter((g) => g.topics.length > 0);
}

/** Số câu đúng của phần luyện nhanh; `picks[i]` là lựa chọn ở câu i (chưa chọn: undefined). */
export function scoreQuickCheck(topic: Pick<GrammarTopic, 'quick_check'>, picks: readonly (number | undefined)[]): number {
  return topic.quick_check.filter((q, i) => picks[i] === q.answerIndex).length;
}
