/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  FolderOpen,
  Home,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import {
  commitImportedLessonPackage,
  computeCatalogStats,
  createInitialContentRegistry,
  getFirstAvailableLessonEntry,
  previewImportLessonPackage,
  removeImportedLessonPackage,
  type ContentRegistryState,
  type PackageImportPreview,
} from './content/catalogStore';
import type { LessonPackage, LessonTabId, ValidationResult } from './content/types';
import {
  getTodayLocalDate,
  isPhaseEligibleForDate,
  type ReviewPhase,
} from './domain/review';
import {
  evaluateRouteGuard,
  getLockedRouteForDraft,
  type ActiveDraftLock,
} from './domain/routeGuard';
import {
  DEFAULT_PROFILE,
  createEmptyGuidedRecord,
  findActiveUnsubmittedDraftAcrossProfile,
  loadAllLessonRecords,
  loadGuidedStudyRecord,
  markDraftAssistedInRecord,
  resetLessonProgressInStorage,
  saveGuidedStudyRecord,
  type CorruptRecordEntry,
  type GuidedStudyRecord,
} from './storage/localStore';
import {
  applyProgressImportValidated,
  type ConflictResolutionStrategy,
  type ProgressImportAnalysis,
} from './storage/progressTransfer';
import { buildHashPath, parseHashRoute, type AppRoute } from './ui/router';
import { HomeView } from './ui/HomeView';
import { CatalogView } from './ui/CatalogView';
import { LessonWorkspace } from './ui/lesson/LessonWorkspace';
import { ReviewView } from './ui/ReviewView';
import { SettingsView } from './ui/SettingsView';

interface PendingGuardIntercept {
  lockedRoute: Extract<AppRoute, { name: 'lesson' }>;
  attemptedRoute: AppRoute;
  draftKind: 'quiz' | 'practice';
  draftLessonId: string;
}

function getSafeWindowHash(): string {
  return typeof window !== 'undefined' ? window.location.hash : '';
}

export default function App() {
  const [registry, setRegistry] = React.useState<ContentRegistryState>(() =>
    createInitialContentRegistry()
  );

  // Synchronously hydrate & deeply validate ALL lesson records BEFORE first render
  const initialStorageBoot = React.useMemo(
    () => loadAllLessonRecords(registry.lessons, DEFAULT_PROFILE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [recordsByLessonId, setRecordsByLessonId] = React.useState<
    Record<string, GuidedStudyRecord>
  >(() => initialStorageBoot.recordsByLessonId);
  const [corruptByLessonId, setCorruptByLessonId] = React.useState<
    Record<string, CorruptRecordEntry>
  >(() => initialStorageBoot.corruptByLessonId);
  const [migrationNotesByLessonId, setMigrationNotesByLessonId] = React.useState<
    Record<string, string[]>
  >(() => initialStorageBoot.migrationNotesByLessonId);
  const [storageAvailable, setStorageAvailable] = React.useState<boolean>(
    () => initialStorageBoot.storageAvailable
  );
  const [storageErrorMessage, setStorageErrorMessage] = React.useState<string | null>(
    () => initialStorageBoot.storageErrorMessage
  );

  // Compute initial active draft lock synchronously so deep links / reloads NEVER flash help/answers
  const initialGuardState = React.useMemo(() => {
    const parsedInitial = parseHashRoute(getSafeWindowHash());
    const initialLock = findActiveUnsubmittedDraftAcrossProfile(
      initialStorageBoot.recordsByLessonId
    );
    const guard = evaluateRouteGuard(parsedInitial, initialLock);
    if (guard.decision === 'intercept' && initialLock) {
      return {
        route: guard.lockedRoute as AppRoute,
        intercept: {
          lockedRoute: guard.lockedRoute,
          attemptedRoute: guard.attemptedRoute,
          draftKind: initialLock.kind,
          draftLessonId: initialLock.lessonId,
        } as PendingGuardIntercept,
      };
    }
    return {
      route: parsedInitial,
      intercept: null as PendingGuardIntercept | null,
    };
  }, [initialStorageBoot.recordsByLessonId]);

  const [route, setRoute] = React.useState<AppRoute>(() => initialGuardState.route);
  const [pendingGuardIntercept, setPendingGuardIntercept] =
    React.useState<PendingGuardIntercept | null>(() => initialGuardState.intercept);
  const [tabletMenuOpen, setTabletMenuOpen] = React.useState(false);
  const [preferredQuizPhaseByLesson, setPreferredQuizPhaseByLesson] = React.useState<
    Record<string, ReviewPhase>
  >({});

  // Keep latest state in refs for synchronous hashchange + guard enforcement without loops
  const recordsRef = React.useRef(recordsByLessonId);
  recordsRef.current = recordsByLessonId;

  const registryRef = React.useRef(registry);
  registryRef.current = registry;

  const corruptRef = React.useRef(corruptByLessonId);
  corruptRef.current = corruptByLessonId;

  const activeDraftLock = React.useMemo(
    () => findActiveUnsubmittedDraftAcrossProfile(recordsByLessonId),
    [recordsByLessonId]
  );
  const activeDraftLockRef = React.useRef<ActiveDraftLock | null>(activeDraftLock);
  activeDraftLockRef.current = activeDraftLock;

  const suppressNextHashChangeRef = React.useRef(false);

  const syncHashSilently = React.useCallback((targetRoute: AppRoute) => {
    if (typeof window === 'undefined') return;
    const targetHash = buildHashPath(targetRoute);
    if (window.location.hash !== targetHash) {
      suppressNextHashChangeRef.current = true;
      window.location.hash = targetHash;
    }
  }, []);

  // Align URL bar on boot if an initial deep link / reload was intercepted by the route guard
  React.useEffect(() => {
    if (initialGuardState.intercept) {
      syncHashSilently(initialGuardState.intercept.lockedRoute);
    }
  }, [initialGuardState.intercept, syncHashSilently]);

  const commitNavigate = React.useCallback(
    (next: AppRoute) => {
      setPendingGuardIntercept(null);
      setRoute(next);
      setTabletMenuOpen(false);
      syncHashSilently(next);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [syncHashSilently]
  );

  /**
   * Single centralized route guard for ALL internal navigation vectors:
   * buttons, tabs, drawer, direct hash edit, browser Back/Forward, deep link, reload.
   */
  const requestNavigate = React.useCallback(
    (targetRoute: AppRoute) => {
      const lock = activeDraftLockRef.current;
      const decision = evaluateRouteGuard(targetRoute, lock);

      if (decision.decision === 'allow') {
        commitNavigate(targetRoute);
        return;
      }

      // Intercept BEFORE rendering help/answers: pin to lockedRoute & restore hash cleanly
      setTabletMenuOpen(false);
      setRoute(decision.lockedRoute);
      syncHashSilently(decision.lockedRoute);
      if (lock) {
        setPendingGuardIntercept({
          lockedRoute: decision.lockedRoute,
          attemptedRoute: decision.attemptedRoute,
          draftKind: lock.kind,
          draftLessonId: lock.lessonId,
        });
      }
    },
    [commitNavigate, syncHashSilently]
  );

  // Intercept direct hash edits and browser Back/Forward via the EXACT SAME centralized guard
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      if (suppressNextHashChangeRef.current) {
        suppressNextHashChangeRef.current = false;
        return;
      }
      const parsed = parseHashRoute(window.location.hash);
      const lock = activeDraftLockRef.current;
      const decision = evaluateRouteGuard(parsed, lock);

      if (decision.decision === 'allow') {
        setPendingGuardIntercept(null);
        setRoute(parsed);
        setTabletMenuOpen(false);
        return;
      }

      // Restore locked hash immediately without triggering another prompt; keep locked view rendered
      syncHashSilently(decision.lockedRoute);
      setRoute(decision.lockedRoute);
      setTabletMenuOpen(false);
      if (lock) {
        setPendingGuardIntercept({
          lockedRoute: decision.lockedRoute,
          attemptedRoute: decision.attemptedRoute,
          draftKind: lock.kind,
          draftLessonId: lock.lessonId,
        });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [syncHashSilently]);

  // Escape key closes tablet drawer
  React.useEffect(() => {
    if (!tabletMenuOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabletMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tabletMenuOpen]);

  const handleUpdateStudyRecord = React.useCallback(
    (lesson: LessonPackage, nextRecord: GuidedStudyRecord) => {
      const nextMap = { ...recordsRef.current, [lesson.id]: nextRecord };
      recordsRef.current = nextMap;
      activeDraftLockRef.current = findActiveUnsubmittedDraftAcrossProfile(nextMap);
      setRecordsByLessonId(nextMap);

      const isQuarantined = Boolean(corruptRef.current[lesson.id]);
      const res = saveGuidedStudyRecord(lesson, nextRecord, DEFAULT_PROFILE, {
        allowOverwriteCorrupt: !isQuarantined,
      });
      if (!res.saved && res.errorMessage) {
        if (!isQuarantined) {
          setStorageAvailable(false);
        }
        setStorageErrorMessage(res.errorMessage);
      } else if (res.saved) {
        setStorageAvailable(true);
        setStorageErrorMessage(null);
      }
    },
    []
  );

  // Confirm assisted exit: persist assisted=true SYNCHRONOUSLY BEFORE navigating (zero double prompt / zero loop)
  const handleConfirmAssistedNavigation = React.useCallback(() => {
    const intercept = pendingGuardIntercept;
    if (!intercept) return;

    const lesson = registryRef.current.lessons[intercept.draftLessonId];
    const currentRec = recordsRef.current[intercept.draftLessonId];
    if (lesson && currentRec) {
      const assistedRec = markDraftAssistedInRecord(currentRec, intercept.draftKind);
      handleUpdateStudyRecord(lesson, assistedRec);
    }

    const target = intercept.attemptedRoute;
    setPendingGuardIntercept(null);
    commitNavigate(target);
  }, [pendingGuardIntercept, handleUpdateStudyRecord, commitNavigate]);

  const handleCancelAssistedNavigation = React.useCallback(() => {
    const intercept = pendingGuardIntercept;
    setPendingGuardIntercept(null);
    if (intercept) {
      syncHashSilently(intercept.lockedRoute);
      setRoute(intercept.lockedRoute);
    }
  }, [pendingGuardIntercept, syncHashSilently]);

  const catalog = registry.catalog;
  const stats = React.useMemo(() => computeCatalogStats(catalog), [catalog]);
  const firstAvailableEntry = React.useMemo(
    () => getFirstAvailableLessonEntry(catalog, registry.lessons),
    [catalog, registry.lessons]
  );
  const availableLessonIds = React.useMemo(
    () => Object.keys(registry.lessons),
    [registry.lessons]
  );

  // Package import preview / commit / remove
  const handlePreviewPackageJson = React.useCallback(
    (jsonText: string): PackageImportPreview =>
      previewImportLessonPackage(registryRef.current, jsonText),
    []
  );

  const handleCommitPackage = React.useCallback(
    (
      pkg: LessonPackage,
      validation: ValidationResult<LessonPackage>
    ): { persisted: boolean; persistWarning: string | null } => {
      const outcome = commitImportedLessonPackage(registryRef.current, pkg, validation);
      registryRef.current = outcome.nextState;
      setRegistry(outcome.nextState);

      // Hydrate or initialize study record for the newly loaded package (respecting contentVersion isolation)
      const loaded = loadGuidedStudyRecord(pkg, DEFAULT_PROFILE);
      const nextRecords = { ...recordsRef.current, [pkg.id]: loaded.record };
      recordsRef.current = nextRecords;
      setRecordsByLessonId(nextRecords);
      if (loaded.migrationNotes.length > 0) {
        setMigrationNotesByLessonId((prev) => ({ ...prev, [pkg.id]: loaded.migrationNotes }));
      }
      if (loaded.status === 'corrupt_data' && loaded.rawCorruptPayload !== null) {
        const nextCorrupt = {
          ...corruptRef.current,
          [pkg.id]: {
            storageKey: `dtlearning:v1:${DEFAULT_PROFILE}:${pkg.courseId}:${pkg.id}:${pkg.contentVersion}`,
            lessonId: pkg.id,
            rawPayload: loaded.rawCorruptPayload,
            errors: loaded.validationErrors,
          },
        };
        corruptRef.current = nextCorrupt;
        setCorruptByLessonId(nextCorrupt);
      }

      return {
        persisted: outcome.persisted,
        persistWarning: outcome.persistWarning,
      };
    },
    []
  );

  const handleRemoveImportedPackage = React.useCallback((lessonId: string) => {
    const nextReg = removeImportedLessonPackage(registryRef.current, lessonId);
    registryRef.current = nextReg;
    setRegistry(nextReg);
  }, []);

  // Hardened progress import apply: validates merged result BEFORE commit; refuses safely without touching good/corrupt data
  const handleApplyProgressImport = React.useCallback(
    (
      analysis: ProgressImportAnalysis,
      strategy: ConflictResolutionStrategy
    ): { applied: boolean; savedAll: boolean; errors: string[]; errorMessage: string | null } => {
      const mergeRes = applyProgressImportValidated(
        analysis,
        strategy,
        recordsRef.current,
        registryRef.current.lessons,
        DEFAULT_PROFILE
      );

      if (!mergeRes.applied || !mergeRes.valid) {
        return {
          applied: false,
          savedAll: false,
          errors: mergeRes.errors,
          errorMessage: mergeRes.errors.join(' | '),
        };
      }

      const merged = mergeRes.mergedRecordsByLessonId;
      recordsRef.current = merged;
      activeDraftLockRef.current = findActiveUnsubmittedDraftAcrossProfile(merged);
      setRecordsByLessonId(merged);

      let savedAll = true;
      let firstError: string | null = null;
      for (const lessonId of analysis.lessonIdsMatched) {
        const lesson = registryRef.current.lessons[lessonId];
        const rec = merged[lessonId];
        if (!lesson || !rec) continue;
        // Preserve raw corrupt payload if this lesson was quarantined unless user explicitly cleared it
        const isQuarantined = Boolean(corruptRef.current[lessonId]);
        const res = saveGuidedStudyRecord(lesson, rec, DEFAULT_PROFILE, {
          allowOverwriteCorrupt: !isQuarantined,
        });
        if (!res.saved) {
          savedAll = false;
          firstError = firstError ?? res.errorMessage;
        }
      }
      return { applied: true, savedAll, errors: [], errorMessage: firstError };
    },
    []
  );

  // Scoped resets (NEVER deletes content packages)
  const handleResetLessonProgress = React.useCallback((lessonId: string) => {
    const lesson = registryRef.current.lessons[lessonId];
    if (!lesson) return;
    const { record } = resetLessonProgressInStorage(lesson, DEFAULT_PROFILE);
    const nextRecords = { ...recordsRef.current, [lessonId]: record };
    recordsRef.current = nextRecords;
    activeDraftLockRef.current = findActiveUnsubmittedDraftAcrossProfile(nextRecords);
    setRecordsByLessonId(nextRecords);

    if (corruptRef.current[lessonId]) {
      const nextCorrupt = { ...corruptRef.current };
      delete nextCorrupt[lessonId];
      corruptRef.current = nextCorrupt;
      setCorruptByLessonId(nextCorrupt);
    }
  }, []);

  const handleResetAllProgress = React.useCallback(() => {
    const nextRecords: Record<string, GuidedStudyRecord> = {};
    for (const [lessonId, lesson] of Object.entries(registryRef.current.lessons)) {
      const { record } = resetLessonProgressInStorage(lesson, DEFAULT_PROFILE);
      nextRecords[lessonId] = record;
    }
    recordsRef.current = nextRecords;
    activeDraftLockRef.current = null;
    setRecordsByLessonId(nextRecords);
    corruptRef.current = {};
    setCorruptByLessonId({});
  }, []);

  const handleClearCorruptRecord = React.useCallback(
    (lessonId: string) => {
      handleResetLessonProgress(lessonId);
    },
    [handleResetLessonProgress]
  );

  // Navigation helpers (ALL routed through centralized requestNavigate)
  const handleOpenLesson = React.useCallback(
    (lessonId: string, tab: LessonTabId = 'bai-giang') => {
      requestNavigate({ name: 'lesson', lessonId, tab });
    },
    [requestNavigate]
  );

  const handleLaunchQuizPhase = React.useCallback(
    (lessonId: string, phase: ReviewPhase) => {
      const lesson = registryRef.current.lessons[lessonId];
      const rec = recordsRef.current[lessonId];
      if (lesson) {
        const check = isPhaseEligibleForDate(
          lesson,
          rec?.firstStudyLocalDate ?? null,
          rec?.milestones ?? [],
          phase,
          getTodayLocalDate()
        );
        if (!check.eligible) {
          // Never allow launching an ineligible future milestone — route to review tab honestly
          requestNavigate({ name: 'lesson', lessonId, tab: 'on-tap' });
          return;
        }
      }
      setPreferredQuizPhaseByLesson((prev) => ({ ...prev, [lessonId]: phase }));
      requestNavigate({ name: 'lesson', lessonId, tab: 'trac-nghiem' });
    },
    [requestNavigate]
  );

  const handleReturnToLockedDraft = React.useCallback(() => {
    const lock = activeDraftLockRef.current;
    if (!lock) return;
    requestNavigate(getLockedRouteForDraft(lock));
  }, [requestNavigate]);

  const handleOpenPrimaryLesson = React.useCallback(() => {
    if (firstAvailableEntry) {
      requestNavigate({ name: 'lesson', lessonId: firstAvailableEntry.id, tab: 'bai-giang' });
    } else if (catalog) {
      requestNavigate({ name: 'course', courseId: catalog.courseId });
    }
  }, [firstAvailableEntry, catalog, requestNavigate]);

  const handleNavigateCourse = React.useCallback(() => {
    if (catalog) {
      requestNavigate({ name: 'course', courseId: catalog.courseId });
    }
  }, [catalog, requestNavigate]);

  // If seed catalog failed validation, fail closed cleanly without mock data
  if (!catalog || !registry.catalogResult.valid) {
    return (
      <div className="min-h-dvh bg-canvas p-6 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-2xl border border-danger/35 bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-danger font-bold">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <span>Không thể tải danh mục khóa học hợp lệ</span>
          </div>
          <p className="text-sm text-muted">
            Gói dữ liệu danh mục không vượt qua kiểm tra hợp lệ. Ứng dụng không sinh dữ liệu thay thế.
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: string;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: 'Trang chủ',
      shortLabel: 'Trang chủ',
      icon: Home,
      active: route.name === 'home',
      onClick: () => requestNavigate({ name: 'home' }),
    },
    {
      id: 'course',
      label: 'Danh mục bài học',
      shortLabel: 'Danh mục',
      icon: FolderOpen,
      active: route.name === 'course',
      onClick: handleNavigateCourse,
    },
    {
      id: 'lesson',
      label: firstAvailableEntry ? `Bàn học (${firstAvailableEntry.id})` : 'Bàn học',
      shortLabel: 'Bài học',
      icon: BookOpen,
      active: route.name === 'lesson',
      onClick: handleOpenPrimaryLesson,
    },
    {
      id: 'review',
      label: 'Ôn tập',
      shortLabel: 'Ôn tập',
      icon: CalendarClock,
      active: route.name === 'review',
      onClick: () => requestNavigate({ name: 'review' }),
    },
    {
      id: 'settings',
      label: 'Cài đặt',
      shortLabel: 'Cài đặt',
      icon: Settings,
      active: route.name === 'settings',
      onClick: () => requestNavigate({ name: 'settings' }),
    },
  ];

  const renderMainContent = () => {
    // Defense-in-depth: never render non-locked route while an unsubmitted non-assisted draft exists
    const guardCheck = evaluateRouteGuard(route, activeDraftLock);
    const safeRoute: AppRoute =
      guardCheck.decision === 'intercept' ? guardCheck.lockedRoute : route;

    if (safeRoute.name === 'home') {
      return (
        <HomeView
          catalog={catalog}
          stats={stats}
          lessons={registry.lessons}
          recordsByLessonId={recordsByLessonId}
          firstAvailableEntry={firstAvailableEntry}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
          onOpenLessonTab={(id, tab) => handleOpenLesson(id, tab)}
          onNavigateCatalog={handleNavigateCourse}
          onNavigateReview={() => requestNavigate({ name: 'review' })}
        />
      );
    }

    if (safeRoute.name === 'course') {
      return (
        <CatalogView
          catalog={catalog}
          stats={stats}
          lessons={registry.lessons}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
        />
      );
    }

    if (safeRoute.name === 'lesson') {
      const activeLesson = registry.lessons[safeRoute.lessonId];
      if (!activeLesson) {
        const catalogMeta = catalog.lessons.find((l) => l.id === safeRoute.lessonId);
        return (
          <section className="max-w-2xl rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-4">
            <h1 className="text-xl font-bold text-ink">
              {catalogMeta
                ? `${catalogMeta.id} — ${catalogMeta.title}`
                : `Không tìm thấy bài học ${safeRoute.lessonId}`}
            </h1>
            <p className="text-sm sm:text-base text-muted leading-relaxed">
              {catalogMeta?.availability === 'draft_source_only'
                ? 'Bài học này đã có bài giảng gốc nhưng chưa được đóng gói JSON để học trong ứng dụng.'
                : catalogMeta?.availability === 'planned'
                ? 'Bài học này đang trong lộ trình chuẩn bị và chưa có gói dữ liệu.'
                : 'Không tìm thấy gói dữ liệu hợp lệ cho mã bài học này. Ứng dụng không tự tạo nội dung thay thế.'}
            </p>
            <div className="flex flex-wrap gap-3">
              {firstAvailableEntry && (
                <button
                  type="button"
                  onClick={() => handleOpenLesson(firstAvailableEntry.id, 'bai-giang')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                >
                  <span>Mở bài khả dụng ({firstAvailableEntry.id})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNavigateCourse}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
              >
                <span>Về danh mục khóa học</span>
              </button>
            </div>
          </section>
        );
      }

      const lessonRecord =
        recordsByLessonId[activeLesson.id] ??
        createEmptyGuidedRecord(activeLesson, DEFAULT_PROFILE);
      const rawPreferred: ReviewPhase =
        preferredQuizPhaseByLesson[activeLesson.id] ??
        (lessonRecord.firstStudyLocalDate ? 'D0' : 'T0');
      const today = getTodayLocalDate();
      const defaultPhase: ReviewPhase = isPhaseEligibleForDate(
        activeLesson,
        lessonRecord.firstStudyLocalDate,
        lessonRecord.milestones,
        rawPreferred,
        today
      ).eligible
        ? rawPreferred
        : isPhaseEligibleForDate(
            activeLesson,
            lessonRecord.firstStudyLocalDate,
            lessonRecord.milestones,
            'D0',
            today
          ).eligible
        ? 'D0'
        : 'extra';

      return (
        <LessonWorkspace
          catalog={catalog}
          lesson={activeLesson}
          activeTab={safeRoute.tab}
          studyRecord={lessonRecord}
          corruptEntry={corruptByLessonId[activeLesson.id] ?? null}
          migrationNotes={migrationNotesByLessonId[activeLesson.id] ?? []}
          storageWarning={!storageAvailable ? storageErrorMessage : null}
          activeDraftLock={activeDraftLock}
          preferredQuizPhase={defaultPhase}
          availableLessonIds={availableLessonIds}
          onUpdateStudyRecord={handleUpdateStudyRecord}
          onSelectTab={(tab) =>
            requestNavigate({ name: 'lesson', lessonId: activeLesson.id, tab })
          }
          onNavigateCourse={handleNavigateCourse}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
          onOpenSettings={() => requestNavigate({ name: 'settings' })}
          onLaunchQuizPhase={handleLaunchQuizPhase}
          onReturnToLockedDraft={handleReturnToLockedDraft}
        />
      );
    }

    if (safeRoute.name === 'review') {
      return (
        <ReviewView
          catalog={catalog}
          lessons={registry.lessons}
          recordsByLessonId={recordsByLessonId}
          firstAvailableEntry={firstAvailableEntry}
          activeDraftLock={activeDraftLock}
          onOpenLessonTab={(lessonId, tab) => handleOpenLesson(lessonId, tab)}
          onLaunchMilestoneQuiz={handleLaunchQuizPhase}
          onNavigateCatalog={handleNavigateCourse}
        />
      );
    }

    return (
      <SettingsView
        profile={DEFAULT_PROFILE}
        registry={registry}
        stats={stats}
        recordsByLessonId={recordsByLessonId}
        corruptByLessonId={corruptByLessonId}
        migrationNotesByLessonId={migrationNotesByLessonId}
        storageAvailable={storageAvailable}
        storageErrorMessage={storageErrorMessage}
        activeDraftLock={activeDraftLock}
        onPreviewPackageJson={handlePreviewPackageJson}
        onCommitPackage={handleCommitPackage}
        onRemoveImportedPackage={handleRemoveImportedPackage}
        onApplyProgressImport={handleApplyProgressImport}
        onResetLessonProgress={handleResetLessonProgress}
        onResetAllProgress={handleResetAllProgress}
        onClearCorruptRecord={handleClearCorruptRecord}
        onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
      />
    );
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      {/* Skip to content link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Chuyển tới nội dung chính
      </a>

      {/* Compact Top Bar for Mobile (<768px) and Tablet (768px-1199px); Desktop uses left rail */}
      <header className="xl:hidden sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-xs">
        <div className="mx-auto flex h-[52px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setTabletMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="hidden md:inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-surface-subtle transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => requestNavigate({ name: 'home' })}
              className="inline-flex items-center gap-2 text-left text-[15px] sm:text-base font-extrabold tracking-tight whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-white">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="text-ink">DIỆU TÂM</span>{' '}
                <span className="text-brand">LEARNING</span>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold text-warn whitespace-nowrap">
              Pilot nội bộ
            </span>
          </div>
        </div>
      </header>

      {/* Tablet Slide-Over Rail Drawer */}
      {tabletMenuOpen && (
        <div
          className="xl:hidden fixed inset-0 z-40 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Điều hướng chính"
        >
          <div
            className="fixed inset-0 bg-ink/35"
            onClick={() => setTabletMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface border-r border-line p-5">
            <div className="flex items-center justify-between pb-4 border-b border-line">
              <div>
                <div className="text-base font-extrabold tracking-tight">
                  <span className="text-ink">DIỆU TÂM</span>{' '}
                  <span className="text-brand">LEARNING</span>
                </div>
                <div className="text-xs text-muted">Học để hiểu — Hiểu để làm</div>
              </div>
              <button
                type="button"
                onClick={() => setTabletMenuOpen(false)}
                aria-label="Đóng menu điều hướng"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Menu điều hướng tablet" className="mt-4 space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    aria-current={item.active ? 'page' : undefined}
                    className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      item.active
                        ? 'bg-brand-soft text-brand'
                        : 'text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <p className="pt-4 border-t border-line text-xs text-muted leading-relaxed">
              Pilot nội bộ Diệu Tâm Academy · Xuất bản đang khóa · Không dùng AI trong luồng học.
            </p>
          </div>
        </div>
      )}

      {/* Main Layout Container: Desktop Left Rail (248px) + Workspace */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside
          aria-label="Thanh điều hướng chính"
          className="hidden xl:flex w-[252px] shrink-0 flex-col border-r border-line bg-surface px-4 py-6 sticky top-0 h-dvh"
        >
          <div className="px-2 pb-5 border-b border-line">
            <button
              type="button"
              onClick={() => requestNavigate({ name: 'home' })}
              className="flex items-center gap-2.5 text-left w-full"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[15.5px] font-extrabold tracking-tight whitespace-nowrap leading-tight">
                  <span className="text-ink">DIỆU TÂM</span>{' '}
                  <span className="text-brand">LEARNING</span>
                </div>
                <div className="mt-0.5 text-[11.5px] text-muted truncate">
                  Học để hiểu — Hiểu để làm
                </div>
              </div>
            </button>
          </div>

          <nav aria-label="Điều hướng ứng dụng" className="mt-5 space-y-1 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-current={item.active ? 'page' : undefined}
                  className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                    item.active
                      ? 'bg-brand-soft text-brand'
                      : 'text-ink hover:bg-surface-subtle hover:text-brand'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-line px-2 space-y-1.5 text-xs text-muted leading-relaxed">
            <div className="font-semibold text-warn">Thử nghiệm nội bộ (Pilot)</div>
            <p>
              Nguồn pháp lý chưa duyệt chuyên gia; video YouTube mới chưa đối chiếu/duyệt; xuất bản đang khóa.
            </p>
          </div>
        </aside>

        {/* Main View Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main
            id="main-content"
            className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-10"
          >
            {renderMainContent()}
          </main>

          <footer className="hidden md:block border-t border-line px-6 lg:px-8 py-4 text-xs text-muted">
            Diệu Tâm Learning · Pilot nội bộ Diệu Tâm Academy · Không sử dụng AI/API trong luồng học · Xuất bản đang khóa.
          </footer>
        </div>
      </div>

      {/* Mobile Fixed Bottom Navigation (<768px) — includes Ôn tập cleanly */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-xs safe-pb"
      >
        <div className="grid grid-cols-5 px-1 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-colors ${
                  item.active ? 'text-brand bg-brand-soft/60' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap truncate max-w-full">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Centralized App-Level Assisted Exit Confirmation Modal */}
      {pendingGuardIntercept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="central-assist-exit-title"
        >
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={handleCancelAssistedNavigation}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 id="central-assist-exit-title" className="text-lg font-bold text-ink">
                  Xác nhận rời phiên tự kiểm tra?
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Bạn đang có lượt{' '}
                  <strong>
                    {pendingGuardIntercept.draftKind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'}
                  </strong>{' '}
                  chưa nộp ({pendingGuardIntercept.draftLessonId}). Nếu xác nhận rời sang mục khác, hệ thống sẽ lưu trạng thái{' '}
                  <strong className="text-warn">Có trợ giúp (assisted = true)</strong> trước khi chuyển trang và vẫn giữ nguyên lựa chọn hiện có của bạn.
                </p>
                <p className="text-xs text-muted">
                  Lượt đã ghi nhận assisted sẽ không tính đạt độc lập và không thể chuyển lại thành độc lập trong cùng lượt.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCancelAssistedNavigation}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
              >
                Ở lại làm bài
              </button>
              <button
                type="button"
                onClick={handleConfirmAssistedNavigation}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-warn-border bg-warn-soft px-4 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors"
              >
                Xác nhận rời &amp; ghi assisted
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
