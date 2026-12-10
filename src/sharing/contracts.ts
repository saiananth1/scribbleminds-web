export const shareMaxMiB = 10;
export const shareMaxBytes = shareMaxMiB * 1024 * 1024;

export const shareFormats = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
} as const;
export type ShareMime = keyof typeof shareFormats;
export const shareAccept = Object.values(shareFormats).flat().join(',');
export const shareFormatLabel = 'PDF, JPG, PNG, GIF, WebP, or AVIF';

export const expiryPresets = {
  '24h': '24 hours', '48h': '48 hours', '72h': '72 hours',
  '7d': '7 days', '14d': '14 days', '30d': '30 days', '3m': '3 months',
} as const;
export type ExpiryPreset = keyof typeof expiryPresets;

export const unavailableShare = 'This file is unavailable. Check that you’re signed in with the email it was shared with, or contact the sender.';
const sharePathPattern = /^\/shared\/[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43}\/$/;
const appPathPattern = /^\/app\/(?:(?:documents|sign-in|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)\/)?$/;

export function signInDestination(candidate: string | null, fallback = '/shared-files/') {
  if (candidate && (sharePathPattern.test(candidate) || appPathPattern.test(candidate))) return candidate;
  return fallback;
}

export function signInUrl(next: string, base = '/sign-in/') {
  const fallback = base.startsWith('/app/') ? '/app/documents/' : '/shared-files/';
  return `${base}?next=${encodeURIComponent(signInDestination(next, fallback))}`;
}

export function documentsDestination(candidate: FormDataEntryValue | null) {
  return candidate === '/app/documents/' ? '/app/documents/' : '/shared-files/';
}
