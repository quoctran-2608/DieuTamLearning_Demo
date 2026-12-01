import type {
  LessonPackage,
  LegalStatus,
  LearningStatus,
  PublicationStatus,
  TranscriptStatus,
  VideoReviewStatus,
} from '../content/types';
import { isYouTubeVideo } from './video';

export interface GovernanceSummary {
  isInternalPilot: boolean;
  isPublicationBlocked: boolean;
  isLegalExpertApproved: boolean;
  needsLegalUpdate: boolean;
  legalLabel: string;
  learningLabel: string;
  publicationLabel: string;
  videoReviewLabel: string | null;
  transcriptLabel: string | null;
  headlineNotice: string;
}

const LEGAL_LABELS: Record<LegalStatus, string> = {
  unchecked: 'Chưa đối chiếu nguồn pháp lý',
  source_checked_not_expert_approved: 'Đã đối chiếu nguồn, chưa duyệt chuyên gia',
  expert_approved: 'Đã duyệt chuyên gia pháp lý',
  needs_update: 'Cần cập nhật pháp lý — tạm ngừng công bố',
};

const LEARNING_LABELS: Record<LearningStatus, string> = {
  internal_pilot: 'Thử nghiệm nội bộ (Internal Pilot)',
  approved_internal: 'Duyệt sử dụng nội bộ',
  retired: 'Đã ngừng sử dụng',
};

const PUBLICATION_LABELS: Record<PublicationStatus, string> = {
  blocked: 'Đang khóa xuất bản (Publication blocked)',
  approved: 'Đủ điều kiện xem xét xuất bản',
  published: 'Đã xuất bản',
};

const VIDEO_STATUS_LABELS: Record<VideoReviewStatus, string> = {
  unreviewed: 'Chưa đối chiếu video YouTube với bản MP4 gốc',
  visual_review_only: 'Chỉ kiểm hình ảnh (bản MP4 gốc)',
  approved_internal: 'Đã duyệt nội bộ',
  approved_public: 'Đã duyệt công khai',
};

const TRANSCRIPT_LABELS: Record<TranscriptStatus, string> = {
  missing: 'Chưa có / chưa duyệt lời thoại',
  available_unreviewed: 'Có lời thoại nhưng chưa duyệt',
  reviewed: 'Đã duyệt lời thoại',
};

/**
 * Computes strictly read-only governance metadata from the validated lesson package.
 * Never promotes internal/unreviewed/blocked statuses to approved.
 */
export function evaluateLessonGovernance(lesson: LessonPackage): GovernanceSummary {
  const isInternalPilot = lesson.status.learning === 'internal_pilot';
  const isLegalExpertApproved = lesson.status.legal === 'expert_approved';
  const needsLegalUpdate = lesson.status.legal === 'needs_update';
  const isPublicationBlocked =
    lesson.status.publication === 'blocked' || !isLegalExpertApproved || needsLegalUpdate;

  const videoReviewLabel = lesson.video ? VIDEO_STATUS_LABELS[lesson.video.status] : null;
  const transcriptLabel = lesson.video ? TRANSCRIPT_LABELS[lesson.video.transcriptStatus] : null;

  const parts: string[] = [];
  if (isInternalPilot) {
    parts.push('Bản học thử nội bộ');
  }
  if (!isLegalExpertApproved) {
    parts.push(LEGAL_LABELS[lesson.status.legal].toLowerCase());
  }
  if (lesson.video) {
    if (isYouTubeVideo(lesson.video)) {
      parts.push('video YouTube chưa đối chiếu và chưa duyệt lời thoại');
    } else {
      parts.push('nguồn video cũ chưa hỗ trợ phát trong bản pilot');
    }
  }
  if (isPublicationBlocked) {
    parts.push('xuất bản đang khóa');
  }

  const headlineNotice =
    parts.length > 0
      ? `${parts[0].charAt(0).toUpperCase()}${parts[0].slice(1)}${
          parts.length > 1 ? '; ' + parts.slice(1).join('; ') : ''
        }.`
      : 'Gói bài học đã được xác thực dữ liệu.';

  return {
    isInternalPilot,
    isPublicationBlocked,
    isLegalExpertApproved,
    needsLegalUpdate,
    legalLabel: LEGAL_LABELS[lesson.status.legal],
    learningLabel: LEARNING_LABELS[lesson.status.learning],
    publicationLabel: PUBLICATION_LABELS[lesson.status.publication],
    videoReviewLabel,
    transcriptLabel,
    headlineNotice,
  };
}

export function formatIsoDateVi(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}
