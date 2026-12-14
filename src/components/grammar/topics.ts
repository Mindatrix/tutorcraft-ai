import { loadTopics } from './schema';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentSimple from '../../../content/grammar/present-simple.json';

// Thêm chủ điểm: tạo content/grammar/<id>.json rồi thêm nó vào đây (test báo nếu quên). Thứ tự ở đây là
// thứ tự trong từng nhóm. Cả file này chỉ tải khi học sinh mở tab Ngữ pháp.
export const GRAMMAR_TOPICS = loadTopics([presentSimple, presentContinuous]);
