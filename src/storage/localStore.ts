import type { LessonPackage, LessonTabId } from '../content/types';
import type { FlashcardRating } from '../domain/flashcard';
import type { CompletedQuizAttempt, QuizDraft } from '../domain/quiz';
import type { CompletedPracticeAttempt, PracticeDraft } from '../domain/practice';

export interface GuidedStudyRecord {
  recordVersion: 1;
  profile: string;
  courseId: string;
  lessonId: string;
  contentVersion: string;
  readSectionIds: string[];
  videoMarkedWatched: boolean;
  lastTab: LessonTabId;
  flashcardRatings: Record<string, FlashcardRating>;
  activeQuizDraft: QuizDraft | null;
  quizAttempts: CompletedQuizAttempt[];
  activePracticeDraft: PracticeDraft | null;
  practiceAttempts: CompletedPracticeAttempt[];
  updatedAt: string;
}

export interface StorageLoadResult {
  record: GuidedStudyRecord;
  storageAvailable: boolean;
  errorMessage: string | null;
}

const DEFAULT_PROFILE = 'default';

export function buildLessonStorageKey(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  profile: string = DEFAULT_PROFILE
): string {
  return `dtlearning:v1:${profile}:${lesson.courseId}:${lesson.id}:${lesson.contentVersion}`;
}

export function createEmptyGuidedRecord(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  profile: string = DEFAULT_PROFILE
): GuidedStudyRecord {
  return {
    recordVersion: 1,
    profile,
    courseId: lesson.courseId,
    lessonId: lesson.id,
    contentVersion: lesson.contentVersion,
    readSectionIds: [],
    videoMarkedWatched: false,
    lastTab: 'bai-giang',
    flashcardRatings: {},
    activeQuizDraft: null,
    quizAttempts: [],
    activePracticeDraft: null,
    practiceAttempts: [],
    updatedAt: '',
  };
}

export function loadGuidedStudyRecord(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  profile: string = DEFAULT_PROFILE
): StorageLoadResult {
  const key = buildLessonStorageKey(lesson, profile);
  const fallback = createEmptyGuidedRecord(lesson, profile);

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return { record: fallback, storageAvailable: true, errorMessage: null };
    }
    const parsed = JSON.parse(raw) as Partial<GuidedStudyRecord>;
    if (
      parsed.recordVersion !== 1 ||
      parsed.lessonId !== lesson.id ||
      parsed.courseId !== lesson.courseId ||
      parsed.contentVersion !== lesson.contentVersion
    ) {
      return { record: fallback, storageAvailable: true, errorMessage: null };
    }

    const validRatings: Record<string, FlashcardRating> = {};
    if (parsed.flashcardRatings && typeof parsed.flashcardRatings === 'object') {
      for (const [cardId, val] of Object.entries(parsed.flashcardRatings)) {
        if (val === 'remembered' || val === 'needs_review') {
          validRatings[cardId] = val;
        }
      }
    }

    return {
      record: {
        ...fallback,
        readSectionIds: Array.isArray(parsed.readSectionIds)
          ? parsed.readSectionIds.filter((id): id is string => typeof id === 'string')
          : [],
        videoMarkedWatched: Boolean(parsed.videoMarkedWatched),
        lastTab: typeof parsed.lastTab === 'string' ? (parsed.lastTab as LessonTabId) : 'bai-giang',
        flashcardRatings: validRatings,
        activeQuizDraft: parsed.activeQuizDraft ?? null,
        quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
        activePracticeDraft: parsed.activePracticeDraft ?? null,
        practiceAttempts: Array.isArray(parsed.practiceAttempts) ? parsed.practiceAttempts : [],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      },
      storageAvailable: true,
      errorMessage: null,
    };
  } catch {
    return {
      record: fallback,
      storageAvailable: false,
      errorMessage:
        'Không thể truy cập bộ nhớ trình duyệt (localStorage). Dữ liệu phiên học hiện tại chưa được lưu lâu dài.',
    };
  }
}

export function saveGuidedStudyRecord(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  record: GuidedStudyRecord,
  profile: string = DEFAULT_PROFILE
): { saved: boolean; errorMessage: string | null } {
  const key = buildLessonStorageKey(lesson, profile);
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
    return { saved: true, errorMessage: null };
  } catch {
    return {
      saved: false,
      errorMessage:
        'Chưa lưu được vào bộ nhớ trình duyệt (localStorage bị chặn hoặc đầy dung lượng).',
    };
  }
}
