import type { LegacyDriveVideo, LessonVideo, YouTubeVideo } from '../content/types';

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function isYouTubeVideo(video: LessonVideo): video is YouTubeVideo {
  return video !== null && 'provider' in video && video.provider === 'youtube';
}

export function isLegacyDriveVideo(video: LessonVideo): video is LegacyDriveVideo {
  return video !== null && 'driveFileId' in video && !('provider' in video);
}

export function isValidYouTubeVideoId(videoId: string): boolean {
  return YOUTUBE_ID_REGEX.test(videoId);
}

export function expectedYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/**
 * Builds the privacy-enhanced YouTube embed URL dynamically from a validated videoId.
 * Never hardcodes a video URL in UI components.
 */
export function buildYouTubeEmbedUrl(videoId: string): string | null {
  if (!isValidYouTubeVideoId(videoId)) {
    return null;
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

export function isSafeHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
