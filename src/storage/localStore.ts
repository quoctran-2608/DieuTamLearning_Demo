import type { LessonPackage, LessonTabId } from '../content/types';
import type { FlashcardRating } from '../domain/flashcard';
import type { CompletedPracticeAttempt, PracticeDraft } from '../domain/practice';
import type { CompletedQuizAttempt, QuizDraft } from '../domain/quiz';
import { createInitialMilestones, type MilestoneRecord } from '../domain/review';
import type { ActiveDraftLock } from '../domain/routeGuard';
import { validateGuidedStudyRecord } from './progressValidator';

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
  firstStudyLocalDate: string | null;
  milestones: MilestoneRecord[];
  activeQuizDraft: QuizDraft | null;
  quizAttempts: CompletedQuizAttempt[];
  activePracticeDraft: PracticeDraft | null;
  practiceAttempts: CompletedPracticeAttempt[];
  updatedAt: string;
}

export type StorageLoadStatus = 'ok' | 'corrupt_data' | 'storage_unavailable';

export interface StorageLoadResult {
  status: StorageLoadStatus;
  record: GuidedStudyRecord;
  storageAvailable: boolean;
  migratedFromBuild02: boolean;
  migratedLegacyEarlyAttempts: boolean;
  migrationNotes: string[];
  rawCorruptPayload: string | null;
  validationErrors: string[];
  errorMessage: string | null;
}

export interface CorruptRecordEntry {
  storageKey: string;
  lessonId: string;
  rawPayload: string;
  errors: string[];
}

export const DEFAULT_PROFILE = 'default';

export function buildLessonStorageKey(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  profile: string = DEFAULT_PROFILE
): string {
  return `dtlearning:v1:${profile}:${lesson.courseId}:${lesson.id}:${lesson.contentVersion}`;
}

export function createEmptyGuidedRecord(
  lesson: LessonPackage,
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
    firstStudyLocalDate: null,
    milestones: createInitialMilestones(lesson),
    activeQuizDraft: null,
    quizAttempts: [],
    activePracticeDraft: null,
    practiceAttempts: [],
    updatedAt: '',
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    const storage = globalThis.localStorage;
    void storage.length;
    return storage;
  } catch {
    return null;
  }
}

/**
 * Loads & deeply validates a lesson's GuidedStudyRecord.
 * - Separates `corrupt_data` vs `storage_unavailable`.
 * - NEVER silently overwrites corrupt raw JSON so user can export/recover it.
 * - Supports safe Build 02 migration AND transparent Patch-5C migration of legacy early attempts to 'extra'.
 */
export function loadGuidedStudyRecord(
  lesson: LessonPackage,
  profile: string = DEFAULT_PROFILE
): StorageLoadResult {
  const key = buildLessonStorageKey(lesson, profile);
  const fallback = createEmptyGuidedRecord(lesson, profile);
  const storage = getSafeStorage();

  if (!storage) {
    return {
      status: 'storage_unavailable',
      record: fallback,
      storageAvailable: false,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      rawCorruptPayload: null,
      validationErrors: [],
      errorMessage:
        'Không thể truy cập bộ nhớ trình duyệt (localStorage bị tắt hoặc bị chặn). Dữ liệu phiên học hiện chỉ nằm trên RAM; bạn vẫn có thể xuất tệp JSON sao lưu.',
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return {
      status: 'storage_unavailable',
      record: fallback,
      storageAvailable: false,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      rawCorruptPayload: null,
      validationErrors: [],
      errorMessage:
        'Không thể đọc bộ nhớ trình duyệt (localStorage). Dữ liệu phiên học hiện chỉ nằm trên RAM.',
    };
  }

  if (raw === null) {
    return {
      status: 'ok',
      record: fallback,
      storageAvailable: true,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      rawCorruptPayload: null,
      validationErrors: [],
      errorMessage: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      status: 'corrupt_data',
      record: fallback,
      storageAvailable: true,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      rawCorruptPayload: raw,
      validationErrors: ['Chuỗi JSON trong localStorage bị hỏng cú pháp.'],
      errorMessage:
        'Dữ liệu tiến độ trong bộ nhớ trình duyệt bị lỗi cú pháp JSON. Ứng dụng giữ nguyên bản gốc chưa ghi đè để bạn xuất kiểm tra hoặc chủ động đặt lại.',
    };
  }

  const validation = validateGuidedStudyRecord(parsed, lesson, profile, {
    allowLegacyEarlyMigration: true,
  });
  if (!validation.valid || !validation.record) {
    return {
      status: 'corrupt_data',
      record: fallback,
      storageAvailable: true,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      rawCorruptPayload: raw,
      validationErrors: validation.errors,
      errorMessage:
        'Dữ liệu tiến độ lưu trong trình duyệt không vượt qua kiểm tra toàn vẹn (hoặc có ngày/mốc/điểm không nhất quán). Ứng dụng giữ nguyên dữ liệu gốc chưa ghi đè để bạn xuất kiểm tra hoặc phục hồi.',
    };
  }

  // Persist migrated clean record only after it passed full validation
  if (validation.migratedFromBuild02 || validation.migratedLegacyEarlyAttempts) {
    try {
      storage.setItem(key, JSON.stringify(validation.record));
    } catch {
      // Non-fatal: still return valid migrated record in memory
    }
  }

  return {
    status: 'ok',
    record: validation.record,
    storageAvailable: true,
    migratedFromBuild02: validation.migratedFromBuild02,
    migratedLegacyEarlyAttempts: validation.migratedLegacyEarlyAttempts,
    migrationNotes: validation.migrationNotes,
    rawCorruptPayload: null,
    validationErrors: [],
    errorMessage: null,
  };
}

export function saveGuidedStudyRecord(
  lesson: Pick<LessonPackage, 'courseId' | 'id' | 'contentVersion'>,
  record: GuidedStudyRecord,
  profile: string = DEFAULT_PROFILE,
  options?: { allowOverwriteCorrupt?: boolean }
): { saved: boolean; errorMessage: string | null } {
  const key = buildLessonStorageKey(lesson, profile);
  const storage = getSafeStorage();
  if (!storage) {
    return {
      saved: false,
      errorMessage:
        'Chưa lưu được vào bộ nhớ trình duyệt (localStorage không khả dụng). Bạn vẫn có thể xuất tệp JSON tiến độ từ bộ nhớ tạm.',
    };
  }

  try {
    if (options?.allowOverwriteCorrupt === false) {
      return {
        saved: false,
        errorMessage:
          'Bản ghi hiện đang ở trạng thái dữ liệu lỗi được cách ly. Hãy xuất hoặc đặt lại trong Cài đặt trước khi ghi đè.',
      };
    }
    storage.setItem(key, JSON.stringify(record));
    return { saved: true, errorMessage: null };
  } catch {
    return {
      saved: false,
      errorMessage:
        'Chưa lưu được vào bộ nhớ trình duyệt (localStorage bị chặn hoặc đầy dung lượng). Bạn vẫn có thể xuất JSON từ bộ nhớ tạm.',
    };
  }
}

export function loadAllLessonRecords(
  lessons: Record<string, LessonPackage>,
  profile: string = DEFAULT_PROFILE
): {
  recordsByLessonId: Record<string, GuidedStudyRecord>;
  corruptByLessonId: Record<string, CorruptRecordEntry>;
  migrationNotesByLessonId: Record<string, string[]>;
  storageAvailable: boolean;
  storageErrorMessage: string | null;
} {
  const recordsByLessonId: Record<string, GuidedStudyRecord> = {};
  const corruptByLessonId: Record<string, CorruptRecordEntry> = {};
  const migrationNotesByLessonId: Record<string, string[]> = {};
  let storageAvailable = true;
  let storageErrorMessage: string | null = null;

  for (const [lessonId, lesson] of Object.entries(lessons)) {
    const res = loadGuidedStudyRecord(lesson, profile);
    recordsByLessonId[lessonId] = res.record;
    if (res.migrationNotes.length > 0) {
      migrationNotesByLessonId[lessonId] = res.migrationNotes;
    }
    if (res.status === 'storage_unavailable') {
      storageAvailable = false;
      storageErrorMessage = res.errorMessage;
    } else if (res.status === 'corrupt_data' && res.rawCorruptPayload !== null) {
      corruptByLessonId[lessonId] = {
        storageKey: buildLessonStorageKey(lesson, profile),
        lessonId,
        rawPayload: res.rawCorruptPayload,
        errors: res.validationErrors,
      };
    }
  }

  return {
    recordsByLessonId,
    corruptByLessonId,
    migrationNotesByLessonId,
    storageAvailable,
    storageErrorMessage,
  };
}

export function findActiveUnsubmittedDraftAcrossProfile(
  recordsByLessonId: Record<string, GuidedStudyRecord>
): ActiveDraftLock | null {
  for (const record of Object.values(recordsByLessonId)) {
    if (record.activeQuizDraft && record.activeQuizDraft.submittedAt === null) {
      return {
        kind: 'quiz',
        lessonId: record.lessonId,
        attemptId: record.activeQuizDraft.attemptId,
        assisted: record.activeQuizDraft.assisted,
      };
    }
    if (record.activePracticeDraft && record.activePracticeDraft.submittedAt === null) {
      return {
        kind: 'practice',
        lessonId: record.lessonId,
        attemptId: record.activePracticeDraft.attemptId,
        assisted: record.activePracticeDraft.assisted,
      };
    }
  }
  return null;
}

export function markDraftAssistedInRecord(
  record: GuidedStudyRecord,
  kind: 'quiz' | 'practice'
): GuidedStudyRecord {
  const nowIso = new Date().toISOString();
  if (kind === 'quiz' && record.activeQuizDraft) {
    if (record.activeQuizDraft.assisted) return record;
    return {
      ...record,
      activeQuizDraft: {
        ...record.activeQuizDraft,
        assisted: true,
      },
      updatedAt: nowIso,
    };
  }
  if (kind === 'practice' && record.activePracticeDraft) {
    if (record.activePracticeDraft.assisted) return record;
    return {
      ...record,
      activePracticeDraft: {
        ...record.activePracticeDraft,
        assisted: true,
      },
      updatedAt: nowIso,
    };
  }
  return record;
}

/**
 * Resets ONLY the active contentVersion record for the given lesson.
 * Preserves all older/other contentVersion keys AND never touches content packages.
 */
export function resetLessonProgressInStorage(
  lesson: LessonPackage,
  profile: string = DEFAULT_PROFILE
): { record: GuidedStudyRecord; clearedStorage: boolean } {
  const key = buildLessonStorageKey(lesson, profile);
  const storage = getSafeStorage();
  let clearedStorage = false;
  if (storage) {
    try {
      storage.removeItem(key);
      clearedStorage = true;
    } catch {
      clearedStorage = false;
    }
  }
  return {
    record: createEmptyGuidedRecord(lesson, profile),
    clearedStorage,
  };
}

export function listOtherContentVersionKeys(
  courseId: string,
  lessonId: string,
  currentContentVersion: string,
  profile: string = DEFAULT_PROFILE
): string[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  const prefix = `dtlearning:v1:${profile}:${courseId}:${lessonId}:`;
  const currentKey = `${prefix}${currentContentVersion}`;
  const results: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(prefix) && k !== currentKey) {
        results.push(k);
      }
    }
  } catch {
    return [];
  }
  return results.sort();
}

export function listAllOtherContentVersionKeysForLessons(
  lessons: Record<string, LessonPackage>,
  profile: string = DEFAULT_PROFILE
): string[] {
  const all = new Set<string>();
  for (const lesson of Object.values(lessons)) {
    for (const key of listOtherContentVersionKeys(
      lesson.courseId,
      lesson.id,
      lesson.contentVersion,
      profile
    )) {
      all.add(key);
    }
  }
  return Array.from(all).sort();
}
