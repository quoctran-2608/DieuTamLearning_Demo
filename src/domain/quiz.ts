import type { LessonReviewConfig, QuizItem } from '../content/types';
import type { ReviewPhase } from './review';

export interface QuizQuestionResponse {
  selectedOptionId?: string;
  explanationText: string;
}

export interface QuizSelfCheckState {
  /** For single_choice: learner confirms their explanation aligns with the official explanation */
  explanationConfirmed?: boolean;
  /** For self_check: boolean confirmation for each rubric item index */
  rubricConfirmed?: boolean[];
}

export interface QuizQuestionGrade {
  questionId: string;
  type: QuizItem['type'];
  critical: boolean;
  choiceCorrect: boolean | null;
  explanationSelfVerified: boolean;
  earnedPoint: number;
  isCriticalError: boolean;
}

export interface QuizAttemptEvaluation {
  score: number;
  maxScore: number;
  hasCriticalError: boolean;
  passedIndependent: boolean;
  assisted: boolean;
  items: QuizQuestionGrade[];
}

export interface QuizDraft {
  attemptId: string;
  phase: ReviewPhase;
  startedAt: string;
  assisted: boolean;
  shuffleOptions: boolean;
  optionOrderByQuestion: Record<string, string[]>;
  responses: Record<string, QuizQuestionResponse>;
  submittedAt: string | null;
  selfChecks: Record<string, QuizSelfCheckState>;
}

export interface CompletedQuizAttempt {
  attemptId: string;
  phase: ReviewPhase;
  startedAt: string;
  submittedAt: string;
  finalizedAt: string;
  finalizedLocalDate: string;
  assisted: boolean;
  score: number;
  maxScore: number;
  hasCriticalError: boolean;
  passedIndependent: boolean;
  responses: Record<string, QuizQuestionResponse>;
  selfChecks: Record<string, QuizSelfCheckState>;
}

/**
 * Deterministic Fisher-Yates shuffle driven by a seed string so option order
 * stays consistent during a draft/refresh while always grading strictly by option ID.
 */
export function buildOptionOrderMap(
  quiz: QuizItem[],
  shuffle: boolean,
  seed: string
): Record<string, string[]> {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const nextRand = () => {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    return hash / 0x100000000;
  };

  const map: Record<string, string[]> = {};
  for (const q of quiz) {
    if (q.type !== 'single_choice') continue;
    const ids = q.options.map((o) => o.id);
    if (shuffle) {
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    map[q.id] = ids;
  }
  return map;
}

/**
 * Grades a quiz attempt strictly by option ID (never by option index) and learner
 * post-submit rubric self-verification. No keyword matching or LLM grading.
 */
export function evaluateQuizAttempt(
  quiz: QuizItem[],
  review: LessonReviewConfig,
  responses: Record<string, QuizQuestionResponse>,
  selfChecks: Record<string, QuizSelfCheckState>,
  assisted: boolean
): QuizAttemptEvaluation {
  const items: QuizQuestionGrade[] = quiz.map((q) => {
    const resp = responses[q.id] ?? { explanationText: '' };
    const check = selfChecks[q.id] ?? {};

    if (q.type === 'single_choice') {
      const choiceCorrect = resp.selectedOptionId === q.correctOptionId;
      const explanationSelfVerified = review.requireExplanation
        ? Boolean(check.explanationConfirmed) && resp.explanationText.trim().length > 0
        : true;
      const earnedPoint = choiceCorrect && explanationSelfVerified ? 1 : 0;
      const isCriticalError = q.critical && (!choiceCorrect || !explanationSelfVerified);

      return {
        questionId: q.id,
        type: q.type,
        critical: q.critical,
        choiceCorrect,
        explanationSelfVerified,
        earnedPoint,
        isCriticalError,
      };
    }

    // self_check: must confirm ALL rubric items after writing an answer
    const rubricFlags = check.rubricConfirmed ?? [];
    const allRubricMet =
      resp.explanationText.trim().length > 0 &&
      q.rubric.length > 0 &&
      q.rubric.every((_, idx) => Boolean(rubricFlags[idx]));
    const earnedPoint = allRubricMet ? 1 : 0;
    const isCriticalError = q.critical && !allRubricMet;

    return {
      questionId: q.id,
      type: q.type,
      critical: q.critical,
      choiceCorrect: null,
      explanationSelfVerified: allRubricMet,
      earnedPoint,
      isCriticalError,
    };
  });

  const score = items.reduce((sum, item) => sum + item.earnedPoint, 0);
  const maxScore = review.maxScore;
  const hasCriticalError = items.some((item) => item.isCriticalError);
  const passedIndependent =
    !assisted &&
    score >= review.passScore &&
    (!review.blockOnCriticalError || !hasCriticalError);

  return {
    score,
    maxScore,
    hasCriticalError,
    passedIndependent,
    assisted,
    items,
  };
}
