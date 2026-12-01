import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileText,
  RotateCcw,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import {
  orderFlashcardsDeterministically,
  type FlashcardRating,
} from '../../domain/flashcard';

interface LessonFlashcardTabProps {
  lesson: LessonPackage;
  ratings: Record<string, FlashcardRating>;
  onRateCard: (cardId: string, rating: FlashcardRating) => void;
  onOpenReference: (refId: string) => void;
}

export const LessonFlashcardTab: React.FC<LessonFlashcardTabProps> = ({
  lesson,
  ratings,
  onRateCard,
  onOpenReference,
}) => {
  // Ordered queue updates when learner starts a new round so current card doesn't jump mid-view
  const [deckIds, setDeckIds] = React.useState<string[]>(() =>
    orderFlashcardsDeterministically(lesson.flashcards, ratings).map((c) => c.id)
  );
  const [currentIndex, setCurrentIndex] = React.useState<number>(0);
  const [isFlipped, setIsFlipped] = React.useState<boolean>(false);

  React.useEffect(() => {
    setDeckIds(orderFlashcardsDeterministically(lesson.flashcards, ratings).map((c) => c.id));
    setCurrentIndex(0);
    setIsFlipped(false);
    // Reset only when lesson changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  if (lesson.flashcards.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">Thẻ ghi nhớ (Flashcard)</h2>
        <p className="mt-2 text-muted">Gói bài học này chưa có thẻ ghi nhớ.</p>
      </section>
    );
  }

  const cardById = new Map(lesson.flashcards.map((c) => [c.id, c]));
  const orderedCards = deckIds
    .map((id) => cardById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const currentCard = orderedCards[currentIndex] ?? orderedCards[0];
  const currentRating = ratings[currentCard.id];
  const resolvedRefs = resolveLessonReferences(lesson, currentCard.refs);

  const rememberedCount = lesson.flashcards.filter(
    (c) => ratings[c.id] === 'remembered'
  ).length;
  const needsReviewCount = lesson.flashcards.filter(
    (c) => ratings[c.id] === 'needs_review'
  ).length;

  const goToIndex = (nextIdx: number) => {
    setCurrentIndex(nextIdx);
    setIsFlipped(false);
  };

  const handleRate = (rating: FlashcardRating) => {
    onRateCard(currentCard.id, rating);
    if (currentIndex < orderedCards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setIsFlipped(false);
    }
  };

  const handleRestartPrioritizedRound = () => {
    const nextDeck = orderFlashcardsDeterministically(lesson.flashcards, ratings).map((c) => c.id);
    setDeckIds(nextDeck);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-brand">
              Luyện nhớ chủ động · Xếp ưu tiên thẻ “Chưa nhớ” lên trước
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-ink">
              Thẻ ghi nhớ ({currentIndex + 1}/{orderedCards.length})
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted tabular-nums">
              <span className="text-ok font-semibold">Đã nhớ: {rememberedCount}/{lesson.flashcards.length}</span>
              <span aria-hidden="true">·</span>
              <span className="text-warn font-semibold">Chưa nhớ: {needsReviewCount}</span>
              <span aria-hidden="true">·</span>
              <span>Chưa đánh giá: {lesson.flashcards.length - rememberedCount - needsReviewCount}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRestartPrioritizedRound}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Xếp lại vòng ôn (Chưa nhớ trước)</span>
          </button>
        </div>

        {/* Active Card Surface — Back ONLY mounts/renders after explicit flip action */}
        <div className="rounded-2xl border border-line bg-surface-subtle p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="font-mono font-semibold text-brand">
              Thẻ {currentCard.id} ({currentIndex + 1}/{orderedCards.length})
            </span>
            {currentRating && (
              <span
                className={
                  currentRating === 'remembered'
                    ? 'font-semibold text-ok'
                    : 'font-semibold text-warn'
                }
              >
                Trạng thái hiện tại: {currentRating === 'remembered' ? 'Đã nhớ' : 'Chưa nhớ'}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-muted">Câu hỏi mặt trước</div>
            <p className="text-xl sm:text-2xl font-bold leading-snug text-ink">
              {currentCard.front}
            </p>
          </div>

          {!isFlipped ? (
            <div className="pt-2 space-y-3">
              <p className="text-sm text-muted">
                Tự nói thành lời hoặc nhẩm lại câu trả lời trước khi lật mặt sau.
              </p>
              <button
                type="button"
                onClick={() => setIsFlipped(true)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Lật xem đáp án mặt sau</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5 pt-4 border-t border-line">
              <div className="rounded-xl border border-ok/25 bg-surface p-4 sm:p-5 space-y-2">
                <div className="text-xs font-semibold text-ok">Đáp án mặt sau (từ gói dữ liệu)</div>
                <p className="text-base sm:text-[17px] leading-relaxed text-ink">
                  {currentCard.back}
                </p>
              </div>

              {/* Source refs for this flashcard */}
              {resolvedRefs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-muted">Căn cứ đối chiếu:</div>
                  <div className="flex flex-wrap gap-2">
                    {resolvedRefs.map((item) => (
                      <button
                        key={item.reference.id}
                        type="button"
                        onClick={() => onOpenReference(item.reference.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-left text-xs sm:text-sm font-medium text-ink hover:border-brand/50 hover:text-brand transition-colors"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                        <span>{item.reference.locator}</span>
                        <span className="text-muted font-normal">({item.kindLabel})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rating controls */}
              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-muted">Tự đánh giá mức nhớ của bạn:</div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleRate('needs_review')}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-warn-border bg-warn-soft px-4 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>Chưa nhớ (ưu tiên ôn lại)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate('remembered')}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-ok/35 bg-ok-soft px-4 text-sm font-semibold text-ok hover:bg-ok hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Đã nhớ</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Navigation footer */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => goToIndex(currentIndex - 1)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Thẻ trước</span>
          </button>

          <div className="flex items-center gap-1.5" role="group" aria-label="Chọn thẻ theo số thứ tự">
            {orderedCards.map((c, idx) => {
              const r = ratings[c.id];
              const isActive = idx === currentIndex;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`min-h-[40px] min-w-[40px] rounded-xl text-xs font-bold tabular-nums transition-colors ${
                    isActive
                      ? 'bg-brand text-white'
                      : r === 'remembered'
                      ? 'border border-ok/35 bg-ok-soft text-ok'
                      : r === 'needs_review'
                      ? 'border border-warn-border bg-warn-soft text-warn'
                      : 'border border-line bg-surface-subtle text-ink hover:bg-brand-soft/50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={currentIndex >= orderedCards.length - 1}
            onClick={() => goToIndex(currentIndex + 1)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <span>Thẻ tiếp</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-muted">
          Lưu ý: Thẻ ghi nhớ dùng để luyện nhớ chủ động (tự đánh giá), không tính thay cho lượt tự kiểm tra độc lập hoặc chứng nhận đạt bài học.
        </p>
      </section>
    </div>
  );
};
