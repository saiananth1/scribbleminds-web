export type CompressLevel = 'basic' | 'moderate' | 'strong';

export interface CompressLevelSettings {
  level: Exclude<CompressLevel, 'basic'>;
  label: string;
  /** Long-edge cap in pixels for embedded images. */
  maxSide: number;
  /** Target pixels per inch at the largest placement on the page. */
  ppi: number;
  /** JPEG quality for embedded images. */
  quality: number;
}

export const COMPRESS_LEVELS: Record<Exclude<CompressLevel, 'basic'>, CompressLevelSettings> = {
  moderate: { level: 'moderate', label: 'Moderate', maxSide: 1700, ppi: 150, quality: 0.78 },
  strong: { level: 'strong', label: 'Strong', maxSide: 1100, ppi: 100, quality: 0.62 },
};

export function parseCompressLevel(value: unknown): CompressLevel {
  return value === 'moderate' || value === 'strong' ? value : 'basic';
}
