export { createSupabaseClient } from './client';
export type { HanyuDataConfig, ReadingCache, SessionStorage } from './client';
export { createHanyuData } from './factory';
export type { HanyuData } from './factory';
export { resolveGloss } from './gloss';
export { toUserMessage } from './errors';
export { EXERCISE_SESSION_LENGTH } from './repositories/exercises';
export { isValidExamDate } from './repositories/settings';
export { getLearningReport } from './repositories/stats';
export type { AssessOutcome, GradeOutcome, PronunciationAssessment, WritingItem } from './repositories/expression';
export { answersByIndex, type ExamAttempt, type ExamAttemptInput, type ExamMedia, type ExamResponse, type ExamScope, type ScoreLine, type ServedExamForm, type ServedExamGroup, type ServedExamStructure } from './repositories/exam';
// El rango de comprensibilidad viaja hasta la app para que la etiqueta de la
// lista y el motivo del planificador salgan del mismo umbral.
export { COMPREHENSIBLE_MAX, COMPREHENSIBLE_MIN } from '@hanyu/domain';
export type {
  BuildQueueInput,
  CardOrder,
  CardStatus,
  Coverage,
  ContentItem,
  ContentTeaches,
  ContentKind,
  Deck,
  DeckSummary,
  DeckTemplate,
  DueCard,
  Exercise,
  ExerciseAnswer,
  ExerciseCheckResult,
  ExerciseSession,
  ExerciseSource,
  ExercisePrompt,
  ExerciseSolution,
  ExerciseType,
  Evaluation,
  EvaluationDetail,
  PlanStep,
  FlashcardStats,
  GrammarPoint,
  GrammarReading,
  HskLevel,
  LearnerSkillState,
  LearningEvent,
  LearningEventKind,
  LearningReport,
  LearningReportAttempt,
  LearningReportReadingAttempt,
  LearningReportReadingSession,
  LearningReportReview,
  LearningReportSkillState,
  LearningReportUnit,
  LearningSkill,
  LearningTargetKind,
  Mistake,
  ReadingDetail,
  ReadingOfflineDetail,
  ReadingFormat,
  ReadingGrammarTarget,
  ReadingQuestion,
  ReadingProgress,
  MarkReadOptions,
  ReadingSentence,
  ReadingAudioKind,
  ReadingResult,
  ReadingSummary,
  ReadingToken,
  ReadingTokenStatus,
  ReviewEvent,
  RevertOutcome,
  RevertReviewResult,
  ReviewSyncResult,
  SupportLanguage,
  StudyMode,
  StreakPayload,
  TeachesRole,
  ThemePreference,
  TodayPayload,
  UserSettings,
  VersionedCard,
  Word,
  WordContext,
  WordPage,
} from './types';
