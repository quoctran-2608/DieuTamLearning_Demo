import type { LessonPackage } from '../content/types';
import {
  evaluatePracticeAttempt,
  formatVndToMillionsInput,
  type CompletedPracticeAttempt,
  type PracticeDraft,
} from '../domain/practice';
import {
  evaluateQuizAttempt,
  type CompletedQuizAttempt,
  type QuizDraft,
} from '../domain/quiz';
import {
  addLocalCalendarDays,
  compareLocalDates,
  computeMilestoneAchievedDate,
  createInitialMilestones,
  getExpectedDayOffset,
  scheduleMilestonesFromStartDate,
  type MilestoneRecord,
} from '../domain/review';
import {
  buildLessonStorageKey,
  listAllOtherContentVersionKeysForLessons,
  type CorruptRecordEntry,
  type GuidedStudyRecord,
} from './localStore';
import { validateGuidedStudyRecord } from './progressValidator';

export const PROGRESS_BUNDLE_SCHEMA = 'dtlearning-progress-v1';
export const PROGRESS_EXPORT_SCOPE = 'active_content_versions_only';

export interface ProgressExportBundle {
  bundleSchema: typeof PROGRESS_BUNDLE_SCHEMA;
  /** Explicitly states export covers ONLY active contentVersions of loaded lessons, NOT full multi-version backup */
  scope: typeof PROGRESS_EXPORT_SCOPE;
  exportedAt: string;
  profile: string;
  activeVersions: Record<string, string>;
  /** Other/older contentVersion keys left untouched in browser storage (not included in this active-version export) */
  skippedOtherVersionKeys: string[];
  records: Record<string, GuidedStudyRecord>;
  /** Included optionally for diagnostics when localStorage contained corrupt data */
  corruptSnapshots?: Record<string, CorruptRecordEntry>;
}

export interface SkippedOtherVersionRecord {
  storageKey: string;
  lessonId: string;
  importedContentVersion: string;
  activeContentVersion: string;
}

export interface ProgressImportConflict {
  storageKey: string;
  lessonId: string;
  kind:
    | 'attempt_id_mismatch'
    | 'assisted_mismatch'
    | 'draft_vs_completed_collision'
    | 'first_study_date_mismatch'
    | 'milestone_mismatch'
    | 'flashcard_mismatch'
    | 'multiple_drafts_conflict';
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
  skippedOtherVersionRecords: SkippedOtherVersionRecord[];
  deduplicatedAttemptCount: number;
  newAttemptCount: number;
  conflicts: ProgressImportConflict[];
}

export type ConflictResolutionStrategy = 'keep_existing' | 'use_imported';

export interface ProgressMergeValidationResult {
  valid: boolean;
  applied: boolean;
  errors: string[];
  warnings: string[];
  mergedRecordsByLessonId: Record<string, GuidedStudyRecord>;
}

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

function parseStorageKeyMeta(
  storageKey: string
): { profile: string; courseId: string; lessonId: string; contentVersion: string } | null {
  const match = /^dtlearning:v1:([^:]+):([^:]+):([^:]+):(.+)$/.exec(storageKey);
  if (!match) return null;
  return {
    profile: match[1],
    courseId: match[2],
    lessonId: match[3],
    contentVersion: match[4],
  };
}

function recomputeQuizAttemptWithAssisted(
  lesson: LessonPackage | undefined,
  attempt: CompletedQuizAttempt,
  assisted: boolean
): CompletedQuizAttempt {
  if (!lesson) {
    return {
      ...attempt,
      assisted,
      passedIndependent: assisted ? false : attempt.passedIndependent,
    };
  }
  const ev = evaluateQuizAttempt(
    lesson.quiz,
    lesson.review,
    attempt.responses,
    attempt.selfChecks,
    assisted
  );
  return {
    ...attempt,
    assisted,
    score: ev.score,
    maxScore: ev.maxScore,
    hasCriticalError: ev.hasCriticalError,
    passedIndependent: ev.passedIndependent,
  };
}

function recomputePracticeAttemptWithAssisted(
  lesson: LessonPackage | undefined,
  attempt: CompletedPracticeAttempt,
  assisted: boolean
): CompletedPracticeAttempt {
  if (!lesson) {
    return {
      ...attempt,
      assisted,
      passedIndependent: assisted ? false : attempt.passedIndependent,
    };
  }
  const practiceCase = lesson.cases.find((c) => c.mode === 'practice' && c.id === attempt.caseId);
  if (!practiceCase) {
    return {
      ...attempt,
      assisted,
      passedIndependent: assisted ? false : attempt.passedIndependent,
    };
  }
  const ev = evaluatePracticeAttempt(practiceCase, lesson.review, {
    attemptId: attempt.attemptId,
    caseId: attempt.caseId,
    startedAt: attempt.startedAt,
    assisted,
    selectedRowIds: attempt.selectedRowIds,
    baseDebtMillionsInput: formatVndToMillionsInput(attempt.baseDebtVnd),
    exclusionReasonText: attempt.exclusionReasonText,
    threeGatesText: attempt.threeGatesText,
    variantDebtMillionsInput: formatVndToMillionsInput(attempt.variantDebtVnd),
    variantReasonText: attempt.variantReasonText,
    submittedAt: attempt.submittedAt,
    rubricConfirmed: attempt.rubricConfirmed,
  });
  return {
    ...attempt,
    assisted,
    rubricScore: ev.rubricScore,
    rubricMax: ev.rubricMax,
    hasCriticalError: ev.hasCriticalError,
    passedIndependent: ev.passedIndependent,
  };
}

function countUnsubmittedDrafts(recordsByLessonId: Record<string, GuidedStudyRecord>): number {
  let count = 0;
  for (const record of Object.values(recordsByLessonId)) {
    if (record.activeQuizDraft && record.activeQuizDraft.submittedAt === null) {
      count += 1;
    }
    if (record.activePracticeDraft && record.activePracticeDraft.submittedAt === null) {
      count += 1;
    }
  }
  return count;
}

/**
 * Exports ONLY active contentVersion progress records for loaded lessons of the active profile.
 * Works even when localStorage is blocked or full.
 * Does NOT claim full multi-version backup — explicitly lists skipped older/other version keys.
 */
export function exportProgressBundle(
  profile: string,
  recordsByLessonId: Record<string, GuidedStudyRecord>,
  lessons: Record<string, LessonPackage>,
  corruptByLessonId?: Record<string, CorruptRecordEntry>
): string {
  const records: Record<string, GuidedStudyRecord> = {};
  const activeVersions: Record<string, string> = {};

  for (const [lessonId, record] of Object.entries(recordsByLessonId)) {
    const lesson = lessons[lessonId];
    if (!lesson) continue;
    const key = buildLessonStorageKey(lesson, profile);
    records[key] = record;
    activeVersions[lessonId] = lesson.contentVersion;
  }

  const skippedOtherVersionKeys = listAllOtherContentVersionKeysForLessons(lessons, profile);

  const bundle: ProgressExportBundle = {
    bundleSchema: PROGRESS_BUNDLE_SCHEMA,
    scope: PROGRESS_EXPORT_SCOPE,
    exportedAt: new Date().toISOString(),
    profile,
    activeVersions,
    skippedOtherVersionKeys,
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
 * - Scoped strictly to active contentVersion of loaded lessons; warns & skips other versions untouched.
 * - Recomputes every quiz & practice score via strict validateGuidedStudyRecord (never trusts scores).
 * - Surfaces ALL conflicts: attemptId mismatch, assisted true/false mismatch, draft-vs-completed collision,
 *   firstStudyLocalDate mismatch, milestone schedule/skip/miss mismatch, flashcard mismatch, multi-draft risk.
 */
export function analyzeProgressImport(
  jsonText: string,
  expectedProfile: string,
  lessons: Record<string, LessonPackage>,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>,
  hasActiveUnsubmittedDraft: boolean
): ProgressImportAnalysis {
  const emptyFail = (
    errors: string[],
    blockedByActiveAttempt = false
  ): ProgressImportAnalysis => ({
    valid: false,
    blockedByActiveAttempt,
    errors,
    warnings: [],
    importedRecordsByKey: {},
    lessonIdsMatched: [],
    skippedOtherVersionRecords: [],
    deduplicatedAttemptCount: 0,
    newAttemptCount: 0,
    conflicts: [],
  });

  if (hasActiveUnsubmittedDraft) {
    return emptyFail(
      [
        'Không thể nhập tệp tiến độ khi đang có lượt trắc nghiệm hoặc thực hành chưa nộp. Hãy hoàn tất hoặc đặt lại lượt đang làm trước.',
      ],
      true
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return emptyFail([
      err instanceof Error
        ? `Tệp tiến độ bị lỗi cú pháp JSON: ${err.message}`
        : 'Tệp tiến độ không phải JSON hợp lệ.',
    ]);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return emptyFail(['Tệp tiến độ phải là đối tượng JSON hợp lệ.']);
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.bundleSchema !== PROGRESS_BUNDLE_SCHEMA) {
    return emptyFail([
      `Định dạng tệp tiến độ không khớp (${String(obj.bundleSchema)} !== ${PROGRESS_BUNDLE_SCHEMA}).`,
    ]);
  }

  if (obj.profile !== expectedProfile) {
    return emptyFail([
      `Hồ sơ trong tệp tiến độ (${String(obj.profile)}) không khớp hồ sơ hiện tại (${expectedProfile}).`,
    ]);
  }

  if (!obj.records || typeof obj.records !== 'object' || Array.isArray(obj.records)) {
    return emptyFail(['Trường records trong tệp tiến độ không hợp lệ.']);
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const importedRecordsByKey: Record<string, GuidedStudyRecord> = {};
  const lessonIdsMatched: string[] = [];
  const skippedOtherVersionRecords: SkippedOtherVersionRecord[] = [];
  const conflicts: ProgressImportConflict[] = [];
  let deduplicatedAttemptCount = 0;
  let newAttemptCount = 0;

  const lessonByStorageKey = new Map<string, LessonPackage>();
  for (const lesson of Object.values(lessons)) {
    lessonByStorageKey.set(buildLessonStorageKey(lesson, expectedProfile), lesson);
  }

  const rawEntries = Object.entries(obj.records as Record<string, unknown>);
  if (rawEntries.length === 0) {
    errors.push('Tệp tiến độ không chứa bản ghi bài học nào.');
  }

  let importedUnsubmittedDraftCount = 0;

  for (const [storageKey, rawRecord] of rawEntries) {
    const lesson = lessonByStorageKey.get(storageKey);
    if (!lesson) {
      const meta = parseStorageKeyMeta(storageKey);
      const activeSameLesson = meta ? lessons[meta.lessonId] : undefined;
      if (meta && activeSameLesson && activeSameLesson.contentVersion !== meta.contentVersion) {
        skippedOtherVersionRecords.push({
          storageKey,
          lessonId: meta.lessonId,
          importedContentVersion: meta.contentVersion,
          activeContentVersion: activeSameLesson.contentVersion,
        });
        warnings.push(
          `Bỏ qua bản ghi ${meta.lessonId} phiên bản nội dung v${meta.contentVersion} (ứng dụng đang dùng v${activeSameLesson.contentVersion}). Nhập tiến độ chỉ áp dụng cho contentVersion đang hoạt động và không cộng điểm phiên bản cũ vào phiên bản mới.`
        );
      } else {
        warnings.push(
          `Bỏ qua bản ghi "${storageKey}" vì bài học hoặc phiên bản nội dung không khớp với kho đang hoạt động.`
        );
      }
      continue;
    }

    // Strict validation (allowLegacyEarlyMigration: false) — never trust scores or early/invalid dates in imported files
    const validation = validateGuidedStudyRecord(rawRecord, lesson, expectedProfile, {
      allowLegacyEarlyMigration: false,
    });
    if (!validation.valid || !validation.record) {
      errors.push(`Bản ghi ${lesson.id} không hợp lệ: ${validation.errors.join(' | ')}`);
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

    const existingQuizById = new Map(existing.quizAttempts.map((a) => [a.attemptId, a]));
    const importedQuizById = new Map(imported.quizAttempts.map((a) => [a.attemptId, a]));
    const existingPracticeById = new Map(existing.practiceAttempts.map((a) => [a.attemptId, a]));
    const importedPracticeById = new Map(imported.practiceAttempts.map((a) => [a.attemptId, a]));

    // Cross-type attemptId collision checks (quiz vs practice)
    for (const impQuiz of imported.quizAttempts) {
      if (existingPracticeById.has(impQuiz.attemptId)) {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'attempt_id_mismatch',
          attemptId: impQuiz.attemptId,
          summary: `attemptId "${impQuiz.attemptId}" trong tệp nhập (Trắc nghiệm) trùng với lượt Thực hành hiện tại.`,
        });
      }
    }
    for (const impPrac of imported.practiceAttempts) {
      if (existingQuizById.has(impPrac.attemptId)) {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'attempt_id_mismatch',
          attemptId: impPrac.attemptId,
          summary: `attemptId "${impPrac.attemptId}" trong tệp nhập (Thực hành) trùng với lượt Trắc nghiệm hiện tại.`,
        });
      }
    }

    // Compare quiz attempts (explicitly surfacing assisted=true vs false conflicts!)
    for (const impAttempt of imported.quizAttempts) {
      const cur = existingQuizById.get(impAttempt.attemptId);
      if (!cur) {
        newAttemptCount += 1;
      } else if (stableStringify(cur) === stableStringify(impAttempt)) {
        deduplicatedAttemptCount += 1;
      } else {
        if (cur.assisted !== impAttempt.assisted) {
          conflicts.push({
            storageKey,
            lessonId: lesson.id,
            kind: 'assisted_mismatch',
            attemptId: impAttempt.attemptId,
            summary: `Trùng attemptId trắc nghiệm "${impAttempt.attemptId}" khác trạng thái trợ giúp (hiện tại assisted=${String(cur.assisted)} vs tệp nhập assisted=${String(impAttempt.assisted)}). Khi gộp sẽ luôn giữ assisted=true và tính lại đạt độc lập.`,
          });
        } else {
          conflicts.push({
            storageKey,
            lessonId: lesson.id,
            kind: 'attempt_id_mismatch',
            attemptId: impAttempt.attemptId,
            summary: `Trùng attemptId trắc nghiệm "${impAttempt.attemptId}" nhưng nội dung/mốc khác nhau (hiện tại ${cur.phase} ${cur.score}/${cur.maxScore} vs tệp nhập ${impAttempt.phase} ${impAttempt.score}/${impAttempt.maxScore}).`,
          });
        }
      }
    }

    // Compare practice attempts
    for (const impAttempt of imported.practiceAttempts) {
      const cur = existingPracticeById.get(impAttempt.attemptId);
      if (!cur) {
        newAttemptCount += 1;
      } else if (stableStringify(cur) === stableStringify(impAttempt)) {
        deduplicatedAttemptCount += 1;
      } else {
        if (cur.assisted !== impAttempt.assisted) {
          conflicts.push({
            storageKey,
            lessonId: lesson.id,
            kind: 'assisted_mismatch',
            attemptId: impAttempt.attemptId,
            summary: `Trùng attemptId thực hành "${impAttempt.attemptId}" khác trạng thái trợ giúp (hiện tại assisted=${String(cur.assisted)} vs tệp nhập assisted=${String(impAttempt.assisted)}). Khi gộp sẽ luôn giữ assisted=true và tính lại đạt độc lập.`,
          });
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
    }

    // Draft vs completed attemptId collision checks (both directions)
    if (
      imported.activeQuizDraft &&
      (existingQuizById.has(imported.activeQuizDraft.attemptId) ||
        existingPracticeById.has(imported.activeQuizDraft.attemptId))
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'draft_vs_completed_collision',
        attemptId: imported.activeQuizDraft.attemptId,
        summary: `Bản nháp trắc nghiệm "${imported.activeQuizDraft.attemptId}" trong tệp nhập trùng với lượt đã chốt hiện tại. Khi gộp sẽ giữ lượt đã chốt (và bảo toàn assisted=true nếu nháp từng có trợ giúp).`,
      });
    }
    if (
      existing.activeQuizDraft &&
      (importedQuizById.has(existing.activeQuizDraft.attemptId) ||
        importedPracticeById.has(existing.activeQuizDraft.attemptId))
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'draft_vs_completed_collision',
        attemptId: existing.activeQuizDraft.attemptId,
        summary: `Bản nháp trắc nghiệm hiện tại "${existing.activeQuizDraft.attemptId}" trùng với lượt đã chốt trong tệp nhập.`,
      });
    }
    if (
      imported.activePracticeDraft &&
      (existingPracticeById.has(imported.activePracticeDraft.attemptId) ||
        existingQuizById.has(imported.activePracticeDraft.attemptId))
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'draft_vs_completed_collision',
        attemptId: imported.activePracticeDraft.attemptId,
        summary: `Bản nháp thực hành "${imported.activePracticeDraft.attemptId}" trong tệp nhập trùng với lượt đã chốt hiện tại.`,
      });
    }
    if (
      existing.activePracticeDraft &&
      (importedPracticeById.has(existing.activePracticeDraft.attemptId) ||
        importedQuizById.has(existing.activePracticeDraft.attemptId))
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'draft_vs_completed_collision',
        attemptId: existing.activePracticeDraft.attemptId,
        summary: `Bản nháp thực hành hiện tại "${existing.activePracticeDraft.attemptId}" trùng với lượt đã chốt trong tệp nhập.`,
      });
    }

    // Multi-draft conflict check when existing has a draft (e.g. submitted waiting self-check or unsubmitted) & imported also has one
    if (
      (existing.activeQuizDraft && imported.activePracticeDraft) ||
      (existing.activePracticeDraft && imported.activeQuizDraft)
    ) {
      conflicts.push({
        storageKey,
        lessonId: lesson.id,
        kind: 'multiple_drafts_conflict',
        summary: `Xung đột bản nháp trên ${lesson.id}: gộp trực tiếp có thể tạo đồng thời cả nháp Trắc nghiệm và nháp Thực hành.`,
      });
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

    // Check milestone schedule / skipped / missed conflicts
    const existingMByPhase = new Map(existing.milestones.map((m) => [m.phase, m]));
    for (const impM of imported.milestones) {
      const curM = existingMByPhase.get(impM.phase);
      if (!curM) continue;
      if (
        curM.skipped !== impM.skipped ||
        curM.missed !== impM.missed ||
        (curM.scheduledDate && impM.scheduledDate && curM.scheduledDate !== impM.scheduledDate)
      ) {
        conflicts.push({
          storageKey,
          lessonId: lesson.id,
          kind: 'milestone_mismatch',
          summary: `Mốc ${impM.phase} (${lesson.id}) khác lịch/trạng thái: hiện tại (lịch ${curM.scheduledDate ?? 'chưa chốt'}, bỏ qua=${String(curM.skipped)}, bỏ lỡ=${String(curM.missed)}) vs tệp nhập (lịch ${impM.scheduledDate ?? 'chưa chốt'}, bỏ qua=${String(impM.skipped)}, bỏ lỡ=${String(impM.missed)}).`,
        });
      }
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
    if (skippedOtherVersionRecords.length > 0) {
      errors.push(
        `Không có bản ghi nào khớp phiên bản nội dung đang hoạt động (đã bỏ qua ${skippedOtherVersionRecords.length} bản ghi thuộc contentVersion khác).`
      );
    } else {
      errors.push('Không có bản ghi nào trong tệp khớp với các bài học đang có trong ứng dụng.');
    }
  }

  return {
    valid: errors.length === 0,
    blockedByActiveAttempt: false,
    errors,
    warnings,
    importedRecordsByKey,
    lessonIdsMatched,
    skippedOtherVersionRecords,
    deduplicatedAttemptCount,
    newAttemptCount,
    conflicts,
  };
}

function mergeQuizAttempts(
  lesson: LessonPackage | undefined,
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
    } else {
      // NEVER downgrade assisted=true to assisted=false for the same attemptId!
      const harmonizedAssisted = cur.assisted || a.assisted;
      const chosen = strategy === 'use_imported' ? a : cur;
      byId.set(
        a.attemptId,
        harmonizedAssisted !== chosen.assisted
          ? recomputeQuizAttemptWithAssisted(lesson, chosen, harmonizedAssisted)
          : chosen
      );
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.finalizedAt.localeCompare(b.finalizedAt));
}

function mergePracticeAttempts(
  lesson: LessonPackage | undefined,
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
    } else {
      // NEVER downgrade assisted=true to assisted=false for the same attemptId!
      const harmonizedAssisted = cur.assisted || a.assisted;
      const chosen = strategy === 'use_imported' ? a : cur;
      byId.set(
        a.attemptId,
        harmonizedAssisted !== chosen.assisted
          ? recomputePracticeAttemptWithAssisted(lesson, chosen, harmonizedAssisted)
          : chosen
      );
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.finalizedAt.localeCompare(b.finalizedAt));
}

function resolveDraftAgainstCompletedQuiz(
  lesson: LessonPackage | undefined,
  draft: QuizDraft | null,
  completedQuiz: CompletedQuizAttempt[],
  completedPractice: CompletedPracticeAttempt[],
  warnings: string[]
): { draft: QuizDraft | null; quizAttempts: CompletedQuizAttempt[] } {
  if (!draft) return { draft: null, quizAttempts: completedQuiz };

  // Collision with completed practice attempt -> drop stale draft cleanly
  if (completedPractice.some((p) => p.attemptId === draft.attemptId)) {
    warnings.push(
      `Đã loại bỏ bản nháp trắc nghiệm "${draft.attemptId}" vì trùng attemptId với lượt thực hành đã chốt.`
    );
    return { draft: null, quizAttempts: completedQuiz };
  }

  const matchedIdx = completedQuiz.findIndex((a) => a.attemptId === draft.attemptId);
  if (matchedIdx === -1) {
    return { draft, quizAttempts: completedQuiz };
  }

  // Same attemptId already completed: drop stale draft AND propagate assisted=true if draft was assisted!
  const matched = completedQuiz[matchedIdx];
  const nextQuiz = [...completedQuiz];
  if (draft.assisted && !matched.assisted) {
    nextQuiz[matchedIdx] = recomputeQuizAttemptWithAssisted(lesson, matched, true);
    warnings.push(
      `Lượt "${draft.attemptId}" có bản nháp ở trạng thái assisted=true trùng với lượt đã chốt; đã bảo toàn assisted=true và tính lại đạt độc lập.`
    );
  } else {
    warnings.push(
      `Đã loại bỏ bản nháp trắc nghiệm "${draft.attemptId}" vì lượt này đã được chốt trong lịch sử.`
    );
  }
  return { draft: null, quizAttempts: nextQuiz };
}

function resolveDraftAgainstCompletedPractice(
  lesson: LessonPackage | undefined,
  draft: PracticeDraft | null,
  completedPractice: CompletedPracticeAttempt[],
  completedQuiz: CompletedQuizAttempt[],
  warnings: string[]
): { draft: PracticeDraft | null; practiceAttempts: CompletedPracticeAttempt[] } {
  if (!draft) return { draft: null, practiceAttempts: completedPractice };

  if (completedQuiz.some((q) => q.attemptId === draft.attemptId)) {
    warnings.push(
      `Đã loại bỏ bản nháp thực hành "${draft.attemptId}" vì trùng attemptId với lượt trắc nghiệm đã chốt.`
    );
    return { draft: null, practiceAttempts: completedPractice };
  }

  const matchedIdx = completedPractice.findIndex((a) => a.attemptId === draft.attemptId);
  if (matchedIdx === -1) {
    return { draft, practiceAttempts: completedPractice };
  }

  const matched = completedPractice[matchedIdx];
  const nextPractice = [...completedPractice];
  if (draft.assisted && !matched.assisted) {
    nextPractice[matchedIdx] = recomputePracticeAttemptWithAssisted(lesson, matched, true);
    warnings.push(
      `Lượt thực hành "${draft.attemptId}" có bản nháp assisted=true trùng với lượt đã chốt; đã bảo toàn assisted=true và tính lại đạt độc lập.`
    );
  } else {
    warnings.push(
      `Đã loại bỏ bản nháp thực hành "${draft.attemptId}" vì lượt này đã được chốt trong lịch sử.`
    );
  }
  return { draft: null, practiceAttempts: nextPractice };
}

function buildMergedRecord(
  existing: GuidedStudyRecord,
  imported: GuidedStudyRecord,
  strategy: ConflictResolutionStrategy,
  lesson: LessonPackage | undefined,
  mergeErrors: string[],
  mergeWarnings: string[]
): GuidedStudyRecord {
  let mergedQuiz = mergeQuizAttempts(lesson, existing.quizAttempts, imported.quizAttempts, strategy);
  let mergedPractice = mergePracticeAttempts(
    lesson,
    existing.practiceAttempts,
    imported.practiceAttempts,
    strategy
  );

  // Check cross-array attemptId collisions (quiz vs practice)
  const quizIds = new Set(mergedQuiz.map((a) => a.attemptId));
  for (const p of mergedPractice) {
    if (quizIds.has(p.attemptId)) {
      mergeErrors.push(
        `Không thể gộp bài ${imported.lessonId}: attemptId "${p.attemptId}" tồn tại đồng thời ở cả Trắc nghiệm và Thực hành.`
      );
    }
  }

  // Pick drafts according to strategy (harmonizing assisted=true if same draft attemptId exists on both sides)
  let candidateQuizDraft: QuizDraft | null =
    strategy === 'use_imported'
      ? (imported.activeQuizDraft ?? existing.activeQuizDraft)
      : (existing.activeQuizDraft ?? imported.activeQuizDraft);
  if (
    existing.activeQuizDraft &&
    imported.activeQuizDraft &&
    existing.activeQuizDraft.attemptId === imported.activeQuizDraft.attemptId &&
    candidateQuizDraft
  ) {
    candidateQuizDraft = {
      ...candidateQuizDraft,
      assisted: existing.activeQuizDraft.assisted || imported.activeQuizDraft.assisted,
    };
  }

  let candidatePracticeDraft: PracticeDraft | null =
    strategy === 'use_imported'
      ? (imported.activePracticeDraft ?? existing.activePracticeDraft)
      : (existing.activePracticeDraft ?? imported.activePracticeDraft);
  if (
    existing.activePracticeDraft &&
    imported.activePracticeDraft &&
    existing.activePracticeDraft.attemptId === imported.activePracticeDraft.attemptId &&
    candidatePracticeDraft
  ) {
    candidatePracticeDraft = {
      ...candidatePracticeDraft,
      assisted: existing.activePracticeDraft.assisted || imported.activePracticeDraft.assisted,
    };
  }

  // Resolve draft-vs-completed collisions BEFORE milestone recomputation
  const quizDraftRes = resolveDraftAgainstCompletedQuiz(
    lesson,
    candidateQuizDraft,
    mergedQuiz,
    mergedPractice,
    mergeWarnings
  );
  candidateQuizDraft = quizDraftRes.draft;
  mergedQuiz = quizDraftRes.quizAttempts;

  const pracDraftRes = resolveDraftAgainstCompletedPractice(
    lesson,
    candidatePracticeDraft,
    mergedPractice,
    mergedQuiz,
    mergeWarnings
  );
  candidatePracticeDraft = pracDraftRes.draft;
  mergedPractice = pracDraftRes.practiceAttempts;

  const firstStudyLocalDate =
    strategy === 'use_imported'
      ? (imported.firstStudyLocalDate ?? existing.firstStudyLocalDate)
      : (existing.firstStudyLocalDate ?? imported.firstStudyLocalDate);

  // Verify every scheduled attempt in mergedQuiz is timeline-compatible with chosen firstStudyLocalDate
  if (lesson) {
    for (const attempt of mergedQuiz) {
      if (attempt.phase === 'extra' || attempt.phase === 'T0') continue;
      if (firstStudyLocalDate === null) {
        mergeErrors.push(
          `Không thể gộp bài ${lesson.id}: có lượt mốc ${attempt.phase} (${attempt.attemptId}) nhưng không có ngày bắt đầu học.`
        );
        continue;
      }
      const offset = getExpectedDayOffset(lesson, attempt.phase);
      if (offset === null) {
        mergeErrors.push(
          `Không thể gộp bài ${lesson.id}: mốc ${attempt.phase} của lượt ${attempt.attemptId} không tồn tại trong cấu hình ôn tập.`
        );
        continue;
      }
      const expectedScheduled = addLocalCalendarDays(firstStudyLocalDate, offset);
      if (compareLocalDates(attempt.finalizedLocalDate, expectedScheduled) < 0) {
        mergeErrors.push(
          `Xung đột lịch ôn không thể gộp (${lesson.id}): lượt ${attempt.attemptId} thuộc mốc ${attempt.phase} hoàn tất ngày ${attempt.finalizedLocalDate}, sớm hơn ngày mở dự kiến ${expectedScheduled} tính từ ngày bắt đầu ${firstStudyLocalDate}.`
        );
      }
    }
  }

  // Rebuild milestones cleanly from chosen firstStudyLocalDate + valid phase-matched attempts
  const quizById = new Map(mergedQuiz.map((a) => [a.attemptId, a]));
  const baseMilestones = lesson
    ? firstStudyLocalDate
      ? scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), firstStudyLocalDate)
      : createInitialMilestones(lesson)
    : existing.milestones.length >= imported.milestones.length
    ? existing.milestones
    : imported.milestones;

  const exByPhase = new Map(existing.milestones.map((m) => [m.phase, m]));
  const impByPhase = new Map(imported.milestones.map((m) => [m.phase, m]));
  const globalAssigned = new Set<string>();

  const mergedMilestones: MilestoneRecord[] = baseMilestones.map((template) => {
    const ex = exByPhase.get(template.phase);
    const imp = impByPhase.get(template.phase);
    const primary = strategy === 'use_imported' ? (imp ?? ex ?? template) : (ex ?? imp ?? template);
    const secondary = strategy === 'use_imported' ? ex : imp;

    const mergedIds: string[] = [];
    for (const id of [...(primary.attemptIds ?? []), ...(secondary?.attemptIds ?? [])]) {
      const attempt = quizById.get(id);
      if (!attempt) continue;
      if (attempt.phase !== template.phase) continue;
      if (
        template.phase !== 'T0' &&
        template.scheduledDate &&
        compareLocalDates(attempt.finalizedLocalDate, template.scheduledDate) < 0
      ) {
        continue;
      }
      if (!mergedIds.includes(id) && !globalAssigned.has(id)) {
        mergedIds.push(id);
        globalAssigned.add(id);
      }
    }

    // Also link any newly merged attempt whose phase matches this milestone and isn't linked yet
    for (const attempt of mergedQuiz) {
      if (attempt.phase !== template.phase) continue;
      if (globalAssigned.has(attempt.attemptId)) continue;
      if (
        template.phase !== 'T0' &&
        (!template.scheduledDate ||
          compareLocalDates(attempt.finalizedLocalDate, template.scheduledDate) < 0)
      ) {
        continue;
      }
      mergedIds.push(attempt.attemptId);
      globalAssigned.add(attempt.attemptId);
    }

    const draftMilestone: MilestoneRecord = {
      phase: template.phase,
      dayOffset: template.dayOffset,
      scheduledDate: template.scheduledDate,
      actualDate: null,
      attemptIds: mergedIds,
      skipped: primary.skipped,
      missed: primary.missed,
    };

    return {
      ...draftMilestone,
      actualDate: computeMilestoneAchievedDate(draftMilestone, mergedQuiz),
    };
  });

  const mergedReadSections = Array.from(
    new Set([...existing.readSectionIds, ...imported.readSectionIds])
  );
  const mergedFlashcards =
    strategy === 'use_imported'
      ? { ...existing.flashcardRatings, ...imported.flashcardRatings }
      : { ...imported.flashcardRatings, ...existing.flashcardRatings };

  return {
    ...existing,
    readSectionIds: mergedReadSections,
    videoMarkedWatched: existing.videoMarkedWatched || imported.videoMarkedWatched,
    lastTab: strategy === 'use_imported' ? imported.lastTab : existing.lastTab,
    flashcardRatings: mergedFlashcards,
    firstStudyLocalDate,
    milestones: mergedMilestones,
    activeQuizDraft: candidateQuizDraft,
    activePracticeDraft: candidatePracticeDraft,
    quizAttempts: mergedQuiz,
    practiceAttempts: mergedPractice,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Previews AND strictly validates the merged result BEFORE committing anything.
 * - Runs validateGuidedStudyRecord (strict mode) on EVERY merged lesson record.
 * - Enforces <= 1 unsubmitted draft across the entire profile.
 * - Refuses safely if unmergeable, returning currentRecordsByLessonId completely untouched.
 */
export function previewAndValidateMergedImport(
  analysis: ProgressImportAnalysis,
  strategy: ConflictResolutionStrategy,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>,
  lessons: Record<string, LessonPackage>,
  expectedProfile: string
): ProgressMergeValidationResult {
  if (!analysis.valid) {
    return {
      valid: false,
      applied: false,
      errors: [...analysis.errors],
      warnings: [...analysis.warnings],
      mergedRecordsByLessonId: currentRecordsByLessonId,
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [...analysis.warnings];
  const candidateRecords: Record<string, GuidedStudyRecord> = { ...currentRecordsByLessonId };

  for (const imported of Object.values(analysis.importedRecordsByKey)) {
    const lesson = lessons[imported.lessonId];
    if (!lesson) {
      errors.push(`Không tìm thấy gói bài học ${imported.lessonId} để xác thực bản ghi sau gộp.`);
      continue;
    }

    const existing = currentRecordsByLessonId[imported.lessonId];
    const merged = existing
      ? buildMergedRecord(existing, imported, strategy, lesson, errors, warnings)
      : imported;

    // Strict post-merge validation BEFORE commit!
    const postCheck = validateGuidedStudyRecord(merged, lesson, expectedProfile, {
      allowLegacyEarlyMigration: false,
    });
    if (!postCheck.valid || !postCheck.record) {
      errors.push(
        `Bản ghi sau gộp của ${lesson.id} không vượt qua kiểm tra toàn vẹn: ${postCheck.errors.join(' | ')}`
      );
      continue;
    }

    candidateRecords[imported.lessonId] = postCheck.record;
  }

  // Enforce global single-unsubmitted-draft invariant across the ENTIRE profile after merge
  const totalUnsubmittedDrafts = countUnsubmittedDrafts(candidateRecords);
  if (totalUnsubmittedDrafts > 1) {
    errors.push(
      `Không thể gộp tiến độ: kết quả sau gộp sẽ tạo ${totalUnsubmittedDrafts} lượt nháp chưa nộp trong cùng hồ sơ (chỉ cho phép tối đa 1 lượt nháp chưa nộp).`
    );
  }

  if (errors.length > 0) {
    return {
      valid: false,
      applied: false,
      errors,
      warnings,
      mergedRecordsByLessonId: currentRecordsByLessonId,
    };
  }

  return {
    valid: true,
    applied: true,
    errors: [],
    warnings,
    mergedRecordsByLessonId: candidateRecords,
  };
}

/**
 * Validated commit entrypoint for App & SettingsView.
 * Never overwrites good records if post-merge validation fails.
 */
export function applyProgressImportValidated(
  analysis: ProgressImportAnalysis,
  strategy: ConflictResolutionStrategy,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>,
  lessons: Record<string, LessonPackage>,
  expectedProfile: string
): ProgressMergeValidationResult {
  return previewAndValidateMergedImport(
    analysis,
    strategy,
    currentRecordsByLessonId,
    lessons,
    expectedProfile
  );
}

/**
 * Compatibility wrapper preserving existing callers; runs full strict validation when `lessons` is supplied,
 * and still harmonizes assisted=true, resolves draft collisions, and blocks multi-draft results.
 */
export function applyProgressImport(
  analysis: ProgressImportAnalysis,
  strategy: ConflictResolutionStrategy,
  currentRecordsByLessonId: Record<string, GuidedStudyRecord>,
  lessons?: Record<string, LessonPackage>,
  expectedProfile?: string
): Record<string, GuidedStudyRecord> {
  if (!analysis.valid) return currentRecordsByLessonId;

  if (lessons && expectedProfile) {
    const validated = previewAndValidateMergedImport(
      analysis,
      strategy,
      currentRecordsByLessonId,
      lessons,
      expectedProfile
    );
    return validated.valid ? validated.mergedRecordsByLessonId : currentRecordsByLessonId;
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const nextRecords: Record<string, GuidedStudyRecord> = { ...currentRecordsByLessonId };

  for (const imported of Object.values(analysis.importedRecordsByKey)) {
    const existing = currentRecordsByLessonId[imported.lessonId];
    const lesson = lessons?.[imported.lessonId];
    nextRecords[imported.lessonId] = existing
      ? buildMergedRecord(existing, imported, strategy, lesson, errors, warnings)
      : imported;
  }

  if (errors.length > 0 || countUnsubmittedDrafts(nextRecords) > 1) {
    return currentRecordsByLessonId;
  }
  return nextRecords;
}
