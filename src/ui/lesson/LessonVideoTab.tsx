import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  FileWarning,
  GitBranch,
  Info,
  Play,
  PlayCircle,
  Tv,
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
  /**
   * 'full' = dedicated Video tab with full guidance & next-step links.
   * 'hero' = Video-first hero lesson player placed prominently at the top of the lesson page.
   */
  variant?: 'full' | 'hero';
}

export const LessonVideoTab: React.FC<LessonVideoTabProps> = ({
  lesson,
  videoMarkedWatched,
  onToggleVideoWatched,
  onSelectTab,
  variant = 'full',
}) => {
  const [playerLoaded, setPlayerLoaded] = React.useState(false);
  const [thumbFailed, setThumbFailed] = React.useState(false);

  React.useEffect(() => {
    setPlayerLoaded(false);
    setThumbFailed(false);
  }, [lesson.id]);

  const video = lesson.video;
  const isHero = variant === 'hero';

  if (!video) {
    if (isHero) return null;
    return (
      <section className="rounded-3xl border border-line bg-surface card-elevated p-6 space-y-4">
        <h2 className="text-xl font-bold text-ink">Video bài học</h2>
        <p className="text-muted">
          Bài học này chưa có video đi kèm. Bạn có thể học đầy đủ qua Bài giảng, Sơ đồ và Tài liệu tham khảo.
        </p>
        <button
          type="button"
          onClick={() => onSelectTab('bai-giang')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại Bài học</span>
        </button>
      </section>
    );
  }

  // Legacy Drive / MP4 video package — NOT playable directly
  if (isLegacyDriveVideo(video)) {
    return (
      <section className="rounded-3xl border border-line bg-surface card-elevated p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-ink">{video.title}</h2>
          <p className="text-sm text-muted">Nguồn video cũ chưa hỗ trợ phát trực tiếp trong ứng dụng.</p>
        </div>

        <div className="rounded-2xl border border-warn-border bg-warn-soft p-4 text-warn flex items-start gap-3">
          <FileWarning className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm leading-relaxed">
            Bạn có thể mở liên kết nguồn gốc bên dưới hoặc học trực tiếp qua Bài giảng và Sơ đồ.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {isSafeHttpsUrl(video.url) && (
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
            >
              <span>Mở liên kết nguồn</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {!isHero && (
            <button
              type="button"
              onClick={() => onSelectTab('bai-giang')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Học tiếp phần Bài giảng</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  if (!isYouTubeVideo(video)) {
    return (
      <section className="rounded-3xl border border-line bg-surface p-6">
        <p className="text-danger font-medium">
          Nguồn video này hiện chưa hỗ trợ phát trực tiếp.
        </p>
      </section>
    );
  }

  const embedUrl = buildYouTubeEmbedUrl(video.videoId);
  const watchUrlSafe = isSafeHttpsUrl(video.url) ? video.url : null;
  const qaUrlSafe = isSafeHttpsUrl(video.qaUrl) ? video.qaUrl : null;
  const thumbUrl = `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`;

  return (
    <section
      id={isHero ? 'lesson-hero-video' : undefined}
      aria-label="Video bài học"
      className="scroll-mt-24 rounded-3xl border border-line bg-surface card-elevated overflow-hidden"
    >
      {/* Clean Student-First Top Strip (Zero technical IDs or internal status flags!) */}
      <div className="px-5 py-4 sm:px-7 sm:py-4 border-b border-line/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-soft text-indigo">
            <PlayCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-indigo">
              {isHero ? 'Bắt đầu bằng video bài học' : 'Video bài học'}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink truncate">
              {video.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isHero && (
            <button
              type="button"
              onClick={() => onSelectTab('video')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-xs sm:text-sm font-semibold text-ink hover:border-indigo/40 hover:text-indigo transition-colors whitespace-nowrap"
            >
              <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Xem riêng video</span>
            </button>
          )}
        </div>
      </div>

      {/* Authentic 16:9 Video Cover & Player (Click-to-load, no autoplay, allowFullScreen) */}
      <div className="p-4 sm:p-6 space-y-4">
        <div className="relative w-full aspect-video overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-[#102242] via-[#1C386E] to-[#312E81]">
          {!embedUrl ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3 bg-surface-subtle">
              <p className="text-sm font-semibold text-danger">
                Chưa thể tải khung phát video trực tiếp.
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
            <button
              type="button"
              onClick={() => setPlayerLoaded(true)}
              aria-label={`Phát video bài học: ${video.title}`}
              className="group relative block h-full w-full text-left cursor-pointer focus-visible:outline-offset-[-4px]"
            >
              {/* Real YouTube Video Cover Thumbnail with graceful studio-cover fallback */}
              {!thumbFailed && (
                <img
                  src={thumbUrl}
                  alt={`Ảnh bìa video ${video.title}`}
                  onError={() => setThumbFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              )}

              {/* Subtle cinematic overlay scrim for legible contrast */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0B172A]/88 via-[#0B172A]/35 to-[#0B172A]/20 transition-opacity duration-300 group-hover:from-[#0B172A]/80"
              />

              {/* Center Prominent Play Button */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4">
                <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-white text-brand shadow-xl ring-8 ring-white/20 transition-all duration-200 group-hover:scale-105 group-hover:ring-white/35">
                  <Play className="h-7 w-7 sm:h-8 sm:w-8 ml-1 fill-brand" aria-hidden="true" />
                </span>
                <span className="rounded-xl bg-[#0B172A]/70 backdrop-blur-xs px-4 py-1.5 text-xs sm:text-sm font-semibold text-white">
                  Bấm để xem video bài học
                </span>
              </div>

              {/* Clean Bottom Caption on Video Cover */}
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-4">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] sm:text-xs font-semibold text-white/80">
                    {lesson.id} · {lesson.scope}
                  </div>
                  <div className="font-editorial text-base sm:text-xl font-bold text-white leading-snug line-clamp-2">
                    {lesson.title}
                  </div>
                </div>
              </div>
            </button>
          ) : (
            <iframe
              src={embedUrl}
              title={video.title}
              className="h-full w-full border-0 bg-ink"
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>

        {/* Clean Student Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onToggleVideoWatched}
            aria-pressed={videoMarkedWatched}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              videoMarkedWatched
                ? 'border-ok-border bg-ok-soft text-ok hover:bg-ok-soft/80'
                : 'border-line bg-surface-subtle text-ink hover:border-brand/40 hover:text-brand'
            }`}
          >
            {videoMarkedWatched ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            )}
            <span>{videoMarkedWatched ? 'Đã xem video' : 'Đánh dấu đã xem video'}</span>
          </button>

          {watchUrlSafe && (
            <a
              href={watchUrlSafe}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:border-brand/40 hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Mở trên YouTube</span>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>

        {/* Friendly Human One-Liner + Collapsible Internal Review Info (<details> keeps hero ultra-clean!) */}
        <div className="rounded-2xl bg-surface-subtle/85 px-4 py-3 space-y-2 text-xs sm:text-[13px] text-muted">
          <p className="leading-relaxed text-ink/85">
            Video này đang dùng thử nội bộ và chưa được kiểm duyệt hoàn toàn. Nếu video không phát trong ứng dụng, bạn có thể mở trực tiếp trên YouTube.
          </p>

          <details className="group">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-brand hover:underline select-none">
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Thông tin kiểm duyệt &amp; hỗ trợ phát video</span>
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <div className="mt-2.5 pt-2.5 border-t border-line space-y-2 text-xs text-muted leading-relaxed">
              <p>
                <strong className="font-semibold text-ink">Trạng thái kiểm duyệt nội bộ:</strong>{' '}
                Video YouTube hiện tại (mã <code className="font-mono">{video.videoId}</code>, trạng thái{' '}
                <span className="font-medium text-warn">{video.status}</span>, lời thoại{' '}
                <span className="font-medium text-warn">{video.transcriptStatus}</span>) chưa được đối chiếu với tệp MP4/SRT cũ; các biên bản QA lời thoại trước đây chỉ áp dụng cho bản video cũ và không thay thế bước duyệt cho video mới này.
              </p>
              <p>
                <strong className="font-semibold text-ink">Hỗ trợ khi gặp lỗi phát:</strong> Nếu trình phát báo lỗi nhúng (ví dụ mã 101 / 150 / 153) hoặc bị hạn chế hiển thị, hãy bấm “Mở trên YouTube” hoặc học đầy đủ qua Bài giảng và Sơ đồ. Tự đánh dấu đã xem chỉ phục vụ theo dõi cá nhân, không tính điểm đạt.
              </p>
              {qaUrlSafe && (
                <a
                  href={qaUrlSafe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                >
                  <span>Xem biên bản đối chiếu bản video gốc</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </details>
        </div>

        {/* Next-step navigation only on dedicated full Video tab */}
        {!isHero && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => onSelectTab('so-do')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              <span>Xem Sơ đồ &amp; Bộ lọc 3 cửa</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('bai-giang')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Đọc Bài giảng chi tiết</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
