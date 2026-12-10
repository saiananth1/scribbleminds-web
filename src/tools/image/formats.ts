export const formats = {
  jpg: { label: 'JPG', accepts: ['.jpg', '.jpeg', '.jfif', '.jpe', 'image/jpeg'], mime: 'image/jpeg' },
  png: { label: 'PNG', accepts: ['.png', 'image/png'], mime: 'image/png' },
  webp: { label: 'WebP', accepts: ['.webp', 'image/webp'], mime: 'image/webp' },
  avif: { label: 'AVIF', accepts: ['.avif', 'image/avif'], mime: 'image/avif' },
  gif: { label: 'GIF', accepts: ['.gif', 'image/gif'], mime: 'image/gif' },
  tiff: { label: 'TIFF', accepts: ['.tif', '.tiff', 'image/tiff'], mime: 'image/tiff' },
  heic: { label: 'HEIC', accepts: ['.heic', '.heif', 'image/heic', 'image/heif'], mime: 'image/heic' },
  svg: { label: 'SVG', accepts: ['.svg', 'image/svg+xml'], mime: 'image/svg+xml' },
  psd: { label: 'PSD', accepts: ['.psd', 'image/vnd.adobe.photoshop'], mime: 'image/vnd.adobe.photoshop' },
  cr2: { label: 'CR2', accepts: ['.cr2', 'image/x-canon-cr2'], mime: 'image/x-canon-cr2' },
  dng: { label: 'DNG', accepts: ['.dng', 'image/x-adobe-dng'], mime: 'image/x-adobe-dng' },
  bmp: { label: 'BMP', accepts: ['.bmp', 'image/bmp', 'image/x-bmp'], mime: 'image/bmp' },
  ico: { label: 'ICO', accepts: ['.ico', 'image/x-icon', 'image/vnd.microsoft.icon'], mime: 'image/x-icon' },
  tga: { label: 'TGA', accepts: ['.tga', '.tpic', 'image/x-tga'], mime: 'image/x-tga' },
} as const;

export const basicInputs = ['jpg', 'png', 'webp', 'avif', 'gif', 'tiff', 'heic', 'bmp', 'tga'] as const;

export type InputFormat = keyof typeof formats;
export type OutputFormat = Exclude<InputFormat, 'heic' | 'svg' | 'psd' | 'dng' | 'cr2' | 'bmp' | 'ico' | 'tga'>;

export const maxInputBytes = 16 * 1024 * 1024;
export const maxDimension = 4096;
export const maxPixels = 12_500_000;
export const maxFrames = 48;
export const maxAnimationPixels = 12_000_000;
export const maxBackgroundPixels = 4_000_000;

export const limitsNote = 'Images can have up to 4,096 pixels on either side and 12.5 megapixels.';
export const frameNote = 'Animations can have up to 48 frames and 12 million pixels across all full-size frames.';
export const colorNote = 'Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed.';
