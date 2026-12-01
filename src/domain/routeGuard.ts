import type { AppRoute } from '../ui/router';

export interface ActiveDraftLock {
  kind: 'quiz' | 'practice';
  lessonId: string;
  attemptId: string;
  assisted: boolean;
}

export type RouteGuardDecision =
  | { decision: 'allow' }
  | {
      decision: 'intercept';
      lockedRoute: Extract<AppRoute, { name: 'lesson' }>;
      attemptedRoute: AppRoute;
    };

export function getLockedRouteForDraft(
  draft: ActiveDraftLock
): Extract<AppRoute, { name: 'lesson' }> {
  return {
    name: 'lesson',
    lessonId: draft.lessonId,
    tab: draft.kind === 'quiz' ? 'trac-nghiem' : 'thuc-hanh',
  };
}

export function routesEqual(a: AppRoute, b: AppRoute): boolean {
  if (a.name !== b.name) return false;
  if (a.name === 'course' && b.name === 'course') return a.courseId === b.courseId;
  if (a.name === 'lesson' && b.name === 'lesson') {
    return a.lessonId === b.lessonId && a.tab === b.tab;
  }
  return true;
}

/**
 * Pure centralized route guard covering ALL internal navigation vectors:
 * buttons, tabs, drawer, direct hash edits, browser back/forward, deep links, reload.
 *
 * Rules:
 * - No active unsubmitted draft -> allow.
 * - Navigating to the exact locked draft route -> allow.
 * - Draft already marked assisted=true -> allow (learner can consult help & return; assisted never reverts to false).
 * - Unsubmitted draft with assisted=false -> intercept and pin to lockedRoute until user confirms assisted exit.
 */
export function evaluateRouteGuard(
  targetRoute: AppRoute,
  activeDraft: ActiveDraftLock | null
): RouteGuardDecision {
  if (!activeDraft) {
    return { decision: 'allow' };
  }

  const lockedRoute = getLockedRouteForDraft(activeDraft);
  if (routesEqual(targetRoute, lockedRoute)) {
    return { decision: 'allow' };
  }

  if (activeDraft.assisted) {
    return { decision: 'allow' };
  }

  return {
    decision: 'intercept',
    lockedRoute,
    attemptedRoute: targetRoute,
  };
}
