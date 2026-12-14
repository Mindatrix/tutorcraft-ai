import { loadTopics } from './schema';
import pastContinuous from '../../../content/grammar/past-continuous.json';
import pastPerfect from '../../../content/grammar/past-perfect.json';
import pastSimple from '../../../content/grammar/past-simple.json';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentPerfect from '../../../content/grammar/present-perfect.json';
import presentPerfectContinuous from '../../../content/grammar/present-perfect-continuous.json';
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
]);
