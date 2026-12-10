export type CompressLevel = 'basic' | 'moderate' | 'strong';

export interface CompressLevelSettings {
  level: Exclude<CompressLevel, 'basic'>;
  label: string;
  /** Long-edge cap in pixels for rebuilt page images. */
  maxSide: number;
  /** JPEG quality for rebuilt page images. */
  quality: number;
}

export const COMPRESS_LEVELS: Record<Exclude<CompressLevel, 'basic'>, CompressLevelSettings> = {
  moderate: { level: 'moderate', label: 'Moderate', maxSide: 1700, quality: 0.78 },
  strong: { level: 'strong', label: 'Strong', maxSide: 1100, quality: 0.62 },
};

export function parseCompressLevel(value: unknown): CompressLevel {
  return value === 'moderate' || value === 'strong' ? value : 'basic';
}
