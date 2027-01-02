import { loadTopics } from './schema';
import adjectiveOrder from '../../../content/grammar/adjective-order.json';
import adjectiveVerbPrepositions from '../../../content/grammar/adjective-verb-prepositions.json';
import adjectivesAfterLinkingVerbs from '../../../content/grammar/adjectives-after-linking-verbs.json';
import adjectivesEdVsIng from '../../../content/grammar/adjectives-ed-vs-ing.json';
import adverbsOfDegreeSoSuch from '../../../content/grammar/adverbs-of-degree-so-such.json';
import adverbsOfFrequency from '../../../content/grammar/adverbs-of-frequency.json';
import adverbsOfManner from '../../../content/grammar/adverbs-of-manner.json';
import articlesAAnThe from '../../../content/grammar/articles-a-an-the.json';
import asAsEqualityMultipliers from '../../../content/grammar/as-as-equality-multipliers.json';
import bareInfinitivePatterns from '../../../content/grammar/bare-infinitive-patterns.json';
import beGoingToAndFuturePlans from '../../../content/grammar/be-going-to-and-future-plans.json';
import causativeHaveGet from '../../../content/grammar/causative-have-get.json';
import cleftSentencesAndEmphasis from '../../../content/grammar/cleft-sentences-and-emphasis.json';
import comparativesAndSuperlatives from '../../../content/grammar/comparatives-and-superlatives.json';
import comparisonCommonMistakes from '../../../content/grammar/comparison-common-mistakes.json';
import compoundAdjectives from '../../../content/grammar/compound-adjectives.json';
import conditionalCommonMistakes from '../../../content/grammar/conditional-common-mistakes.json';
import conditionalConjunctions from '../../../content/grammar/conditional-conjunctions.json';
import conditionalInversion from '../../../content/grammar/conditional-inversion.json';
import connectorsAdditionSequence from '../../../content/grammar/connectors-addition-sequence.json';
import connectorsCauseEffect from '../../../content/grammar/connectors-cause-effect.json';
import connectorsCommonMistakes from '../../../content/grammar/connectors-common-mistakes.json';
import connectorsContrast from '../../../content/grammar/connectors-contrast.json';
import connectorsPurposeTime from '../../../content/grammar/connectors-purpose-time.json';
import countableVsUncountableNouns from '../../../content/grammar/countable-vs-uncountable-nouns.json';
import definingRelativeClauses from '../../../content/grammar/defining-relative-clauses.json';
import demonstrativesAndOneOnes from '../../../content/grammar/demonstratives-and-one-ones.json';
import doubleComparatives from '../../../content/grammar/double-comparatives.json';
import eachEveryAllBothEitherNeither from '../../../content/grammar/each-every-all-both-either-neither.json';
import ellipsisAndSubstitution from '../../../content/grammar/ellipsis-and-substitution.json';
import enoughAndToo from '../../../content/grammar/enough-and-too.json';
import fewAFewLittleALittle from '../../../content/grammar/few-a-few-little-a-little.json';
import firstConditional from '../../../content/grammar/first-conditional.json';
import futureContinuous from '../../../content/grammar/future-continuous.json';
import futurePerfectContinuous from '../../../content/grammar/future-perfect-continuous.json';
import futurePerfect from '../../../content/grammar/future-perfect.json';
import futureSimple from '../../../content/grammar/future-simple.json';
import gerundVsInfinitiveMeaning from '../../../content/grammar/gerund-vs-infinitive-meaning.json';
import grammarCollocationsMakeDoTakeHaveGet from '../../../content/grammar/grammar-collocations-make-do-take-have-get.json';
import haveGotAndHave from '../../../content/grammar/have-got-and-have.json';
import hedgingCautiousLanguage from '../../../content/grammar/hedging-cautious-language.json';
import imperatives from '../../../content/grammar/imperatives.json';
import impersonalReportingPassive from '../../../content/grammar/impersonal-reporting-passive.json';
import impliedReducedConditionals from '../../../content/grammar/implied-reduced-conditionals.json';
import indirectEmbeddedQuestions from '../../../content/grammar/indirect-embedded-questions.json';
import mixedConditionals from '../../../content/grammar/mixed-conditionals.json';
import modalsAbility from '../../../content/grammar/modals-ability.json';
import modalsAdvice from '../../../content/grammar/modals-advice.json';
import modalsDeduction from '../../../content/grammar/modals-deduction.json';
import modalsHabitsPreferences from '../../../content/grammar/modals-habits-preferences.json';
import modalsObligationProhibition from '../../../content/grammar/modals-obligation-prohibition.json';
import modalsPerfect from '../../../content/grammar/modals-perfect.json';
import modalsPermissionPossibility from '../../../content/grammar/modals-permission-possibility.json';
import modalsPoliteRequests from '../../../content/grammar/modals-polite-requests.json';
import negativeRestrictiveInversion from '../../../content/grammar/negative-restrictive-inversion.json';
import nominalisationAcademicStyle from '../../../content/grammar/nominalisation-academic-style.json';
import nominalizedAdjectivesAndMistakes from '../../../content/grammar/nominalized-adjectives-and-mistakes.json';
import nonDefiningRelativeClauses from '../../../content/grammar/non-defining-relative-clauses.json';
import nounClausesThatWhatWhether from '../../../content/grammar/noun-clauses-that-what-whether.json';
import participleClauses from '../../../content/grammar/participle-clauses.json';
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
import personalPossessiveReflexivePronouns from '../../../content/grammar/personal-possessive-reflexive-pronouns.json';
import phrasalVerbsGrammar from '../../../content/grammar/phrasal-verbs-grammar.json';
import pluralNouns from '../../../content/grammar/plural-nouns.json';
import politeConditionalRequests from '../../../content/grammar/polite-conditional-requests.json';
import possessiveSAndOf from '../../../content/grammar/possessive-s-and-of.json';
import prepositionsMovementDirection from '../../../content/grammar/prepositions-movement-direction.json';
import prepositionsPlaceInOnAt from '../../../content/grammar/prepositions-place-in-on-at.json';
import prepositionsTimeInOnAt from '../../../content/grammar/prepositions-time-in-on-at.json';
import presentContinuous from '../../../content/grammar/present-continuous.json';
import presentPerfectContinuous from '../../../content/grammar/present-perfect-continuous.json';
import presentPerfect from '../../../content/grammar/present-perfect.json';
import presentSimple from '../../../content/grammar/present-simple.json';
import questionTags from '../../../content/grammar/question-tags.json';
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
import soNeitherNorAgreement from '../../../content/grammar/so-neither-nor-agreement.json';
import someAnyNoMuchMany from '../../../content/grammar/some-any-no-much-many.json';
import specialPassiveMakeLetPerceptionNeed from '../../../content/grammar/special-passive-make-let-perception-need.json';
import stillYetAlreadyJustEverNever from '../../../content/grammar/still-yet-already-just-ever-never.json';
import subjectVerbAgreement from '../../../content/grammar/subject-verb-agreement.json';
import subjectVsObjectQuestions from '../../../content/grammar/subject-vs-object-questions.json';
import subjunctiveMood from '../../../content/grammar/subjunctive-mood.json';
import thereIsThereAre from '../../../content/grammar/there-is-there-are.json';
import thirdConditional from '../../../content/grammar/third-conditional.json';
import toInfinitivePurposeAdjectives from '../../../content/grammar/to-infinitive-purpose-adjectives.json';
import usedToBeUsedToGetUsedTo from '../../../content/grammar/used-to-be-used-to-get-used-to.json';
import verbToBePresent from '../../../content/grammar/verb-to-be-present.json';
import verbsFollowedByGerund from '../../../content/grammar/verbs-followed-by-gerund.json';
import verbsFollowedByToInfinitive from '../../../content/grammar/verbs-followed-by-to-infinitive.json';
import whQuestions from '../../../content/grammar/wh-questions.json';
import wishIfOnly from '../../../content/grammar/wish-if-only.json';
import wishWould from '../../../content/grammar/wish-would.json';
import wordFormationWordForm from '../../../content/grammar/word-formation-word-form.json';
import wordOrderAdverbPosition from '../../../content/grammar/word-order-adverb-position.json';
import yesNoQuestionsAuxiliaries from '../../../content/grammar/yes-no-questions-auxiliaries.json';
import zeroArticle from '../../../content/grammar/zero-article.json';
import zeroConditional from '../../../content/grammar/zero-conditional.json';

// Thêm chủ điểm: tạo content/grammar/<id>.json rồi thêm nó vào đây (test báo nếu quên). Thứ tự ở đây là
// thứ tự trong từng nhóm. Cả file này chỉ tải khi học sinh mở tab Ngữ pháp.
export const GRAMMAR_TOPICS = loadTopics([
  verbToBePresent,
  presentSimple,
  presentContinuous,
  pastSimple,
  pastContinuous,
  presentPerfect,
  presentPerfectContinuous,
  pastPerfect,
  pastPerfectContinuous,
  futureSimple,
  beGoingToAndFuturePlans,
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
  hedgingCautiousLanguage,
  haveGotAndHave,
  verbsFollowedByGerund,
  verbsFollowedByToInfinitive,
  gerundVsInfinitiveMeaning,
  toInfinitivePurposeAdjectives,
  bareInfinitivePatterns,
  grammarCollocationsMakeDoTakeHaveGet,
  usedToBeUsedToGetUsedTo,
  passivePresentPastSimple,
  passiveContinuous,
  passivePerfect,
  passiveFuture,
  passiveModals,
  passiveGet,
  causativeHaveGet,
  passiveTwoObjects,
  specialPassiveMakeLetPerceptionNeed,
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
  subjunctiveMood,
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
  connectorsContrast,
  connectorsCauseEffect,
  connectorsAdditionSequence,
  connectorsPurposeTime,
  connectorsCommonMistakes,
  participleClauses,
  nounClausesThatWhatWhether,
  pluralNouns,
  countableVsUncountableNouns,
  possessiveSAndOf,
  personalPossessiveReflexivePronouns,
  demonstrativesAndOneOnes,
  articlesAAnThe,
  zeroArticle,
  fewAFewLittleALittle,
  someAnyNoMuchMany,
  eachEveryAllBothEitherNeither,
  enoughAndToo,
  nominalisationAcademicStyle,
  adjectiveOrder,
  adjectivesEdVsIng,
  compoundAdjectives,
  adjectivesAfterLinkingVerbs,
  nominalizedAdjectivesAndMistakes,
  adverbsOfManner,
  adverbsOfFrequency,
  adverbsOfDegreeSoSuch,
  stillYetAlreadyJustEverNever,
  comparativesAndSuperlatives,
  asAsEqualityMultipliers,
  doubleComparatives,
  comparisonCommonMistakes,
  wordFormationWordForm,
  prepositionsTimeInOnAt,
  prepositionsPlaceInOnAt,
  prepositionsMovementDirection,
  adjectiveVerbPrepositions,
  phrasalVerbsGrammar,
  thereIsThereAre,
  imperatives,
  yesNoQuestionsAuxiliaries,
  whQuestions,
  subjectVsObjectQuestions,
  indirectEmbeddedQuestions,
  questionTags,
  wordOrderAdverbPosition,
  subjectVerbAgreement,
  cleftSentencesAndEmphasis,
  negativeRestrictiveInversion,
  soNeitherNorAgreement,
  ellipsisAndSubstitution,
]);
