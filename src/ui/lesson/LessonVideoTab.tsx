import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileWarning,
  GitBranch,
  Play,
} from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../content/types';
import {
  buildYouTubeEmbedUrl,
  isLegacyDriveVideo,
  isSafeHttpsUrl,
  isYouTubeVideo,
} from '../../domain/video';

interface LessonVideoTabProps {
  lesson: LessonPackage;
  videoMarkedWatched: boolean;
  onToggleVideoWatched: () => void;
  onSelectTab: (tab: LessonTabId) => void;
}

export const LessonVideoTab: React.FC<LessonVideoTabProps> = ({
  lesson,
  videoMarkedWatched,
  onToggleVideoWatched,
  onSelectTab,
}) => {
  const [playerLoaded, setPlayerLoaded] = React.useState(false);

  // Reset player facade when switching lesson
  React.useEffect(() => {
    setPlayerLoaded(false);
  }, [lesson.id]);

  const video = lesson.video;

  if (!video) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6 space-y-4">
        <h2 className="text-xl font-bold text-ink">Video bài học</h2>
        <p className="text-muted">
          Bài học này không có nguồn video đi kèm trong gói dữ liệu. Bạn có thể học đầy đủ qua Bài giảng, Sơ đồ và Tra cứu.
        </p>
        <button
          type="button"
          onClick={() => onSelectTab('bai-giang')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại Bài giảng</span>
        </button>
      </section>
    );
  }

  // Legacy Drive / MP4 video package (schema 1.0.0) — NOT playable per OVERRIDE 5B
  if (isLegacyDriveVideo(video)) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-ink">{video.title}</h2>
          <p className="text-sm text-muted">Mã video: {video.id} · Định dạng gói nguồn Drive cũ</p>
        </div>

        <div className="rounded-xl border border-warn-border bg-warn-soft p-4 text-warn flex items-start gap-3">
          <FileWarning className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">Nguồn video Drive/MP4 legacy chưa hỗ trợ phát trong bản pilot hiện tại</p>
            <p>
              Ứng dụng không tải hoặc phát file MP4 trực tiếp từ Drive. Vui lòng sử dụng gói bài học đã cập nhật nguồn YouTube hoặc học trực tiếp qua Bài giảng và Sơ đồ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {isSafeHttpsUrl(video.url) && (
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
            >
              <span>Mở liên kết nguồn gốc</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => onSelectTab('bai-giang')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Học tiếp phần Bài giảng</span>
          </button>
        </div>
      </section>
    );
  }

  if (!isYouTubeVideo(video)) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <p className="text-danger font-medium">
          Nguồn video trong gói dữ liệu không thuộc loại trình phát được hỗ trợ.
        </p>
      </section>
    );
  }

  const embedUrl = buildYouTubeEmbedUrl(video.videoId);
  const watchUrlSafe = isSafeHttpsUrl(video.url) ? video.url : null;
  const qaUrlSafe = isSafeHttpsUrl(video.qaUrl) ? video.qaUrl : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-ink">{video.title}</h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <span>Nguồn phát: YouTube</span>
              <span aria-hidden="true">·</span>
              <span>Mã gói: {video.id}</span>
              <span aria-hidden="true">·</span>
              <span>ID: {video.videoId}</span>
            </div>
          </div>

          {watchUrlSafe && (
            <a
              href={watchUrlSafe}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand-soft px-4 text-sm font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>Mở trên YouTube</span>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>

        {/* Mandatory Build 03 video honesty warning adjacent to player */}
        <div className="rounded-xl border border-warn-border bg-warn-soft px-4 py-3.5 text-warn space-y-1.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                Video YouTube mới chưa được đối chiếu &amp; duyệt ({video.status} · transcript: {video.transcriptStatus} · xuất bản đang khóa)
              </p>
              <p className="text-warn/95 leading-relaxed">{video.caption}</p>
              <p className="text-xs text-warn/90 leading-relaxed">
                Lưu ý kiểm duyệt: Liên kết YouTube hiện tại (ID: <code className="font-mono font-semibold">{video.videoId}</code>) chưa được đối chiếu với tệp MP4/SRT cũ; các biên bản QA lời thoại R01/R02 trước đây chỉ áp dụng cho bản video cũ và <strong>không</strong> phải bằng chứng duyệt cho video mới này.
              </p>
            </div>
          </div>
        </div>

        {/* Responsive 16:9 YouTube Player (Click-to-load, no autoplay, no no-referrer, allowFullScreen) */}
        <div className="relative w-full aspect-video overflow-hidden rounded-xl border border-line bg-surface-subtle">
          {!embedUrl ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-danger">
                Mã video YouTube không hợp lệ nên không thể tạo khung nhúng.
              </p>
              {watchUrlSafe && (
                <a
                  href={watchUrlSafe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                >
                  <span>Mở trên YouTube</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          ) : !playerLoaded ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-soft text-brand border border-brand/20">
                <Play className="h-7 w-7 ml-0.5" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-base sm:text-lg font-bold text-ink">{video.title}</p>
                <p className="text-sm text-muted">
                  Trình phát YouTube chỉ tải khi bạn bấm nút bên dưới (không tự động phát, không tải file MP4).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPlayerLoaded(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Tải trình phát YouTube</span>
                </button>
                {watchUrlSafe && (
                  <a
                    href={watchUrlSafe}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Mở trên YouTube</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <iframe
              src={embedUrl}
              title={video.title}
              className="h-full w-full border-0"
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>

        {/* Helpful note if YouTube embedding is blocked + QA document link + self-mark toggle */}
        <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3 text-sm text-muted">
          <p className="leading-relaxed text-ink/90">
            <strong className="font-semibold text-ink">Nếu trình phát báo lỗi nhúng (ví dụ mã 101 / 150 / 153) hoặc không hiển thị:</strong>{' '}
            quyền riêng tư hoặc cài đặt cho phép nhúng do chủ kênh YouTube quản lý. Bạn hãy bấm{' '}
            <strong className="font-semibold text-ink">“Mở trên YouTube”</strong> hoặc học đầy đủ bằng{' '}
            <strong className="font-semibold text-ink">Bài giảng</strong> và{' '}
            <strong className="font-semibold text-ink">Sơ đồ</strong> mà không bị chặn tiến độ.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onToggleVideoWatched}
              aria-pressed={videoMarkedWatched}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                videoMarkedWatched
                  ? 'border-ok/30 bg-ok-soft text-ok hover:bg-ok-soft/80'
                  : 'border-line bg-surface text-ink hover:bg-surface'
              }`}
            >
              {videoMarkedWatched ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              )}
              <span>
                {videoMarkedWatched
                  ? 'Đã tự đánh dấu đã xem video'
                  : 'Tự đánh dấu đã xem video'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              {qaUrlSafe && (
                <a
                  href={qaUrlSafe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-hover underline underline-offset-2"
                >
                  <span>Biên bản QA (bản MP4 gốc)</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <p className="text-xs text-muted">
            Lưu ý: Tự đánh dấu đã xem chỉ phục vụ theo dõi cá nhân, tách biệt hoàn toàn với điểm số và tiêu chí đạt bài học. Ứng dụng không tự động đánh dấu hoàn thành khi mở liên kết.
          </p>
        </div>

        {/* Continue learning even without video */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onSelectTab('so-do')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            <span>Sang tab Sơ đồ (Bộ lọc 3 cửa)</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('bai-giang')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Đọc Bài giảng 10 phần</span>
          </button>
        </div>
      </section>
    </div>
  );
};
