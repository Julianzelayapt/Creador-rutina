import React from 'react';
import { Exercise } from '../types';

const YT_THUMB_CACHE_KEY = 'yt_resolved_thumb_v1';

const loadYTThumbCache = (): Record<string, string> => {
  try {
    const raw = localStorage.getItem(YT_THUMB_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const ytThumbCache: Record<string, string> = typeof window !== 'undefined' ? loadYTThumbCache() : {};

let ytCachePersistTimer: number | null = null;
const saveResolvedYTThumb = (src: string) => {
  const match = src.match(/img\.youtube\.com\/vi\/([\w-]{11})\/([^/?#]+)/i);
  if (!match) return;
  const [, videoId] = match;
  if (ytThumbCache[videoId] === src) return;
  ytThumbCache[videoId] = src;
  try {
    if (ytCachePersistTimer) window.clearTimeout(ytCachePersistTimer);
    ytCachePersistTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(YT_THUMB_CACHE_KEY, JSON.stringify(ytThumbCache));
      } catch {}
    }, 500);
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

// Helper to extract YouTube video ID and fast-loading thumbnail
export const getYouTubeThumbnail = (url: string | undefined): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?(?:.*&)?v=|shorts\/))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    if (ytThumbCache[videoId]) {
      return ytThumbCache[videoId];
    }
    // hqdefault (480x360, ~20KB) exists on virtually all videos & Shorts and avoids maxresdefault 404 round-trips
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }
  return null;
};

// Helper to get exercise cover image (prefers YouTube thumbnail)
export const getExerciseCoverImage = (libEx?: Exercise): string => {
  if (!libEx) return '';
  const ytThumb = getYouTubeThumbnail(libEx.videoUrl);
  if (ytThumb) return ytThumb;
  return '';
};

// Helper when image loads: YouTube returns a 120x90 placeholder JPEG when a resolution is missing.
export const onYTThumbLoad = () =>
  (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth <= 120) {
      if (img.src.includes('/maxresdefault.jpg')) {
        img.src = img.src.replace('/maxresdefault.jpg', '/hqdefault.jpg');
      } else if (img.src.includes('/hqdefault.jpg')) {
        img.src = img.src.replace('/hqdefault.jpg', '/mqdefault.jpg');
      } else {
        img.style.display = 'none';
      }
    } else {
      saveResolvedYTThumb(img.src);
    }
  };

// Fallback handler: cascades gracefully maxresdefault -> hqdefault -> mqdefault -> hide
export const onYTThumbError = () =>
  (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.src.includes('/maxresdefault.jpg')) {
      img.src = img.src.replace('/maxresdefault.jpg', '/hqdefault.jpg');
    } else if (img.src.includes('/hqdefault.jpg')) {
      img.src = img.src.replace('/hqdefault.jpg', '/mqdefault.jpg');
    } else {
      img.style.display = 'none';
    }
  };

// Helper to convert any video URL into an embedded player
export const getEmbedVideo = (url: string | undefined): { type: 'youtube' | 'vimeo' | 'direct' | 'link'; src: string; thumbnail?: string | null } | null => {
  if (!url) return null;
  const trimmed = url.trim();

  // YouTube match
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?(?:.*&)?v=|shorts\/))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    return {
      type: 'youtube',
      src: `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&controls=1&showinfo=0&disablekb=1`,
      thumbnail: ytThumbCache[videoId] || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
    };
  }

  // Vimeo match
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      thumbnail: null,
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`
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
