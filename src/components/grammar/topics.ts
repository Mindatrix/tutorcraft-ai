import { loadTopics } from './schema';
import futureContinuous from '../../../content/grammar/future-continuous.json';
import futurePerfectContinuous from '../../../content/grammar/future-perfect-continuous.json';
import futurePerfect from '../../../content/grammar/future-perfect.json';
import futureSimple from '../../../content/grammar/future-simple.json';
import pastContinuous from '../../../content/grammar/past-continuous.json';
import pastPerfectContinuous from '../../../content/grammar/past-perfect-continuous.json';
import pastPerfect from '../../../content/grammar/past-perfect.json';
import pastSimple from '../../../content/grammar/past-simple.json';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentPerfectContinuous from '../../../content/grammar/present-perfect-continuous.json';
import presentPerfect from '../../../content/grammar/present-perfect.json';
import presentSimple from '../../../content/grammar/present-simple.json';

// Thêm chủ điểm: tạo content/grammar/<id>.json rồi thêm nó vào đây (test báo nếu quên). Thứ tự ở đây là
// thứ tự trong từng nhóm. Cả file này chỉ tải khi học sinh mở tab Ngữ pháp.
export const GRAMMAR_TOPICS = loadTopics([
  presentSimple,
  presentContinuous,
  pastSimple,
  pastContinuous,
  presentPerfect,
  presentPerfectContinuous,
  pastPerfect,
  pastPerfectContinuous,
  futureSimple,
  futureContinuous,
  futurePerfect,
  futurePerfectContinuous,
]);
