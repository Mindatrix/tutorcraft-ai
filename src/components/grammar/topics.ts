import { loadTopics } from './schema';
import causativeHaveGet from '../../../content/grammar/causative-have-get.json';
import conditionalCommonMistakes from '../../../content/grammar/conditional-common-mistakes.json';
import conditionalConjunctions from '../../../content/grammar/conditional-conjunctions.json';
import conditionalInversion from '../../../content/grammar/conditional-inversion.json';
import definingRelativeClauses from '../../../content/grammar/defining-relative-clauses.json';
import firstConditional from '../../../content/grammar/first-conditional.json';
import futureContinuous from '../../../content/grammar/future-continuous.json';
import futurePerfectContinuous from '../../../content/grammar/future-perfect-continuous.json';
import futurePerfect from '../../../content/grammar/future-perfect.json';
import futureSimple from '../../../content/grammar/future-simple.json';
import impersonalReportingPassive from '../../../content/grammar/impersonal-reporting-passive.json';
import impliedReducedConditionals from '../../../content/grammar/implied-reduced-conditionals.json';
import mixedConditionals from '../../../content/grammar/mixed-conditionals.json';
import modalsAbility from '../../../content/grammar/modals-ability.json';
import modalsAdvice from '../../../content/grammar/modals-advice.json';
import modalsDeduction from '../../../content/grammar/modals-deduction.json';
import modalsHabitsPreferences from '../../../content/grammar/modals-habits-preferences.json';
import modalsObligationProhibition from '../../../content/grammar/modals-obligation-prohibition.json';
import modalsPerfect from '../../../content/grammar/modals-perfect.json';
import modalsPermissionPossibility from '../../../content/grammar/modals-permission-possibility.json';
import modalsPoliteRequests from '../../../content/grammar/modals-polite-requests.json';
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
import politeConditionalRequests from '../../../content/grammar/polite-conditional-requests.json';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentPerfectContinuous from '../../../content/grammar/present-perfect-continuous.json';
import presentPerfect from '../../../content/grammar/present-perfect.json';
import presentSimple from '../../../content/grammar/present-simple.json';
import reducedRelativeClauses from '../../../content/grammar/reduced-relative-clauses.json';
import relativePrepositionWhomWhich from '../../../content/grammar/relative-preposition-whom-which.json';
import relativePronounsWhoWhichThat from '../../../content/grammar/relative-pronouns-who-which-that.json';
import relativeWhoseWhereWhen from '../../../content/grammar/relative-whose-where-when.json';
import reportedCommandsRequests from '../../../content/grammar/reported-commands-requests.json';
import reportedQuestions from '../../../content/grammar/reported-questions.json';
import reportedStatementsBackshift from '../../../content/grammar/reported-statements-backshift.json';
import reportedTimePlaceChanges from '../../../content/grammar/reported-time-place-changes.json';
import reportingVerbsPatterns from '../../../content/grammar/reporting-verbs-patterns.json';
import secondConditional from '../../../content/grammar/second-conditional.json';
import thirdConditional from '../../../content/grammar/third-conditional.json';
import wishIfOnly from '../../../content/grammar/wish-if-only.json';
import wishWould from '../../../content/grammar/wish-would.json';
import zeroConditional from '../../../content/grammar/zero-conditional.json';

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
  modalsAbility,
  modalsPermissionPossibility,
  modalsObligationProhibition,
  modalsAdvice,
  modalsHabitsPreferences,
  modalsPoliteRequests,
  modalsDeduction,
  modalsPerfect,
  passivePresentPastSimple,
  passiveContinuous,
  passivePerfect,
  passiveFuture,
  passiveModals,
  passiveGet,
  causativeHaveGet,
  passiveTwoObjects,
  zeroConditional,
  firstConditional,
  secondConditional,
  thirdConditional,
  mixedConditionals,
  conditionalConjunctions,
  wishIfOnly,
  wishWould,
  conditionalInversion,
  impliedReducedConditionals,
  politeConditionalRequests,
  conditionalCommonMistakes,
  reportedStatementsBackshift,
  reportedTimePlaceChanges,
  reportedQuestions,
  reportedCommandsRequests,
  reportingVerbsPatterns,
  impersonalReportingPassive,
  relativePronounsWhoWhichThat,
  relativeWhoseWhereWhen,
  definingRelativeClauses,
  nonDefiningRelativeClauses,
  reducedRelativeClauses,
  relativePrepositionWhomWhich,
]);
