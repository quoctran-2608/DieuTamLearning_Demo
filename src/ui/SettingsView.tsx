import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileUp,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CatalogStats,
  ContentRegistryState,
  PackageImportPreview,
} from '../content/catalogStore';
import type { LessonPackage, ValidationResult } from '../content/types';
import { getTodayLocalDate } from '../domain/review';
import type { ActiveDraftLock } from '../domain/routeGuard';
import { evaluateLessonGovernance } from '../domain/statusGuard';
import { isYouTubeVideo } from '../domain/video';
import {
  listAllOtherContentVersionKeysForLessons,
  type CorruptRecordEntry,
  type GuidedStudyRecord,
} from '../storage/localStore';
import {
  analyzeProgressImport,
  exportProgressBundle,
  previewAndValidateMergedImport,
  type ConflictResolutionStrategy,
  type ProgressImportAnalysis,
} from '../storage/progressTransfer';

interface SettingsViewProps {
  profile: string;
  registry: ContentRegistryState;
  stats: CatalogStats;
  recordsByLessonId: Record<string, GuidedStudyRecord>;
  corruptByLessonId: Record<string, CorruptRecordEntry>;
  migrationNotesByLessonId?: Record<string, string[]>;
  storageAvailable: boolean;
  storageErrorMessage: string | null;
  activeDraftLock: ActiveDraftLock | null;
  onPreviewPackageJson: (jsonText: string) => PackageImportPreview;
  onCommitPackage: (
    pkg: LessonPackage,
    validation: ValidationResult<LessonPackage>
  ) => { persisted: boolean; persistWarning: string | null };
  onRemoveImportedPackage: (lessonId: string) => void;
  onApplyProgressImport: (
    analysis: ProgressImportAnalysis,
    strategy: ConflictResolutionStrategy
  ) => { applied: boolean; savedAll: boolean; errors: string[]; errorMessage: string | null };
  onResetLessonProgress: (lessonId: string) => void;
  onResetAllProgress: () => void;
  onClearCorruptRecord: (lessonId: string) => void;
  onOpenLesson: (lessonId: string) => void;
}

function triggerJsonDownload(filename: string, jsonContent: string) {
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  registry,
  stats,
  recordsByLessonId,
  corruptByLessonId,
  migrationNotesByLessonId = {},
  storageAvailable,
  storageErrorMessage,
  activeDraftLock,
  onPreviewPackageJson,
  onCommitPackage,
  onRemoveImportedPackage,
  onApplyProgressImport,
  onResetLessonProgress,
  onResetAllProgress,
  onClearCorruptRecord,
  onOpenLesson,
}) => {
  // Lesson package import state (preview -> explicit commit)
  const [rawPkgJson, setRawPkgJson] = React.useState('');
  const [pkgPreview, setPkgPreview] = React.useState<PackageImportPreview | null>(null);
  const [pkgCommitNotice, setPkgCommitNotice] = React.useState<{
    lessonId: string;
    title: string;
    persisted: boolean;
    warning: string | null;
  } | null>(null);

  // Progress export/import state
  const [copySuccess, setCopySuccess] = React.useState(false);
  const [rawProgressJson, setRawProgressJson] = React.useState('');
  const [progressAnalysis, setProgressAnalysis] = React.useState<ProgressImportAnalysis | null>(null);
  const [conflictStrategy, setConflictStrategy] =
    React.useState<ConflictResolutionStrategy>('keep_existing');
  const [progressApplyNotice, setProgressApplyNotice] = React.useState<string | null>(null);

  // Scoped reset modal state
  const lessonIds = React.useMemo(() => Object.keys(registry.lessons), [registry.lessons]);
  const [resetTargetLessonId, setResetTargetLessonId] = React.useState<string>(
    lessonIds[0] ?? ''
  );
  const [confirmResetModal, setConfirmResetModal] = React.useState<
    | { scope: 'lesson'; lessonId: string }
    | { scope: 'profile' }
    | { scope: 'corrupt'; lessonId: string }
    | null
  >(null);

  React.useEffect(() => {
    if (!resetTargetLessonId && lessonIds.length > 0) {
      setResetTargetLessonId(lessonIds[0]);
    }
  }, [lessonIds, resetTargetLessonId]);

  // --- Lesson package import handlers ---
  const handlePreviewPackage = (text: string) => {
    setPkgCommitNotice(null);
    if (!text.trim()) {
      setPkgPreview(null);
      return;
    }
    setPkgPreview(onPreviewPackageJson(text));
  };

  const handlePackageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawPkgJson(reader.result);
        handlePreviewPackage(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmCommitPackage = () => {
    if (!pkgPreview || !pkgPreview.result.valid || !pkgPreview.result.data) return;
    const pkg = pkgPreview.result.data;
    const res = onCommitPackage(pkg, pkgPreview.result);
    setPkgCommitNotice({
      lessonId: pkg.id,
      title: pkg.title,
      persisted: res.persisted,
      warning: res.persistWarning,
    });
    setPkgPreview(null);
    setRawPkgJson('');
  };

  // --- Progress export/import handlers ---
  const handleDownloadProgressJson = () => {
    const content = exportProgressBundle(
      profile,
      recordsByLessonId,
      registry.lessons,
      corruptByLessonId
    );
    triggerJsonDownload(
      `dtlearning-progress-${profile}-${getTodayLocalDate()}.json`,
      content
    );
  };

  const handleCopyProgressJson = async () => {
    const content = exportProgressBundle(
      profile,
      recordsByLessonId,
      registry.lessons,
      corruptByLessonId
    );
    try {
      await navigator.clipboard.writeText(content);
      setCopySuccess(true);
      window.setTimeout(() => setCopySuccess(false), 2500);
    } catch {
      triggerJsonDownload(
        `dtlearning-progress-${profile}-${getTodayLocalDate()}.json`,
        content
      );
    }
  };

  const handleAnalyzeProgress = (text: string) => {
    setProgressApplyNotice(null);
    if (!text.trim()) {
      setProgressAnalysis(null);
      return;
    }
    const analysis = analyzeProgressImport(
      text,
      profile,
      registry.lessons,
      recordsByLessonId,
      Boolean(activeDraftLock)
    );
    setProgressAnalysis(analysis);
  };

  const handleProgressFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawProgressJson(reader.result);
        handleAnalyzeProgress(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const postMergePreview = React.useMemo(() => {
    if (!progressAnalysis || !progressAnalysis.valid) return null;
    return previewAndValidateMergedImport(
      progressAnalysis,
      conflictStrategy,
      recordsByLessonId,
      registry.lessons,
      profile
    );
  }, [progressAnalysis, conflictStrategy, recordsByLessonId, registry.lessons, profile]);

  const otherVersionStorageKeys = React.useMemo(
    () => listAllOtherContentVersionKeysForLessons(registry.lessons, profile),
    [registry.lessons, profile, recordsByLessonId]
  );

  const handleConfirmProgressImport = () => {
    if (!progressAnalysis || !progressAnalysis.valid) return;
    const res = onApplyProgressImport(progressAnalysis, conflictStrategy);
    if (!res.applied) {
      setProgressApplyNotice(
        `Đã từ chối gộp tiến độ để bảo vệ dữ liệu hiện tại: ${res.errorMessage ?? res.errors.join(' | ')}`
      );
      return;
    }
    setProgressApplyNotice(
      res.savedAll
        ? `Đã áp dụng tiến độ cho phiên bản đang hoạt động (${progressAnalysis.lessonIdsMatched.join(', ')}): thêm ${progressAnalysis.newAttemptCount} lượt mới, bỏ trùng ${progressAnalysis.deduplicatedAttemptCount} lượt giống hệt.`
        : `Đã cập nhật tiến độ trên bộ nhớ tạm. ${res.errorMessage ?? ''}`
    );
    setProgressAnalysis(null);
    setRawProgressJson('');
  };

  const corruptEntries = Object.values(corruptByLessonId);
  const migrationNoteEntries = Object.entries(migrationNotesByLessonId).filter(
    ([, notes]) => notes.length > 0
  );

  return (
    <div className="space-y-6 max-w-[960px]">
      <header className="space-y-1.5">
        <div className="text-sm font-semibold text-brand">Cài đặt &amp; Quản trị dữ liệu cục bộ</div>
        <h1 className="text-[24px] sm:text-[30px] font-bold text-ink">
          Gói dữ liệu, Sao lưu tiến độ &amp; Hồ sơ cục bộ
        </h1>
        <p className="text-sm sm:text-[15px] text-muted">
          Ứng dụng chạy thuần cục bộ trên trình duyệt, không đăng nhập, không thu thập dữ liệu cá nhân (PII), không gọi AI/API bên ngoài.
        </p>
      </header>

      {/* Storage unavailable notice */}
      {!storageAvailable && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/35 bg-danger-soft p-4 sm:p-5 text-sm text-danger space-y-1.5"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Bộ nhớ trình duyệt (localStorage) hiện không khả dụng</span>
          </div>
          <p className="leading-relaxed">
            {storageErrorMessage ??
              'Trình duyệt đang chặn hoặc đầy localStorage. Dữ liệu phiên học hiện được giữ trong RAM; bạn vẫn có thể bấm “Xuất JSON tiến độ” bên dưới để tải bản sao lưu.'}
          </p>
        </div>
      )}

      {/* Corrupt localStorage records quarantine notice (NEVER silently overwritten) */}
      {corruptEntries.length > 0 && (
        <section
          role="alert"
          className="rounded-2xl border border-danger/40 bg-danger-soft/75 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-2.5 text-danger">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-base font-bold">
                Phát hiện {corruptEntries.length} bản ghi tiến độ bị lỗi toàn vẹn (đã cách ly, chưa ghi đè)
              </h2>
              <p className="text-sm text-danger/90 leading-relaxed">
                Ứng dụng không tự động xóa hay ghi đè dữ liệu gốc bị hỏng. Bạn có thể tải tệp thô để kiểm tra trước khi chủ động xóa bản ghi lỗi.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {corruptEntries.map((entry) => (
              <div
                key={entry.storageKey}
                className="rounded-xl border border-danger/30 bg-surface p-4 space-y-2 text-xs"
              >
                <div className="font-mono font-semibold text-ink break-all">{entry.storageKey}</div>
                <ul className="list-disc pl-5 space-y-0.5 text-danger">
                  {entry.errors.slice(0, 6).map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      triggerJsonDownload(
                        `corrupt-${entry.lessonId}-${getTodayLocalDate()}.json`,
                        entry.rawPayload
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-xs font-semibold text-ink hover:bg-brand-soft/60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tải bản thô bị lỗi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmResetModal({ scope: 'corrupt', lessonId: entry.lessonId })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-danger/35 bg-danger-soft px-3.5 text-xs font-semibold text-danger hover:bg-danger hover:text-white transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xóa bản ghi lỗi này</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Local profile & Governance */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">Hồ sơ cục bộ &amp; Xuất bản</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-1">
            <div className="text-xs font-semibold text-muted">Hồ sơ lưu trữ trình duyệt</div>
            <div className="font-mono font-semibold text-ink">{profile} (không PII)</div>
            <div className="text-xs text-muted">
              Namespace:{' '}
              <code className="font-mono">
                dtlearning:v1:{profile}:&lt;courseId&gt;:&lt;lessonId&gt;:&lt;contentVersion&gt;
              </code>
            </div>
          </div>
          <div className="rounded-xl border border-warn-border bg-warn-soft p-4 space-y-1 text-warn">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trạng thái xuất bản</span>
            </div>
            <div className="font-semibold">Đang khóa (Publication blocked)</div>
            <div className="text-xs text-warn/90">
              Nội dung chưa duyệt chuyên gia pháp lý và video YouTube mới chưa đối chiếu/duyệt; không có chức năng xuất bản công khai.
            </div>
          </div>
        </div>
      </section>

      {/* Transparent migration notes if pre-Patch-5C early attempts were converted on boot */}
      {migrationNoteEntries.length > 0 && (
        <section
          role="status"
          className="rounded-2xl border border-warn-border bg-warn-soft p-5 space-y-2.5 text-sm text-warn"
        >
          <div className="font-bold">
            Đã chuẩn hóa minh bạch dữ liệu tiến độ cũ khi khởi động
          </div>
          {migrationNoteEntries.map(([lessonId, notes]) => (
            <div key={lessonId} className="space-y-1 text-xs">
              <div className="font-semibold text-ink">{lessonId}</div>
              <ul className="list-disc pl-5 space-y-0.5">
                {notes.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* Progress JSON Export & Import */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-ink">
            Xuất &amp; Nhập tiến độ học (JSON · Chỉ phiên bản nội dung hiện tại)
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            <strong className="text-ink">Phạm vi rõ ràng:</strong> Chức năng Xuất / Nhập chỉ áp dụng cho{' '}
            <strong className="text-ink">
              phiên bản nội dung (<code className="font-mono">contentVersion</code>) đang hoạt động
            </strong>{' '}
            của các bài học hiện tải — <strong>không phải</strong> bản sao lưu toàn bộ mọi phiên bản lịch sử cũ. Các bản ghi của phiên bản cũ trong trình duyệt luôn được giữ tách biệt và không cộng điểm sang phiên bản mới.
          </p>
          <p className="text-xs text-muted leading-relaxed">
            Xuất trực tiếp từ trạng thái đang chạy (hoạt động cả khi <code className="font-mono">localStorage</code> bị chặn/đầy). Khi nhập, hệ thống kiểm tra nghiêm ngặt cả trước và sau khi gộp (tính lại điểm, giữ <code className="font-mono">assisted=true</code> không bao giờ hạ xuống độc lập, kiểm tra lịch mốc và giới hạn tối đa 1 nháp chưa nộp); nếu không thể gộp hợp lệ sẽ từ chối an toàn, không ghi đè dữ liệu tốt hay xóa bản lỗi gốc.
          </p>
        </div>

        {otherVersionStorageKeys.length > 0 && (
          <div className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-xs text-muted space-y-1">
            <div className="font-semibold text-ink">
              Đang bảo toàn riêng {otherVersionStorageKeys.length} khóa tiến độ thuộc contentVersion khác (không nằm trong tệp xuất hiện tại và không bị xóa khi đặt lại phiên bản hiện tại):
            </div>
            <ul className="list-disc pl-5 font-mono text-[11px] break-all">
              {otherVersionStorageKeys.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadProgressJson}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Xuất JSON tiến độ</span>
          </button>
          <button
            type="button"
            onClick={handleCopyProgressJson}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:bg-brand-soft/60 transition-colors"
          >
            <Copy className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>{copySuccess ? 'Đã sao chép JSON!' : 'Sao chép JSON tiến độ'}</span>
          </button>
        </div>

        <div className="border-t border-line pt-4 space-y-3">
          <h3 className="text-sm font-bold text-ink">Nhập tệp JSON tiến độ</h3>

          {activeDraftLock && (
            <div
              role="alert"
              className="rounded-xl border border-warn-border bg-warn-soft px-4 py-3 text-xs sm:text-sm text-warn font-medium"
            >
              Đang có lượt {activeDraftLock.kind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'} chưa nộp (
              {activeDraftLock.lessonId}). Không thể nhập tiến độ trong lúc còn bài làm dở.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink transition-colors ${
                activeDraftLock
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer hover:bg-brand-soft/60'
              }`}
            >
              <FileUp className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Chọn tệp tiến độ .json</span>
              <input
                type="file"
                accept="application/json,.json"
                disabled={Boolean(activeDraftLock)}
                onChange={handleProgressFileChange}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-muted">
              Hoặc dán chuỗi JSON tiến độ vào ô dưới để kiểm tra trước
            </span>
          </div>

          <textarea
            value={rawProgressJson}
            onChange={(e) => setRawProgressJson(e.target.value)}
            disabled={Boolean(activeDraftLock)}
            rows={4}
            placeholder='{"bundleSchema": "dtlearning-progress-v1", ...}'
            aria-label="Nội dung JSON tiến độ học"
            className="w-full rounded-xl border border-line bg-surface-subtle p-3 font-mono text-xs text-ink placeholder:text-muted focus:border-brand focus:bg-surface disabled:opacity-50"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!rawProgressJson.trim() || Boolean(activeDraftLock)}
              onClick={() => handleAnalyzeProgress(rawProgressJson)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-brand bg-brand-soft px-4 text-sm font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <span>Kiểm tra &amp; xem trước nhập tiến độ</span>
            </button>
            {rawProgressJson && (
              <button
                type="button"
                onClick={() => {
                  setRawProgressJson('');
                  setProgressAnalysis(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-muted hover:text-ink"
              >
                Xóa ô nhập
              </button>
            )}
          </div>

          {progressApplyNotice && (
            <div
              role="status"
              className="rounded-xl border border-ok/35 bg-ok-soft px-4 py-3 text-sm font-medium text-ok flex items-start gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{progressApplyNotice}</span>
            </div>
          )}

          {progressAnalysis && (
            <div
              role="status"
              className={`rounded-xl border p-4 space-y-3 text-sm ${
                progressAnalysis.valid
                  ? 'border-brand/35 bg-brand-soft/30 text-ink'
                  : 'border-danger/35 bg-danger-soft text-danger'
              }`}
            >
              {!progressAnalysis.valid ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Từ chối tệp tiến độ không hợp lệ (dữ liệu hiện tại giữ nguyên)</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    {progressAnalysis.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 font-bold text-ok">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Tệp tiến độ hợp lệ (đã tính lại toàn bộ điểm từ bài làm gốc)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
                    <span>Bài khớp: {progressAnalysis.lessonIdsMatched.join(', ')}</span>
                    <span>·</span>
                    <span>Lượt mới: {progressAnalysis.newAttemptCount}</span>
                    <span>·</span>
                    <span>Lượt trùng giống hệt (tự bỏ qua): {progressAnalysis.deduplicatedAttemptCount}</span>
                    <span>·</span>
                    <span>Xung đột cần quyết định: {progressAnalysis.conflicts.length}</span>
                  </div>

                  {progressAnalysis.warnings.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-warn space-y-0.5">
                      {progressAnalysis.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}

                  {progressAnalysis.conflicts.length > 0 && (
                    <div className="rounded-xl border border-warn-border bg-warn-soft p-3.5 space-y-2.5 text-xs text-warn">
                      <div className="font-bold">
                        Phát hiện {progressAnalysis.conflicts.length} xung đột (không tự ghi đè âm thầm):
                      </div>
                      <ul className="list-disc pl-5 space-y-1">
                        {progressAnalysis.conflicts.map((c, idx) => (
                          <li key={idx}>{c.summary}</li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-4 pt-1 text-ink font-medium">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflict-strategy"
                            checked={conflictStrategy === 'keep_existing'}
                            onChange={() => setConflictStrategy('keep_existing')}
                            className="accent-brand"
                          />
                          <span>Giữ bản hiện tại khi xung đột</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflict-strategy"
                            checked={conflictStrategy === 'use_imported'}
                            onChange={() => setConflictStrategy('use_imported')}
                            className="accent-brand"
                          />
                          <span>Dùng bản nhập vào khi xung đột</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {postMergePreview && !postMergePreview.valid && (
                    <div
                      role="alert"
                      className="rounded-xl border border-danger/40 bg-danger-soft p-3.5 space-y-1.5 text-xs text-danger"
                    >
                      <div className="font-bold">
                        Không thể gộp hợp lệ với phương án đang chọn (hệ thống từ chối trước khi ghi để bảo vệ dữ liệu hiện tại):
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {postMergePreview.errors.map((err, idx) => (
                          <li key={idx}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {postMergePreview && postMergePreview.warnings.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-warn space-y-0.5">
                      {postMergePreview.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(postMergePreview && !postMergePreview.valid)}
                      onClick={handleConfirmProgressImport}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-ok px-4 text-xs sm:text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Xác nhận áp dụng tiến độ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProgressAnalysis(null)}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-line bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-surface-subtle"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Seeded + Persisted Lesson Packages Summary */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-ok" aria-hidden="true" />
            <h2 className="text-lg font-bold text-ink">
              Kho gói bài học đã xác thực (Ajv Draft 2020-12)
            </h2>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Kiểm tra Schema và mã băm SHA-256 chỉ xác nhận tính toàn vẹn kỹ thuật của gói dữ liệu, <strong>không phải</strong> thẩm định hay phê duyệt pháp lý chuyên gia. Các tệp tài liệu nội bộ trong <code className="font-mono">public/assets/aistudio</code> được loại khỏi bản build <code className="font-mono">dist/</code>.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle p-4 text-sm space-y-1.5">
          <div className="font-semibold text-ink">
            Danh mục {registry.catalog?.courseId ?? 'N/A'} —{' '}
            {registry.catalogResult.valid ? 'Hợp lệ' : 'Lỗi'}
          </div>
          <div className="text-muted tabular-nums">
            Tổng {stats.total} bài · {stats.pilotPackage} khả dụng · {stats.draftSourceOnly} đã có bài giảng chưa đóng gói · {stats.planned} đang chuẩn bị.
          </div>
        </div>

        <div className="space-y-3">
          {Object.entries(registry.lessonValidationResults).map(([lessonId, result]) => {
            const pkg = result.data;
            const ytId = pkg?.video && isYouTubeVideo(pkg.video) ? pkg.video.videoId : null;
            const isImported = registry.importedLessonIds.includes(lessonId);
            const isSeeded = registry.seededLessonIds.includes(lessonId);
            return (
              <div
                key={lessonId}
                className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    {result.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 text-danger shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {lessonId} {pkg ? `— ${pkg.title}` : ''}
                    </span>
                    {isImported && (
                      <span className="text-xs font-semibold text-brand">(Gói nhập thêm · lưu qua reload)</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {result.valid && pkg && (
                      <button
                        type="button"
                        onClick={() => onOpenLesson(pkg.id)}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Mở bài học
                      </button>
                    )}
                    {isImported && !isSeeded && (
                      <button
                        type="button"
                        onClick={() => onRemoveImportedPackage(lessonId)}
                        className="text-xs font-semibold text-danger hover:underline"
                      >
                        Gỡ gói nhập thêm
                      </button>
                    )}
                  </div>
                </div>

                {result.valid && result.summary && pkg && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular-nums">
                    <span>Schema v{pkg.schemaVersion}</span>
                    <span aria-hidden="true">·</span>
                    <span>Nội dung v{pkg.contentVersion}</span>
                    <span aria-hidden="true">·</span>
                    <span>{result.summary.sectionsCount} phần</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {result.summary.verifiedSourceHashes}/{result.summary.sourcesCount} nguồn khớp SHA-256
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{result.summary.referencesCount} tham chiếu</span>
                    {ytId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>YouTube ID: {ytId}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Safe Package Validation, Metadata Preview & Persisted Import */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-ink">
            Kiểm tra, xem trước &amp; nạp gói bài học JSON hợp lệ
          </h2>
          <p className="text-sm text-muted">
            Gói bài học nhập vào được kiểm tra qua Schema Draft 2020-12, mã băm SHA-256 (UTF-8), toàn vẹn tham chiếu và phép tính nợ VND nguyên. Gói hợp lệ sau khi xác nhận sẽ được lưu qua lần tải lại trang (reload); gói không hợp lệ bị từ chối và không ghi đè dữ liệu đang có.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:bg-brand-soft/60 transition-colors">
              <FileUp className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Chọn tệp lesson.json</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handlePackageFileChange}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-muted">
              Hoặc dán nội dung JSON trực tiếp vào ô bên dưới
            </span>
          </div>

          <textarea
            value={rawPkgJson}
            onChange={(e) => setRawPkgJson(e.target.value)}
            rows={5}
            placeholder='{"schemaVersion": "1.1.0", "id": "...", ...}'
            aria-label="Nội dung JSON gói bài học để kiểm tra"
            className="w-full rounded-xl border border-line bg-surface-subtle p-3.5 font-mono text-xs text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handlePreviewPackage(rawPkgJson)}
              disabled={!rawPkgJson.trim()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <span>Kiểm tra &amp; xem trước gói JSON</span>
            </button>
            {rawPkgJson && (
              <button
                type="button"
                onClick={() => {
                  setRawPkgJson('');
                  setPkgPreview(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-muted hover:text-ink"
              >
                Xóa nội dung
              </button>
            )}
          </div>
        </div>

        {pkgCommitNotice && (
          <div
            role="status"
            className="rounded-xl border border-ok/35 bg-ok-soft p-4 space-y-2 text-sm text-ok"
          >
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Đã nạp gói hợp lệ: {pkgCommitNotice.lessonId} — {pkgCommitNotice.title}{' '}
                {pkgCommitNotice.persisted ? '(đã lưu cục bộ qua reload)' : '(chỉ có hiệu lực phiên tạm)'}
              </span>
            </div>
            {pkgCommitNotice.warning && (
              <p className="text-xs text-warn">{pkgCommitNotice.warning}</p>
            )}
            <button
              type="button"
              onClick={() => onOpenLesson(pkgCommitNotice.lessonId)}
              className="inline-flex min-h-[40px] items-center rounded-lg bg-ok px-3.5 text-xs font-semibold text-white hover:opacity-95"
            >
              Mở bài {pkgCommitNotice.lessonId} bằng cùng bộ hiển thị
            </button>
          </div>
        )}

        {pkgPreview && (
          <div
            role="status"
            className={`rounded-xl border p-4 space-y-3 text-sm ${
              pkgPreview.result.valid
                ? 'border-brand/35 bg-brand-soft/30 text-ink'
                : 'border-danger/35 bg-danger-soft text-danger'
            }`}
          >
            {pkgPreview.result.valid && pkgPreview.result.data ? (
              (() => {
                const pkg = pkgPreview.result.data;
                const gov = evaluateLessonGovernance(pkg);
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 font-bold text-ok">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Xem trước gói hợp lệ trước khi nạp: {pkg.id} — {pkg.title}</span>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted">
                      <div>
                        <dt className="font-semibold text-ink">Khóa học / Phần / Phiên bản:</dt>
                        <dd>
                          {pkg.courseId} · Phần {pkg.module} · Nội dung v{pkg.contentVersion} / Schema v{pkg.schemaVersion}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink">Toàn vẹn nguồn kỹ thuật:</dt>
                        <dd className="tabular-nums">
                          {pkgPreview.result.summary?.verifiedSourceHashes}/
                          {pkgPreview.result.summary?.sourcesCount} nguồn khớp SHA-256 ·{' '}
                          {pkgPreview.result.summary?.sectionsCount} phần bài giảng
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink">Trạng thái pháp lý &amp; học tập:</dt>
                        <dd>
                          {gov.legalLabel} · {gov.learningLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink">Trạng thái xuất bản:</dt>
                        <dd className="font-semibold text-warn">{gov.publicationLabel}</dd>
                      </div>
                    </dl>

                    {pkgPreview.replacesExistingId && (
                      <div className="rounded-lg border border-warn-border bg-warn-soft px-3 py-2 text-xs text-warn">
                        Lưu ý: Mã bài <strong>{pkg.id}</strong> đã tồn tại (v{pkgPreview.existingContentVersion}).
                        {pkgPreview.existingContentVersion !== pkg.contentVersion
                          ? ' Vì contentVersion khác nhau, lịch sử học của phiên bản cũ vẫn được giữ riêng.'
                          : ' Gói mới sẽ cập nhật hiển thị cho mã bài này.'}
                      </div>
                    )}

                    {pkgPreview.unsupportedDiagramNote && (
                      <div className="rounded-lg border border-warn-border bg-warn-soft px-3 py-2 text-xs text-warn">
                        {pkgPreview.unsupportedDiagramNote}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleConfirmCommitPackage}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-ok px-4 text-xs sm:text-sm font-semibold text-white hover:opacity-95"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Xác nhận nạp &amp; lưu gói bài học</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPkgPreview(null)}
                        className="inline-flex min-h-[42px] items-center rounded-xl border border-line bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-surface-subtle"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Từ chối gói không hợp lệ ({pkgPreview.result.errors.length} lỗi). Dữ liệu đang tải vẫn được giữ nguyên.
                  </span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  {pkgPreview.result.errors.slice(0, 10).map((err, idx) => (
                    <li key={`${err.path}-${idx}`}>
                      <span className="font-mono font-semibold">{err.path}</span>: {err.message}
                    </li>
                  ))}
                  {pkgPreview.result.errors.length > 10 && (
                    <li>…và {pkgPreview.result.errors.length - 10} lỗi khác.</li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Scoped Reset with explicit confirmation modal (NEVER deletes content repository or older contentVersions) */}
      <section className="rounded-2xl border border-danger/30 bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-ink">
            Đặt lại tiến độ học theo phạm vi (chỉ contentVersion đang hoạt động)
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            Chỉ xóa tiến độ học tập của <strong className="text-ink">phiên bản nội dung đang hoạt động</strong> (đánh dấu đọc, flashcard, lịch sử lượt tự kiểm/thực hành, bản nháp và lịch ôn tập).{' '}
            <strong className="text-ink">
              Không bao giờ xóa kho bài học, gói dữ liệu nội dung hay dữ liệu của phiên bản nội dung cũ hơn.
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lessonIds.length > 0 && (
            <>
              <select
                aria-label="Chọn bài học để đặt lại tiến độ"
                value={resetTargetLessonId}
                onChange={(e) => setResetTargetLessonId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-line bg-surface-subtle px-3.5 text-sm font-medium text-ink"
              >
                {lessonIds.map((id) => (
                  <option key={id} value={id}>
                    {id} — {registry.lessons[id]?.title ?? ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setConfirmResetModal({ scope: 'lesson', lessonId: resetTargetLessonId })
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 text-sm font-semibold text-danger hover:bg-danger hover:text-white transition-colors"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Đặt lại tiến độ bài này</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setConfirmResetModal({ scope: 'profile' })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-danger hover:border-danger hover:bg-danger-soft transition-colors"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Đặt lại toàn bộ tiến độ hồ sơ {profile}</span>
          </button>
        </div>
      </section>

      {/* Scoped Reset Confirmation Modal */}
      {confirmResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
        >
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={() => setConfirmResetModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="reset-confirm-title" className="text-lg font-bold text-ink">
                  {confirmResetModal.scope === 'corrupt'
                    ? `Xóa bản ghi lỗi của bài ${confirmResetModal.lessonId}?`
                    : confirmResetModal.scope === 'lesson'
                    ? `Đặt lại tiến độ bài ${confirmResetModal.lessonId}?`
                    : `Đặt lại toàn bộ tiến độ hồ sơ ${profile}?`}
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  {confirmResetModal.scope === 'corrupt'
                    ? 'Bản ghi hỏng trong localStorage sẽ bị xóa để tạo bản ghi sạch mới. Hãy tải bản thô bị lỗi trước nếu bạn cần lưu lại.'
                    : 'Hành động này xóa lịch sử làm bài, nháp hiện tại, flashcard và lịch ôn tập trong phạm vi đã chọn. Kho nội dung bài học gốc vẫn giữ nguyên.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetModal(null)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmResetModal.scope === 'lesson') {
                    onResetLessonProgress(confirmResetModal.lessonId);
                  } else if (confirmResetModal.scope === 'profile') {
                    onResetAllProgress();
                  } else {
                    onClearCorruptRecord(confirmResetModal.lessonId);
                  }
                  setConfirmResetModal(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:opacity-95"
              >
                Xác nhận đặt lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
