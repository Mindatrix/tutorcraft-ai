import { loadTopics } from './schema';
import causativeHaveGet from '../../../content/grammar/causative-have-get.json';
import definingRelativeClauses from '../../../content/grammar/defining-relative-clauses.json';
import futureContinuous from '../../../content/grammar/future-continuous.json';
import futurePerfectContinuous from '../../../content/grammar/future-perfect-continuous.json';
import futurePerfect from '../../../content/grammar/future-perfect.json';
import futureSimple from '../../../content/grammar/future-simple.json';
import nonDefiningRelativeClauses from '../../../content/grammar/non-defining-relative-clauses.json';
import passiveContinuous from '../../../content/grammar/passive-continuous.json';
import passiveFuture from '../../../content/grammar/passive-future.json';
import passiveGet from '../../../content/grammar/passive-get.json';
import passiveModals from '../../../content/grammar/passive-modals.json';
import passivePerfect from '../../../content/grammar/passive-perfect.json';
import passivePresentPastSimple from '../../../content/grammar/passive-present-past-simple.json';
import passiveTwoObjects from '../../../content/grammar/passive-two-objects.json';
import pastContinuous from '../../../content/grammar/past-continuous.json';
import pastPerfectContinuous from '../../../content/grammar/past-perfect-continuous.json';
import pastPerfect from '../../../content/grammar/past-perfect.json';
import pastSimple from '../../../content/grammar/past-simple.json';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentPerfectContinuous from '../../../content/grammar/present-perfect-continuous.json';
import presentPerfect from '../../../content/grammar/present-perfect.json';
import presentSimple from '../../../content/grammar/present-simple.json';
import reducedRelativeClauses from '../../../content/grammar/reduced-relative-clauses.json';
import relativePrepositionWhomWhich from '../../../content/grammar/relative-preposition-whom-which.json';
import relativePronounsWhoWhichThat from '../../../content/grammar/relative-pronouns-who-which-that.json';
import relativeWhoseWhereWhen from '../../../content/grammar/relative-whose-where-when.json';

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
  passivePresentPastSimple,
  passiveContinuous,
  passivePerfect,
  passiveFuture,
  passiveModals,
  passiveGet,
  causativeHaveGet,
  passiveTwoObjects,
  relativePronounsWhoWhichThat,
  relativeWhoseWhereWhen,
  definingRelativeClauses,
  nonDefiningRelativeClauses,
  reducedRelativeClauses,
  relativePrepositionWhomWhich,
]);
