import type { LessonPackage } from '../content/types';
import type { CompletedPracticeAttempt } from '../domain/practice';
import type { CompletedQuizAttempt } from '../domain/quiz';
import type { MilestoneRecord } from '../domain/review';
import {
  buildLessonStorageKey,
  type CorruptRecordEntry,
  type GuidedStudyRecord,
} from './localStore';
import { validateGuidedStudyRecord } from './progressValidator';

export const PROGRESS_BUNDLE_SCHEMA = 'dtlearning-progress-v1';

export interface ProgressExportBundle {
  bundleSchema: typeof PROGRESS_BUNDLE_SCHEMA;
  exportedAt: string;
  profile: string;
  records: Record<string, GuidedStudyRecord>;
  /** Included optionally for diagnostics when localStorage contained corrupt data */
  corruptSnapshots?: Record<string, CorruptRecordEntry>;
}

export interface ProgressImportConflict {
  storageKey: string;
  lessonId: string;
  kind:
    | 'attempt_id_mismatch'
    | 'first_study_date_mismatch'
    | 'milestone_mismatch'
    | 'flashcard_mismatch';
  summary: string;
  attemptId?: string;
}

export interface ProgressImportAnalysis {
  valid: boolean;
  blockedByActiveAttempt: boolean;
  errors: string[];
  warnings: string[];
  importedRecordsByKey: Record<string, GuidedStudyRecord>;
  lessonIdsMatched: string[];
  deduplicatedAttemptCount: number;
  newAttemptCount: number;
  conflicts: ProgressImportConflict[];
}

export type ConflictResolutionStrategy = 'keep_existing' | 'use_imported';

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Exports all in-memory progress records for the active profile as JSON.
 * Works even when localStorage is blocked or full.
 */
export function exportProgressBundle(
  profile: string,
  recordsByLessonId: Record<string, GuidedStudyRecord>,
  lessons: Record<string, LessonPackage>,
  corruptByLessonId?: Record<string, CorruptRecordEntry>
): string {
  const records: Record<string, GuidedStudyRecord> = {};
  for (const [lessonId, record] of Object.entries(recordsByLessonId)) {
    const lesson = lessons[lessonId];
    if (!lesson) continue;
    const key = buildLessonStorageKey(lesson, profile);
    records[key] = record;
  }

  const bundle: ProgressExportBundle = {
    bundleSchema: PROGRESS_BUNDLE_SCHEMA,
    exportedAt: new Date().toISOString(),
    profile,
    records,
  };

  if (corruptByLessonId && Object.keys(corruptByLessonId).length > 0) {
    bundle.corruptSnapshots = corruptByLessonId;
  }

  return JSON.stringify(bundle, null, 2);
}

/**
 * Validates and analyzes a candidate progress JSON bundle before applying any change.
 * - Blocked immediately when an active unsubmitted attempt exists.
 * - Recomputes every quiz & practice score via validateGuidedStudyRecord (never trusts scores).
 * - Deduplicates identical attemptIds; reports explicit conflicts if same attemptId has differing payload
 *   or if metadata/milestones/flashcards differ.
 */
export function analyzeProgressImport(
  jsonText: string,
  expectedProfile: string,
  lessons: Record<string, LessonPackage>,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>,
  hasActiveUnsubmittedDraft: boolean
): ProgressImportAnalysis {
  if (hasActiveUnsubmittedDraft) {
    return {
      valid: false,
      blockedByActiveAttempt: true,
      errors: [
        'Không thể nhập tệp tiến độ khi đang có lượt trắc nghiệm hoặc thực hành chưa nộp. Hãy hoàn tất hoặc đặt lại lượt đang làm trước.',
      ],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      valid: false,
      blockedByActiveAttempt: false,
      errors: [
        err instanceof Error
          ? `Tệp tiến độ bị lỗi cú pháp JSON: ${err.message}`
          : 'Tệp tiến độ không phải JSON hợp lệ.',
      ],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      blockedByActiveAttempt: false,
      errors: ['Tệp tiến độ phải là đối tượng JSON hợp lệ.'],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.bundleSchema !== PROGRESS_BUNDLE_SCHEMA) {
    return {
      valid: false,
      blockedByActiveAttempt: false,
      errors: [
        `Định dạng tệp tiến độ không khớp (${String(obj.bundleSchema)} !== ${PROGRESS_BUNDLE_SCHEMA}).`,
      ],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  if (obj.profile !== expectedProfile) {
    return {
      valid: false,
      blockedByActiveAttempt: false,
      errors: [
        `Hồ sơ trong tệp tiến độ (${String(obj.profile)}) không khớp hồ sơ hiện tại (${expectedProfile}).`,
      ],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  if (!obj.records || typeof obj.records !== 'object' || Array.isArray(obj.records)) {
    return {
      valid: false,
      blockedByActiveAttempt: false,
      errors: ['Trường records trong tệp tiến độ không hợp lệ.'],
      warnings: [],
      importedRecordsByKey: {},
      lessonIdsMatched: [],
      deduplicatedAttemptCount: 0,
      newAttemptCount: 0,
      conflicts: [],
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const importedRecordsByKey: Record<string, GuidedStudyRecord> = {};
  const lessonIdsMatched: string[] = [];
  const conflicts: ProgressImportConflict[] = [];
  let deduplicatedAttemptCount = 0;
  let newAttemptCount = 0;

  // Build map of active storage keys -> lesson
  const lessonByStorageKey = new Map<string, LessonPackage>();
  for (const lesson of Object.values(lessons)) {
    lessonByStorageKey.set(buildLessonStorageKey(lesson, expectedProfile), lesson);
  }

  const rawEntries = Object.entries(obj.records as Record<string, unknown>);
  if (rawEntries.length === 0) {
    errors.push('Tệp tiến độ không chứa bản ghi bài học nào.');
  }

  // Enforce single unsubmitted draft across the imported bundle itself
  let importedUnsubmittedDraftCount = 0;

  for (const [storageKey, rawRecord] of rawEntries) {
    const lesson = lessonByStorageKey.get(storageKey);
    if (!lesson) {
      warnings.push(
        `Bỏ qua bản ghi "${storageKey}" vì bài học hoặc phiên bản nội dung không có trong kho hiện tại.`
      );
      continue;
    }

    const validation = validateGuidedStudyRecord(rawRecord, lesson, expectedProfile);
    if (!validation.valid || !validation.record) {
      errors.push(
        `Bản ghi ${lesson.id} không hợp lệ: ${validation.errors.join(' | ')}`
      );
      continue;
    }

    const imported = validation.record;
    if (
      (imported.activeQuizDraft && imported.activeQuizDraft.submittedAt === null) ||
      (imported.activePracticeDraft && imported.activePracticeDraft.submittedAt === null)
    ) {
      importedUnsubmittedDraftCount += 1;
    }

    importedRecordsByKey[storageKey] = imported;
    lessonIdsMatched.push(lesson.id);

    const existing = currentRecordsByLessonId[lesson.id];
    if (!existing) {
      newAttemptCount += imported.quizAttempts.length + imported.practiceAttempts.length;
      continue;
    }

    // Compare quiz attempts
    const existingQuizById = new Map(existing.quizAttempts.map((a) => [a.attemptId, a]));
    for (const impAttempt of imported.quizAttempts) {
      const cur = existingQuizById.get(impAttempt.attemptId);
      if (!cur) {
        newAttemptCount += 1;
      } else if (stableStringify(cur) === stableStringify(impAttempt)) {
        deduplicatedAttemptCount += 1;
      } else {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'attempt_id_mismatch',
          attemptId: impAttempt.attemptId,
          summary: `Trùng attemptId trắc nghiệm "${impAttempt.attemptId}" nhưng nội dung khác nhau (hiện tại ${cur.score}/${cur.maxScore} vs tệp nhập ${impAttempt.score}/${impAttempt.maxScore}).`,
        });
      }
    }

    // Compare practice attempts
    const existingPracticeById = new Map(existing.practiceAttempts.map((a) => [a.attemptId, a]));
    for (const impAttempt of imported.practiceAttempts) {
      const cur = existingPracticeById.get(impAttempt.attemptId);
      if (!cur) {
        newAttemptCount += 1;
      } else if (stableStringify(cur) === stableStringify(impAttempt)) {
        deduplicatedAttemptCount += 1;
      } else {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'attempt_id_mismatch',
          attemptId: impAttempt.attemptId,
          summary: `Trùng attemptId thực hành "${impAttempt.attemptId}" nhưng nội dung khác nhau (hiện tại ${cur.rubricScore}/${cur.rubricMax} vs tệp nhập ${impAttempt.rubricScore}/${impAttempt.rubricMax}).`,
        });
      }
    }

    // Check firstStudyLocalDate conflict
    if (
      existing.firstStudyLocalDate &&
      imported.firstStudyLocalDate &&
      existing.firstStudyLocalDate !== imported.firstStudyLocalDate
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'first_study_date_mismatch',
        summary: `Ngày bắt đầu học (${lesson.id}) khác nhau: hiện tại ${existing.firstStudyLocalDate} vs tệp nhập ${imported.firstStudyLocalDate}.`,
      });
    }

    // Check flashcard rating conflicts
    for (const [cardId, impRating] of Object.entries(imported.flashcardRatings)) {
      const curRating = existing.flashcardRatings[cardId];
      if (curRating && curRating !== impRating) {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'flashcard_mismatch',
          summary: `Thẻ ${cardId} có đánh giá khác nhau: hiện tại "${curRating}" vs tệp nhập "${impRating}".`,
        });
      }
    }
  }

  if (importedUnsubmittedDraftCount > 1) {
    errors.push(
      'Tệp tiến độ chứa nhiều hơn một lượt nháp chưa nộp trong cùng hồ sơ — vi phạm ràng buộc hệ thống.'
    );
  }

  if (errors.length === 0 && lessonIdsMatched.length === 0) {
    errors.push('Không có bản ghi nào trong tệp khớp với các bài học đang có trong ứng dụng.');
  }

  return {
    valid: errors.length === 0,
    blockedByActiveAttempt: false,
    errors,
    warnings,
    importedRecordsByKey,
    lessonIdsMatched,
    deduplicatedAttemptCount,
    newAttemptCount,
    conflicts,
  };
}

function mergeQuizAttempts(
  existing: CompletedQuizAttempt[],
  imported: CompletedQuizAttempt[],
  strategy: ConflictResolutionStrategy
): CompletedQuizAttempt[] {
  const byId = new Map<string, CompletedQuizAttempt>();
  for (const a of existing) byId.set(a.attemptId, a);
  for (const a of imported) {
    const cur = byId.get(a.attemptId);
    if (!cur) {
      byId.set(a.attemptId, a);
    } else if (strategy === 'use_imported') {
      byId.set(a.attemptId, a);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.finalizedAt.localeCompare(b.finalizedAt));
}

function mergePracticeAttempts(
  existing: CompletedPracticeAttempt[],
  imported: CompletedPracticeAttempt[],
  strategy: ConflictResolutionStrategy
): CompletedPracticeAttempt[] {
  const byId = new Map<string, CompletedPracticeAttempt>();
  for (const a of existing) byId.set(a.attemptId, a);
  for (const a of imported) {
    const cur = byId.get(a.attemptId);
    if (!cur) {
      byId.set(a.attemptId, a);
    } else if (strategy === 'use_imported') {
      byId.set(a.attemptId, a);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.finalizedAt.localeCompare(b.finalizedAt));
}

function mergeMilestones(
  existing: MilestoneRecord[],
  imported: MilestoneRecord[],
  validQuizIds: Set<string>,
  strategy: ConflictResolutionStrategy
): MilestoneRecord[] {
  const baseOrder = existing.length >= imported.length ? existing : imported;
  const exByPhase = new Map(existing.map((m) => [m.phase, m]));
  const impByPhase = new Map(imported.map((m) => [m.phase, m]));
  const globalAssigned = new Set<string>();

  return baseOrder.map((template) => {
    const ex = exByPhase.get(template.phase);
    const imp = impByPhase.get(template.phase);
    const primary = strategy === 'use_imported' ? (imp ?? ex ?? template) : (ex ?? imp ?? template);
    const secondary = strategy === 'use_imported' ? ex : imp;

    const mergedIds: string[] = [];
    for (const id of [...(primary.attemptIds ?? []), ...(secondary?.attemptIds ?? [])]) {
      if (validQuizIds.has(id) && !mergedIds.includes(id) && !globalAssigned.has(id)) {
        mergedIds.push(id);
        globalAssigned.add(id);
      }
    }

    return {
      phase: template.phase,
      dayOffset: primary.dayOffset ?? secondary?.dayOffset ?? null,
      scheduledDate: primary.scheduledDate ?? secondary?.scheduledDate ?? null,
      actualDate: primary.actualDate ?? secondary?.actualDate ?? null,
      attemptIds: mergedIds,
      skipped: primary.skipped,
      missed: primary.missed,
    };
  });
}

/**
 * Applies a previously analyzed & validated progress import using the user's explicit
 * conflict resolution strategy. Never silently overwrites conflicts.
 */
export function applyProgressImport(
  analysis: ProgressImportAnalysis,
  strategy: ConflictResolutionStrategy,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>
): Record<string, GuidedStudyRecord> {
  if (!analysis.valid) return currentRecordsByLessonId;

  const nextRecords: Record<string, GuidedStudyRecord> = { ...currentRecordsByLessonId };

  for (const imported of Object.values(analysis.importedRecordsByKey)) {
    const existing = currentRecordsByLessonId[imported.lessonId];
    if (!existing) {
      nextRecords[imported.lessonId] = imported;
      continue;
    }

    const mergedQuiz = mergeQuizAttempts(existing.quizAttempts, imported.quizAttempts, strategy);
    const mergedPractice = mergePracticeAttempts(
      existing.practiceAttempts,
      imported.practiceAttempts,
      strategy
    );
    const validQuizIds = new Set(mergedQuiz.map((a) => a.attemptId));

    const mergedReadSections = Array.from(
      new Set([...existing.readSectionIds, ...imported.readSectionIds])
    );

    const mergedFlashcards =
      strategy === 'use_imported'
        ? { ...existing.flashcardRatings, ...imported.flashcardRatings }
        : { ...imported.flashcardRatings, ...existing.flashcardRatings };

    const firstStudyLocalDate =
      strategy === 'use_imported'
        ? (imported.firstStudyLocalDate ?? existing.firstStudyLocalDate)
        : (existing.firstStudyLocalDate ?? imported.firstStudyLocalDate);

    const mergedMilestones = mergeMilestones(
      existing.milestones,
      imported.milestones,
      validQuizIds,
      strategy
    );

    nextRecords[imported.lessonId] = {
      ...existing,
      readSectionIds: mergedReadSections,
      videoMarkedWatched: existing.videoMarkedWatched || imported.videoMarkedWatched,
      lastTab: strategy === 'use_imported' ? imported.lastTab : existing.lastTab,
      flashcardRatings: mergedFlashcards,
      firstStudyLocalDate,
      milestones: mergedMilestones,
      activeQuizDraft:
        strategy === 'use_imported'
          ? (imported.activeQuizDraft ?? existing.activeQuizDraft)
          : (existing.activeQuizDraft ?? imported.activeQuizDraft),
      activePracticeDraft:
        strategy === 'use_imported'
          ? (imported.activePracticeDraft ?? existing.activePracticeDraft)
          : (existing.activePracticeDraft ?? imported.activePracticeDraft),
      quizAttempts: mergedQuiz,
      practiceAttempts: mergedPractice,
      updatedAt: new Date().toISOString(),
    };
  }

  return nextRecords;
}
