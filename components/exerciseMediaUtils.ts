import React from 'react';
import { Exercise } from '../types';

const YT_MAXRES_FAILED_KEY = 'yt_maxres_failed_v1';

const loadMaxResFailedCache = (): Record<string, true> => {
  try {
    const raw = localStorage.getItem(YT_MAXRES_FAILED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const ytMaxResFailedCache: Record<string, true> = typeof window !== 'undefined' ? loadMaxResFailedCache() : {};

let ytCachePersistTimer: number | null = null;
const markMaxResFailed = (src: string) => {
  const match = src.match(/img\.youtube\.com\/vi\/([\w-]{11})\/maxresdefault\.jpg/i);
  if (!match) return;
  const [, videoId] = match;
  if (ytMaxResFailedCache[videoId]) return;
  ytMaxResFailedCache[videoId] = true;
  try {
    if (ytCachePersistTimer) window.clearTimeout(ytCachePersistTimer);
    ytCachePersistTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(YT_MAXRES_FAILED_KEY, JSON.stringify(ytMaxResFailedCache));
      } catch {}
    }, 400);
  } catch {}
};

// Optimizes Cloudinary & Unsplash URLs so day cover photos load fast on mobile
export const optimizeImageUrl = (url: string | undefined, maxWidth = 800): string => {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('data:')) return trimmed;

  if (
    trimmed.includes('res.cloudinary.com') &&
    trimmed.includes('/image/upload/') &&
    !/\/image\/upload\/[^/]*(?:f_auto|q_auto|w_)/.test(trimmed)
  ) {
    return trimmed.replace('/image/upload/', `/image/upload/f_auto,q_auto:good,w_${maxWidth},c_limit/`);
  }

  if (trimmed.includes('images.unsplash.com')) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('q', '75');
      parsed.searchParams.set('w', String(maxWidth));
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  return trimmed;
};

// Detects vertical (9:16) YouTube Shorts
export const isYouTubeShort = (url: string | undefined): boolean => {
  if (!url) return false;
  return url.includes('/shorts/');
};

// Helper to extract YouTube video ID and 16:9 black-bar-free thumbnail
// 'fast' uses mqdefault (320x180, true 16:9, ~12KB, never 404s)
// 'hd' uses maxresdefault (1280x720, true 16:9) and falls back directly to mqdefault (skipping 4:3 hqdefault which has black bars)
export const getYouTubeThumbnail = (url: string | undefined, quality: 'fast' | 'hd' = 'fast'): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?(?:.*&)?v=|shorts\/))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    if (quality === 'hd' && !isYouTubeShort(trimmed) && !ytMaxResFailedCache[videoId]) {
      return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
    }
    return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
  }
  return null;
};

// Helper to get exercise cover image (prefers YouTube thumbnail)
export const getExerciseCoverImage = (libEx?: Exercise, quality: 'fast' | 'hd' = 'fast'): string => {
  if (!libEx) return '';
  const ytThumb = getYouTubeThumbnail(libEx.videoUrl, quality);
  if (ytThumb) return ytThumb;
  return '';
};

// Helper when image loads: YouTube returns a 120x90 placeholder JPEG when maxresdefault is missing.
export const onYTThumbLoad = () =>
  (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth <= 120) {
      if (img.src.includes('/maxresdefault.jpg')) {
        markMaxResFailed(img.src);
        img.src = img.src.replace('/maxresdefault.jpg', '/mqdefault.jpg');
      } else if (img.src.includes('/hqdefault.jpg')) {
        img.src = img.src.replace('/hqdefault.jpg', '/mqdefault.jpg');
      } else {
        img.style.display = 'none';
      }
    }
  };

// Fallback handler: skips 4:3 hqdefault (which adds top/bottom black bars) and swaps straight to 16:9 mqdefault
export const onYTThumbError = () =>
  (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.src.includes('/maxresdefault.jpg')) {
      markMaxResFailed(img.src);
      img.src = img.src.replace('/maxresdefault.jpg', '/mqdefault.jpg');
    } else if (img.src.includes('/hqdefault.jpg')) {
      img.src = img.src.replace('/hqdefault.jpg', '/mqdefault.jpg');
    } else {
      img.style.display = 'none';
    }
  };

// Helper to convert any video URL into an embedded player
export const getEmbedVideo = (url: string | undefined, autoPlay = false): { type: 'youtube' | 'vimeo' | 'direct' | 'link'; src: string; thumbnail?: string | null } | null => {
  if (!url) return null;
  const trimmed = url.trim();

  // YouTube match
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?(?:.*&)?v=|shorts\/))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    return {
      type: 'youtube',
      src: `https://www.youtube.com/embed/${videoId}?autoplay=${autoPlay ? 1 : 0}&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&controls=1&showinfo=0&disablekb=1`,
      thumbnail: getYouTubeThumbnail(trimmed, 'hd')
    };
  }

  // Vimeo match
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      thumbnail: null,
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=${autoPlay ? 1 : 0}`
    };
  }

  // Direct MP4 / WebM
  if (/\.(mp4|webm|ogg|mov)(?:\?.*)?$/i.test(trimmed)) {
    return {
      type: 'direct',
      thumbnail: null,
      src: trimmed
    };
  }

  return {
    type: 'link',
    thumbnail: null,
    src: trimmed
  };
};
