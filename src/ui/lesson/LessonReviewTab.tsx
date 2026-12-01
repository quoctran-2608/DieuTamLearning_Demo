import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Info,
  Lock,
  Play,
  SkipForward,
  Target,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import {
  evaluateLessonReviewSummary,
  getMilestoneStatusLabel,
  getTodayLocalDate,
  type ReviewPhase,
} from '../../domain/review';
import type { ActiveDraftLock } from '../../domain/routeGuard';
import { formatIsoDateVi } from '../../domain/statusGuard';
import {
  listOtherContentVersionKeys,
  type GuidedStudyRecord,
} from '../../storage/localStore';

interface LessonReviewTabProps {
  lesson: LessonPackage;
  studyRecord: GuidedStudyRecord;
  activeDraftLock: ActiveDraftLock | null;
  todayLocalDate?: string;
  migrationNotes?: string[];
  onStartQuizForPhase: (phase: ReviewPhase) => void;
  onSkipT0AndStartToday: () => void;
  onOpenPracticeTab: () => void;
  onReturnToLockedDraft: () => void;
}

const PHASE_DESCRIPTIONS: Record<
  'T0' | 'D0' | 'D1' | 'D7' | 'D30',
  { title: string; subtitle: string }
> = {
  T0: {
    title: 'T0 · Kiểm tra đầu vào (Baseline)',
    subtitle: 'Đo mức hiểu ban đầu trước khi học. Chỉ làm mốc đối chiếu, không tính đạt bài.',
  },
  D0: {
    title: 'D0 · Kiểm tra ngày bắt đầu học',
    subtitle: 'Hoàn thành sau khi học bài giảng & ví dụ trong ngày bắt đầu (mốc ngưỡng pilot).',
  },
  D1: {
    title: 'D1 · Ôn tập sau 1 ngày (+1 ngày lịch)',
    subtitle: 'Chỉ mở từ ngày lịch dự kiến (+1 ngày) để xác nhận ghi nhớ ngắn hạn (mốc ngưỡng pilot).',
  },
  D7: {
    title: 'D7 · Duy trì sau 7 ngày (+7 ngày lịch)',
    subtitle: 'Chỉ mở từ +7 ngày lịch để đo khả năng nhớ lại sau 1 tuần. Tách biệt với ngưỡng pilot D0/D1.',
  },
  D30: {
    title: 'D30 · Duy trì dài hạn (+30 ngày lịch)',
    subtitle: 'Chỉ mở từ +30 ngày lịch để đo duy trì kiến thức dài hạn. Không suy diễn từ kết quả D1.',
  },
};

export const LessonReviewTab: React.FC<LessonReviewTabProps> = ({
  lesson,
  studyRecord,
  activeDraftLock,
  todayLocalDate,
  migrationNotes = [],
  onStartQuizForPhase,
  onSkipT0AndStartToday,
  onOpenPracticeTab,
  onReturnToLockedDraft,
}) => {
  const today = todayLocalDate ?? getTodayLocalDate();
  const summary = React.useMemo(
    () =>
      evaluateLessonReviewSummary(
        lesson,
        studyRecord.firstStudyLocalDate,
        studyRecord.milestones,
        studyRecord.quizAttempts,
        studyRecord.practiceAttempts,
        today
      ),
    [
      lesson,
      studyRecord.firstStudyLocalDate,
      studyRecord.milestones,
      studyRecord.quizAttempts,
      studyRecord.practiceAttempts,
      today,
    ]
  );

  const olderVersionKeys = React.useMemo(
    () =>
      listOtherContentVersionKeys(
        lesson.courseId,
        lesson.id,
        lesson.contentVersion,
        studyRecord.profile
      ),
    [lesson.courseId, lesson.id, lesson.contentVersion, studyRecord.profile]
  );

  const statusTone = (status: typeof summary.learningStatus) => {
    if (status === 'dat_nguong_pilot') return 'text-ok bg-ok-soft border-ok/30';
    if (status === 'can_on') return 'text-warn bg-warn-soft border-warn-border';
    if (status === 'dang_hoc') return 'text-brand bg-brand-soft border-brand/30';
    return 'text-muted bg-surface-subtle border-line';
  };

  return (
    <div className="space-y-6">
      {/* Transparent migration notes if pre-Patch-5C early attempts were converted to 'extra' */}
      {migrationNotes.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-warn-border bg-warn-soft p-4 text-xs sm:text-sm text-warn space-y-1.5"
        >
          <div className="flex items-center gap-2 font-bold">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Đã chuẩn hóa minh bạch dữ liệu mốc ôn tập cũ</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {migrationNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Header status summary */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand">
              <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lịch ôn tập giãn cách (T0 / D0 / D1 / D7 / D30)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-ink">
              Tiến độ ôn tập &amp; ngưỡng đạt thử nghiệm ({lesson.id})
            </h2>
            <p className="text-sm text-muted">
              Hôm nay (ngày lịch địa phương):{' '}
              <strong className="font-semibold text-ink tabular-nums">
                {formatIsoDateVi(today)}
              </strong>
              {summary.firstStudyLocalDate && (
                <>
                  {' · '}Ngày bắt đầu học đã chốt:{' '}
                  <strong className="font-semibold text-ink tabular-nums">
                    {formatIsoDateVi(summary.firstStudyLocalDate)}
                  </strong>
                </>
              )}
            </p>
          </div>

          <span
            className={`inline-flex items-center rounded-xl border px-3.5 py-2 text-sm font-bold ${statusTone(
              summary.learningStatus
            )}`}
          >
            {summary.learningStatusLabel}
          </span>
        </div>

        {/* Active draft warning */}
        {activeDraftLock && (
          <div className="rounded-xl border border-brand/35 bg-brand-soft/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-ink">
              Bạn đang có một lượt{' '}
              <strong>{activeDraftLock.kind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'}</strong> chưa
              nộp ({activeDraftLock.lessonId}). Hãy hoàn tất lượt đang làm trước khi mở mốc mới.
            </span>
            <button
              type="button"
              onClick={onReturnToLockedDraft}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-brand px-4 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              Quay lại lượt đang làm
            </button>
          </div>
        )}

        {/* T0 Onboarding prompt when firstStudyLocalDate is not yet locked */}
        {!summary.firstStudyLocalDate && (
          <div className="rounded-xl border border-brand/30 bg-brand-soft/45 p-4 sm:p-5 space-y-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-ink">
                Chưa chốt ngày bắt đầu học (lịch ôn chưa được tạo tự động khi mới mở trang)
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Để bắt đầu lộ trình ôn tập D0 / D1 / D7 / D30, bạn có thể làm bài kiểm tra đầu vào{' '}
                <strong className="text-ink">T0</strong> (để biết mình đang nắm tới đâu — không tính
                thành tích đạt bài), hoặc bỏ qua T0 để chốt ngày bắt đầu học là hôm nay ({formatIsoDateVi(today)}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(activeDraftLock)}
                onClick={() => onStartQuizForPhase('T0')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Làm bài đầu vào T0 (khuyến khích)</span>
              </button>
              <button
                type="button"
                onClick={onSkipT0AndStartToday}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
              >
                <SkipForward className="h-4 w-4 text-muted" aria-hidden="true" />
                <span>Bỏ qua T0 &amp; chốt ngày bắt đầu hôm nay</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Separate Pilot Threshold vs Long-Term Retention Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-brand shrink-0" aria-hidden="true" />
              <h3 className="text-base font-bold text-ink">Ngưỡng đạt thử nghiệm (Pilot)</h3>
            </div>
            <span
              className={`text-xs font-bold ${
                summary.pilotThresholdMet ? 'text-ok' : 'text-warn'
              }`}
            >
              {summary.pilotThresholdMet ? 'Đã đạt ngưỡng pilot' : 'Chưa đạt ngưỡng pilot'}
            </span>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Đọc bài giảng, xem video, lật flashcard, luyện thêm (extra) hoặc làm T0{' '}
            <strong>không</strong> tự động tính đạt. Cần đồng thời đủ 3 điều kiện độc lập (không
            assisted, không lỗi trọng yếu):
          </p>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <span className="text-ink">
                Mốc D0 độc lập (≥ {lesson.review.passScore}/{lesson.review.maxScore})
              </span>
              <span className={summary.d0Passed ? 'font-bold text-ok' : 'font-semibold text-muted'}>
                {summary.d0Passed ? 'Đạt' : 'Chưa đạt'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <span className="text-ink">
                Mốc D1 độc lập (≥ {lesson.review.passScore}/{lesson.review.maxScore})
              </span>
              <span className={summary.d1Passed ? 'font-bold text-ok' : 'font-semibold text-muted'}>
                {summary.d1Passed ? 'Đạt' : 'Chưa đạt'}
              </span>
            </li>
            {summary.practiceRequired && (
              <li className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
                <span className="text-ink">
                  Thực hành độc lập (≥ {lesson.review.practicePass}/{lesson.review.practiceMax} rubric)
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={
                      summary.practicePassed ? 'font-bold text-ok' : 'font-semibold text-muted'
                    }
                  >
                    {summary.practicePassed ? 'Đạt' : 'Chưa đạt'}
                  </span>
                  {!summary.practicePassed && (
                    <button
                      type="button"
                      onClick={onOpenPracticeTab}
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      Mở Thực hành
                    </button>
                  )}
                </div>
              </li>
            )}
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-brand shrink-0" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink">Đo duy trì dài hạn (D7 &amp; D30)</h3>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Trạng thái duy trì dài hạn được theo dõi tách biệt hoàn toàn với ngưỡng pilot D0/D1 và{' '}
            <strong>không bao giờ suy diễn</strong> từ kết quả D1. Mốc tương lai chỉ mở đúng hạn.
          </p>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <span className="font-medium text-ink">Mốc D7 (+7 ngày lịch)</span>
              <span className="text-xs font-semibold text-ink">
                {getMilestoneStatusLabel(summary.d7Retention)}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <span className="font-medium text-ink">Mốc D30 (+30 ngày lịch)</span>
              <span className="text-xs font-semibold text-ink">
                {getMilestoneStatusLabel(summary.d30Retention)}
              </span>
            </li>
          </ul>
          <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-subtle p-3 text-xs text-muted">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
            <span>
              Mốc D1/D7/D30 không thể hoàn thành trước ngày lịch dự kiến. Nếu muốn ôn sớm, hãy dùng
              chế độ <strong>Luyện thêm (extra — không tính mốc)</strong>.
            </span>
          </div>
        </section>
      </div>

      {/* Detailed Milestone Timeline */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-ink">Lộ trình các mốc kiểm tra &amp; ôn tập</h3>
          <button
            type="button"
            disabled={Boolean(activeDraftLock)}
            onClick={() => onStartQuizForPhase('extra')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-xs sm:text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Ôn sớm / Luyện thêm (extra — không tính mốc)</span>
          </button>
        </div>

        <div className="space-y-3">
          {summary.milestones.map((m) => {
            const copy = PHASE_DESCRIPTIONS[m.phase];
            const isFutureLocked = !m.eligibleNow && Boolean(m.opensOnDate);

            const statusColor =
              m.status === 'completed_on_time' || m.status === 'completed_late'
                ? 'text-ok'
                : m.status === 'due' || m.status === 'overdue' || m.status === 'attempted_not_passed'
                ? 'text-warn'
                : 'text-muted';

            return (
              <div
                key={m.phase}
                className="rounded-xl border border-line bg-surface-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-bold text-ink">{copy.title}</span>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span className={`text-xs font-semibold ${statusColor}`}>
                      {getMilestoneStatusLabel(m.status)}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{copy.subtitle}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums pt-0.5">
                    {m.scheduledDate && (
                      <span>
                        Lịch dự kiến:{' '}
                        <strong className="text-ink">{formatIsoDateVi(m.scheduledDate)}</strong>
                      </span>
                    )}
                    {isFutureLocked && m.opensOnDate && (
                      <span className="inline-flex items-center gap-1 font-semibold text-brand">
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Mở từ {formatIsoDateVi(m.opensOnDate)}</span>
                      </span>
                    )}
                    {m.achievedDate && (
                      <span>
                        {m.phase === 'T0' ? 'Hoàn thành T0:' : 'Ngày đạt:'}{' '}
                        <strong className="text-ok">{formatIsoDateVi(m.achievedDate)}</strong>
                      </span>
                    )}
                    {m.latestAttemptDate && m.latestAttemptDate !== m.achievedDate && (
                      <span>
                        Làm gần nhất:{' '}
                        <strong className="text-ink">{formatIsoDateVi(m.latestAttemptDate)}</strong>
                      </span>
                    )}
                    <span>Số lượt gắn mốc: {m.attemptIds.length}</span>
                    {m.bestIndependentScore !== null && (
                      <span className="text-ink font-semibold">
                        Điểm độc lập cao nhất (tự đối chiếu): {m.bestIndependentScore}/
                        {lesson.review.maxScore}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {m.passedIndependent && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-ok">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Đạt độc lập</span>
                    </span>
                  )}
                  {m.phase === 'T0' ? (
                    m.eligibleNow && (
                      <button
                        type="button"
                        disabled={Boolean(activeDraftLock)}
                        onClick={() => onStartQuizForPhase('T0')}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-brand/35 bg-surface px-3.5 text-xs sm:text-sm font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                        <span>Làm T0</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={!m.eligibleNow || Boolean(activeDraftLock)}
                      onClick={() => {
                        if (!m.eligibleNow) return;
                        onStartQuizForPhase(m.phase);
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-brand/35 bg-surface px-3.5 text-xs sm:text-sm font-semibold text-brand hover:bg-brand hover:text-white disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                    >
                      {isFutureLocked ? (
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {isFutureLocked && m.opensOnDate
                          ? `Mở từ ${formatIsoDateVi(m.opensOnDate)}`
                          : !m.eligibleNow
                          ? 'Chưa chốt ngày bắt đầu'
                          : m.attemptIds.length > 0
                          ? `Làm lại ${m.phase}`
                          : `Làm bài ${m.phase}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Multi-version history preservation note */}
      {olderVersionKeys.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-xs text-muted flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
          <span>
            Trình duyệt vẫn đang bảo toàn {olderVersionKeys.length} bản ghi lịch sử của phiên bản nội
            dung cũ hơn cho bài {lesson.id} (tách riêng theo <code className="font-mono">contentVersion</code>, không ghi đè và không cộng vào điểm phiên bản hiện tại).
          </span>
        </div>
      )}

      {/* Full append-only quiz history */}
      {studyRecord.quizAttempts.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink">
              Nhật ký các lượt tự kiểm đã chốt ({studyRecord.quizAttempts.length} lượt)
            </h3>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {[...studyRecord.quizAttempts].reverse().map((attempt) => (
              <li
                key={attempt.attemptId}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-ink tabular-nums">
                    Mốc {attempt.phase} · {attempt.score}/{attempt.maxScore} điểm (tự đối chiếu)
                  </div>
                  <div className="text-xs text-muted tabular-nums">
                    Ngày chốt: {formatIsoDateVi(attempt.finalizedLocalDate)} (
                    {new Date(attempt.finalizedAt).toLocaleTimeString('vi-VN')})
                    {attempt.assisted && ' · Có trợ giúp (assisted)'}
                    {attempt.hasCriticalError && ' · Có lỗi trọng yếu'}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    attempt.phase === 'T0' || attempt.phase === 'extra'
                      ? 'text-muted'
                      : attempt.passedIndependent
                      ? 'text-ok'
                      : 'text-warn'
                  }`}
                >
                  {attempt.phase === 'T0'
                    ? 'Đầu vào (không tính đạt)'
                    : attempt.phase === 'extra'
                    ? 'Luyện thêm (không tính mốc)'
                    : attempt.passedIndependent
                    ? 'Đạt độc lập'
                    : 'Chưa đạt độc lập'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
