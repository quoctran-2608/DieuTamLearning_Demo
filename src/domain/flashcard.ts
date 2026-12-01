import type { FlashcardItem } from '../content/types';

export type FlashcardRating = 'remembered' | 'needs_review';

/**
 * Deterministically orders flashcards so cards rated "needs_review" come first,
 * followed by unrated cards, followed by "remembered" cards, preserving original
 * relative order within each bucket. Zero randomness or AI.
 */
export function orderFlashcardsDeterministically(
  cards: FlashcardItem[],
  ratings: Record<string, FlashcardRating>
): FlashcardItem[] {
  const priority = (card: FlashcardItem): number => {
    const rating = ratings[card.id];
    if (rating === 'needs_review') return 0;
    if (!rating) return 1;
    return 2;
  };

  return cards
    .map((card, index) => ({ card, index, prio: priority(card) }))
    .sort((a, b) => (a.prio !== b.prio ? a.prio - b.prio : a.index - b.index))
    .map((entry) => entry.card);
}
