const mb = 1024 * 1024;

export const pdfLimits = {
  fileBytes: 20 * mb,
  totalBytes: 50 * mb,
  outputBytes: 80 * mb,
  pages: 100,
  mergeFiles: 12,
  imageFiles: 30,
  imageBytes: 10 * mb,
  imagePixels: 24_000_000,
  imageSide: 8_192,
  exports: 30,
  printPages: 30,
} as const;

export const watermarkOpacity = { min: 1, max: 100, initial: 30 } as const;

export const pageImageRender = { scale: 2, maxSide: 4_000, maxPixels: 16_000_000 } as const;

export const pdfAccept = '.pdf,application/pdf';
export const imageAccept = '.jpg,.jpeg,.png,image/jpeg,image/png';
export const extendedImageAccept = '.jpg,.jpeg,.png,.bmp,.gif,.webp,.heic,.heif,.tif,.tiff,image/jpeg,image/png,image/bmp,image/gif,image/webp,image/heic,image/heif,image/tiff';
export const singlePdfLimits = 'One PDF (.pdf), up to 20 MB and 100 pages.';
export const mergeLimits = '2–12 PDFs (.pdf), up to 20 MB per file, 50 MB and 100 pages combined.';
export const imageLimits = '1–30 still JPEG or PNG images, up to 10 MB each and 50 MB combined. Each image may have up to 24 megapixels and 8,192 pixels per side.';
