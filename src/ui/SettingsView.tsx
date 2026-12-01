import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ContentRegistryState } from '../content/catalogStore';
import type { CatalogStats } from '../content/catalogStore';
import type { LessonPackage, ValidationResult } from '../content/types';
import { isYouTubeVideo } from '../domain/video';

interface SettingsViewProps {
  registry: ContentRegistryState;
  stats: CatalogStats;
  onImportPackageJson: (jsonText: string) => ValidationResult<LessonPackage>;
  onOpenLesson: (lessonId: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  registry,
  stats,
  onImportPackageJson,
  onOpenLesson,
}) => {
  const [rawJson, setRawJson] = React.useState('');
  const [importFeedback, setImportFeedback] = React.useState<ValidationResult<LessonPackage> | null>(
    null
  );

  const handleValidateAndImport = () => {
    if (!rawJson.trim()) return;
    const res = onImportPackageJson(rawJson);
    setImportFeedback(res);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
        const res = onImportPackageJson(reader.result);
        setImportFeedback(res);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-[960px]">
      <header className="space-y-1.5">
        <div className="text-sm font-semibold text-brand">Cài đặt &amp; Xác thực dữ liệu</div>
        <h1 className="text-[24px] sm:text-[30px] font-bold text-ink">
          Trạng thái gói dữ liệu &amp; hồ sơ cục bộ
        </h1>
        <p className="text-sm sm:text-[15px] text-muted">
          Ứng dụng chạy thuần cục bộ trên trình duyệt, không đăng nhập, không thu thập dữ liệu cá nhân (PII), không gọi AI/API bên ngoài.
        </p>
      </header>

      {/* Local profile & Governance */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">Hồ sơ cục bộ &amp; Xuất bản</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-1">
            <div className="text-xs font-semibold text-muted">Hồ sơ lưu trữ trình duyệt</div>
            <div className="font-mono font-semibold text-ink">default (không PII)</div>
            <div className="text-xs text-muted">
              Namespace: <code className="font-mono">dtlearning:v1:default:…</code>
            </div>
          </div>
          <div className="rounded-xl border border-warn-border bg-warn-soft p-4 space-y-1 text-warn">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trạng thái xuất bản</span>
            </div>
            <div className="font-semibold">Đang khóa (Publication blocked)</div>
            <div className="text-xs text-warn/90">
              Nội dung chưa duyệt chuyên gia pháp lý và video YouTube chưa duyệt lời thoại; không có chức năng xuất bản công khai.
            </div>
          </div>
        </div>
        <p className="text-xs text-muted">
          Xuất/nhập tiến độ học JSON và đặt lại dữ liệu tiến độ sẽ được bổ sung ở Lượt 3 cùng lịch ôn tập.
        </p>
      </section>

      {/* Seeded Data Validation Summary */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-ok" aria-hidden="true" />
            <h2 className="text-lg font-bold text-ink">
              Kết quả xác thực kỹ thuật gói dữ liệu (Ajv Draft 2020-12)
            </h2>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Kiểm tra Schema và mã băm SHA-256 chỉ xác nhận tính toàn vẹn kỹ thuật của gói dữ liệu, <strong>không phải</strong> thẩm định hay phê duyệt pháp lý chuyên gia. Các tệp tài liệu đầu vào nội bộ trong <code className="font-mono">public/assets/aistudio</code> được loại khỏi bản build <code className="font-mono">dist/</code>.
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
            return (
              <div
                key={lessonId}
                className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    {result.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 text-danger shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {lessonId} {pkg ? `— ${pkg.title}` : ''}
                    </span>
                  </div>
                  {result.valid && pkg && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(pkg.id)}
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      Mở bài học
                    </button>
                  )}
                </div>

                {result.valid && result.summary && pkg && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular-nums">
                    <span>Schema v{pkg.schemaVersion}</span>
                    <span aria-hidden="true">·</span>
                    <span>{result.summary.sectionsCount} phần</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {result.summary.verifiedSourceHashes}/{result.summary.sourcesCount} nguồn khớp SHA-256
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{result.summary.referencesCount} tham chiếu</span>
                    <span aria-hidden="true">·</span>
                    <span>{result.summary.diagramStepsCount} bước sơ đồ</span>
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

      {/* Safe Package Validation & Import (Session-only technical verification) */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-ink">
            Kiểm tra &amp; nạp gói bài học JSON hợp lệ
          </h2>
          <p className="text-sm text-muted">
            Gói bài học nhập vào sẽ được kiểm tra qua Schema Draft 2020-12, mã băm SHA-256 (UTF-8), toàn vẹn tham chiếu và đối chiếu phép tính nợ VND nguyên. Gói không hợp lệ sẽ bị từ chối và không ghi đè dữ liệu hiện có.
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
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-muted">
              Hoặc dán nội dung JSON trực tiếp vào ô bên dưới
            </span>
          </div>

          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            rows={5}
            placeholder='{"schemaVersion": "1.1.0", "id": "...", ...}'
            aria-label="Nội dung JSON gói bài học để kiểm tra"
            className="w-full rounded-xl border border-line bg-surface-subtle p-3.5 font-mono text-xs text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleValidateAndImport}
              disabled={!rawJson.trim()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <span>Kiểm tra &amp; nạp gói JSON</span>
            </button>
            {rawJson && (
              <button
                type="button"
                onClick={() => {
                  setRawJson('');
                  setImportFeedback(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-muted hover:text-ink"
              >
                Xóa nội dung
              </button>
            )}
          </div>
        </div>

        {importFeedback && (
          <div
            role="status"
            className={`rounded-xl border p-4 space-y-2 text-sm ${
              importFeedback.valid
                ? 'border-ok/35 bg-ok-soft text-ok'
                : 'border-danger/35 bg-danger-soft text-danger'
            }`}
          >
            {importFeedback.valid && importFeedback.data ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Đã xác thực và nạp gói hợp lệ: {importFeedback.data.id} — {importFeedback.data.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLesson(importFeedback.data!.id)}
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-ok px-3.5 text-xs font-semibold text-white hover:opacity-95"
                >
                  Mở bài {importFeedback.data.id} bằng cùng bộ hiển thị
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Từ chối gói không hợp lệ ({importFeedback.errors.length} lỗi). Dữ liệu đang tải vẫn được giữ nguyên.
                  </span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  {importFeedback.errors.slice(0, 10).map((err, idx) => (
                    <li key={`${err.path}-${idx}`}>
                      <span className="font-mono font-semibold">{err.path}</span>: {err.message}
                    </li>
                  ))}
                  {importFeedback.errors.length > 10 && (
                    <li>…và {importFeedback.errors.length - 10} lỗi khác.</li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
