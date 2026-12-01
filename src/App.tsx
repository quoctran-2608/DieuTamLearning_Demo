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
  computeCatalogStats,
  createInitialContentRegistry,
  getFirstAvailableLessonEntry,
  tryImportLessonPackage,
  type ContentRegistryState,
} from './content/catalogStore';
import type { LessonPackage, LessonTabId, ValidationResult } from './content/types';
import { buildHashPath, parseHashRoute, type AppRoute } from './ui/router';
import { HomeView } from './ui/HomeView';
import { CatalogView } from './ui/CatalogView';
import { LessonWorkspace, type ActiveAttemptSignal } from './ui/lesson/LessonWorkspace';
import { ReviewPlaceholderView } from './ui/ReviewPlaceholderView';
import { SettingsView } from './ui/SettingsView';

export default function App() {
  const [registry, setRegistry] = React.useState<ContentRegistryState>(() =>
    createInitialContentRegistry()
  );
  const [route, setRoute] = React.useState<AppRoute>(() =>
    parseHashRoute(window.location.hash)
  );
  const [tabletMenuOpen, setTabletMenuOpen] = React.useState(false);
  const [activeAttempt, setActiveAttempt] = React.useState<ActiveAttemptSignal | null>(null);
  const [pendingExternalRoute, setPendingExternalRoute] = React.useState<AppRoute | null>(null);
  const [externalExitCounter, setExternalExitCounter] = React.useState(0);

  React.useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      setTabletMenuOpen(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  React.useEffect(() => {
    if (!tabletMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabletMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tabletMenuOpen]);

  const commitNavigate = React.useCallback((next: AppRoute) => {
    const targetHash = buildHashPath(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(next);
    }
    setTabletMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigate = React.useCallback(
    (next: AppRoute) => {
      if (
        activeAttempt &&
        route.name === 'lesson' &&
        (next.name !== 'lesson' || next.lessonId !== activeAttempt.lessonId)
      ) {
        setPendingExternalRoute(next);
        setExternalExitCounter((c) => c + 1);
        setTabletMenuOpen(false);
        return;
      }
      commitNavigate(next);
    },
    [activeAttempt, route.name, commitNavigate]
  );

  const handleExternalExitConfirmed = React.useCallback(() => {
    const target = pendingExternalRoute;
    setPendingExternalRoute(null);
    if (target) {
      commitNavigate(target);
    }
  }, [pendingExternalRoute, commitNavigate]);

  const handleExternalExitCancelled = React.useCallback(() => {
    setPendingExternalRoute(null);
  }, []);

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

  const handleImportPackageJson = React.useCallback(
    (jsonText: string): ValidationResult<LessonPackage> => {
      let result!: ValidationResult<LessonPackage>;
      setRegistry((prev) => {
        const outcome = tryImportLessonPackage(prev, jsonText);
        result = outcome.result;
        return outcome.nextState;
      });
      return result;
    },
    []
  );

  const handleOpenLesson = React.useCallback(
    (lessonId: string, tab: LessonTabId = 'bai-giang') => {
      navigate({ name: 'lesson', lessonId, tab });
    },
    [navigate]
  );

  const handleOpenPrimaryLesson = React.useCallback(() => {
    if (firstAvailableEntry) {
      navigate({ name: 'lesson', lessonId: firstAvailableEntry.id, tab: 'bai-giang' });
    } else if (catalog) {
      navigate({ name: 'course', courseId: catalog.courseId });
    }
  }, [firstAvailableEntry, catalog, navigate]);

  const handleNavigateCourse = React.useCallback(() => {
    if (catalog) {
      navigate({ name: 'course', courseId: catalog.courseId });
    }
  }, [catalog, navigate]);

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
      onClick: () => navigate({ name: 'home' }),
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
      onClick: () => navigate({ name: 'review' }),
    },
    {
      id: 'settings',
      label: 'Cài đặt',
      shortLabel: 'Cài đặt',
      icon: Settings,
      active: route.name === 'settings',
      onClick: () => navigate({ name: 'settings' }),
    },
  ];

  const renderMainContent = () => {
    if (route.name === 'home') {
      return (
        <HomeView
          catalog={catalog}
          stats={stats}
          lessons={registry.lessons}
          firstAvailableEntry={firstAvailableEntry}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
          onNavigateCatalog={handleNavigateCourse}
          onNavigateReview={() => navigate({ name: 'review' })}
        />
      );
    }

    if (route.name === 'course') {
      return (
        <CatalogView
          catalog={catalog}
          stats={stats}
          lessons={registry.lessons}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
        />
      );
    }

    if (route.name === 'lesson') {
      const activeLesson = registry.lessons[route.lessonId];
      if (!activeLesson) {
        const catalogMeta = catalog.lessons.find((l) => l.id === route.lessonId);
        return (
          <section className="max-w-2xl rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-4">
            <h1 className="text-xl font-bold text-ink">
              {catalogMeta
                ? `${catalogMeta.id} — ${catalogMeta.title}`
                : `Không tìm thấy bài học ${route.lessonId}`}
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

      return (
        <LessonWorkspace
          catalog={catalog}
          lesson={activeLesson}
          activeTab={route.tab}
          availableLessonIds={availableLessonIds}
          onSelectTab={(tab) => navigate({ name: 'lesson', lessonId: activeLesson.id, tab })}
          onNavigateCourse={handleNavigateCourse}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
          onActiveAttemptChange={setActiveAttempt}
          externalExitRequestCounter={externalExitCounter}
          onExternalExitConfirmed={handleExternalExitConfirmed}
          onExternalExitCancelled={handleExternalExitCancelled}
        />
      );
    }

    if (route.name === 'review') {
      return (
        <ReviewPlaceholderView
          firstAvailableEntry={firstAvailableEntry}
          onOpenLesson={(id) => handleOpenLesson(id, 'bai-giang')}
          onNavigateCatalog={handleNavigateCourse}
        />
      );
    }

    return (
      <SettingsView
        registry={registry}
        stats={stats}
        onImportPackageJson={handleImportPackageJson}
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
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            {/* Tablet drawer toggle (768px - 1199px) */}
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
              onClick={() => navigate({ name: 'home' })}
              className="text-left text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0"
            >
              <span className="text-ink">DIỆU TÂM</span>{' '}
              <span className="text-brand">LEARNING</span>
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold text-warn whitespace-nowrap">
              Thử nghiệm nội bộ
            </span>
          </div>
        </div>
      </header>

      {/* Tablet Slide-Over Rail Drawer */}
      {tabletMenuOpen && (
        <div className="xl:hidden fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Điều hướng chính">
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
        {/* Desktop Persistent Left Rail (>=1280px) */}
        <aside
          aria-label="Thanh điều hướng chính"
          className="hidden xl:flex w-[248px] shrink-0 flex-col border-r border-line bg-surface/65 px-4 py-6 sticky top-0 h-dvh"
        >
          <div className="px-2 pb-5 border-b border-line">
            <button
              type="button"
              onClick={() => navigate({ name: 'home' })}
              className="text-left block w-full"
            >
              <div className="text-[17px] font-extrabold tracking-tight whitespace-nowrap">
                <span className="text-ink">DIỆU TÂM</span>{' '}
                <span className="text-brand">LEARNING</span>
              </div>
              <div className="mt-0.5 text-xs text-muted">Học để hiểu — Hiểu để làm</div>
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
                      : 'text-ink hover:bg-surface hover:text-brand'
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
              Nguồn pháp lý chưa duyệt chuyên gia; video YouTube chưa duyệt lời thoại; xuất bản đang khóa.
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

      {/* Mobile Fixed Bottom Navigation (<768px) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-xs safe-pb"
      >
        <div className="grid grid-cols-4 px-2 pt-1.5">
          {[navItems[0], navItems[1], navItems[2], navItems[4]].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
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
    </div>
  );
}
