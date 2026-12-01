import type { LessonTabId } from '../content/types';

export type AppRoute =
  | { name: 'home' }
  | { name: 'course'; courseId: string }
  | { name: 'lesson'; lessonId: string; tab: LessonTabId }
  | { name: 'review' }
  | { name: 'settings' };

const VALID_TABS = new Set<LessonTabId>([
  'bai-giang',
  'video',
  'so-do',
  'vi-du',
  'flashcard',
  'trac-nghiem',
  'thuc-hanh',
  'on-tap',
  'tra-cuu',
]);

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#/, '').replace(/^\/+/, '').trim();
  if (!cleaned) {
    return { name: 'home' };
  }

  const segments = cleaned.split('/').map((s) => decodeURIComponent(s));

  if (segments[0] === 'course' && segments[1]) {
    return { name: 'course', courseId: segments[1] };
  }

  if (segments[0] === 'lesson' && segments[1]) {
    const rawTab = segments[2] as LessonTabId | undefined;
    const tab: LessonTabId = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'bai-giang';
    return { name: 'lesson', lessonId: segments[1], tab };
  }

  if (segments[0] === 'review') {
    return { name: 'review' };
  }

  if (segments[0] === 'settings') {
    return { name: 'settings' };
  }

  return { name: 'home' };
}

export function buildHashPath(route: AppRoute): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'course':
      return `#/course/${encodeURIComponent(route.courseId)}`;
    case 'lesson':
      return `#/lesson/${encodeURIComponent(route.lessonId)}/${encodeURIComponent(route.tab)}`;
    case 'review':
      return '#/review';
    case 'settings':
      return '#/settings';
  }
}
