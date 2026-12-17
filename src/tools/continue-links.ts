/**
 * Shared continue-in-tool targets for Phase 1 result screens.
 *
 * Links navigate to the public or app tool pages without carrying file
 * bytes (blob handoff is explicitly out of scope). Original Scribbleminds
 * wording; adapted interaction pattern only.
 */

export interface ContinueTarget {
  slug: string;
  label: string;
  /** Catalog category used for public-route hrefs. */
  category: 'pdf' | 'image';
}

const PDF_CONTINUE: readonly ContinueTarget[] = [
  { slug: 'compress-pdf', label: 'Compress PDF', category: 'pdf' },
  { slug: 'merge-pdf', label: 'Merge PDFs', category: 'pdf' },
  { slug: 'split-pdf', label: 'Split PDF', category: 'pdf' },
  { slug: 'protect-pdf', label: 'Protect PDF', category: 'pdf' },
  { slug: 'sign-pdf', label: 'Sign PDF', category: 'pdf' },
];

const IMAGE_CONTINUE: readonly ContinueTarget[] = [
  { slug: 'compress-image', label: 'Compress Image', category: 'image' },
  { slug: 'resize-image', label: 'Resize Image', category: 'image' },
  { slug: 'images-to-pdf', label: 'Images to PDF', category: 'pdf' },
];

/** Image outputs chain into image tools; everything else chains into PDF tools. */
export function continueTargetsFor(outputs: readonly { blob: Blob }[]): readonly ContinueTarget[] {
  const [first] = outputs;
  if (first && first.blob.type.startsWith('image/')) return IMAGE_CONTINUE;
  return PDF_CONTINUE;
}

/**
 * Scan workspace follow-ups: the scanned PDF chains into the searchable-text
 * path plus border/rotation/compression follow-ups. Plain navigation, no
 * blob handoff. Shared here so pdf/workspace.ts renders the same list as the
 * rest of the result screens instead of hard-coding its own copy.
 */
export const scanContinueTargets: readonly ContinueTarget[] = [
  { slug: 'pdf-ocr', label: 'Make searchable (OCR)', category: 'pdf' },
  { slug: 'crop-pdf-pages', label: 'Crop borders', category: 'pdf' },
  { slug: 'rotate-pdf-pages', label: 'Rotate pages', category: 'pdf' },
  { slug: 'compress-pdf', label: 'Compress PDF', category: 'pdf' },
];

/**
 * Multi-photo workspace follow-ups: combine, shrink, or reorder the built
 * PDF. Shared for the same reason as the scan list above.
 */
export const imagesContinueTargets: readonly ContinueTarget[] = [
  { slug: 'merge-pdf', label: 'Merge PDFs', category: 'pdf' },
  { slug: 'compress-pdf', label: 'Compress PDF', category: 'pdf' },
  { slug: 'organize-pdf', label: 'Reorder pages', category: 'pdf' },
];

/**
 * Compress result follow-ups in competitor-informed order: the five
 * suggested tools first, then every other implemented PDF tool. Rows
 * navigate to the corresponding app or public tool page with no file-byte
 * carry-over. Unimplemented competitor rows (Annotate, Edit Text, Request
 * Signatures, AI tools, Office conversions, PDF/A) are omitted entirely.
 */
export const compressContinueTargets: readonly ContinueTarget[] = [
  { slug: 'merge-pdf', label: 'Merge', category: 'pdf' },
  { slug: 'pdf-converter', label: 'PDF Converter', category: 'pdf' },
  { slug: 'sign-pdf', label: 'Sign', category: 'pdf' },
  { slug: 'rotate-pdf-pages', label: 'Rotate', category: 'pdf' },
  { slug: 'split-pdf', label: 'Split', category: 'pdf' },
  { slug: 'compress-pdf', label: 'Compress', category: 'pdf' },
  { slug: 'protect-pdf', label: 'Protect', category: 'pdf' },
  { slug: 'unlock-pdf', label: 'Unlock', category: 'pdf' },
  { slug: 'flatten-pdf', label: 'Flatten', category: 'pdf' },
  { slug: 'watermark-pdf', label: 'Watermark', category: 'pdf' },
  { slug: 'number-pdf-pages', label: 'Number Pages', category: 'pdf' },
  { slug: 'crop-pdf-pages', label: 'Crop', category: 'pdf' },
  { slug: 'delete-pdf-pages', label: 'Delete Pages', category: 'pdf' },
  { slug: 'extract-pdf-pages', label: 'Extract Pages', category: 'pdf' },
  { slug: 'fill-pdf-form', label: 'Fill PDF Form', category: 'pdf' },
  { slug: 'pdf-ocr', label: 'Make PDF Searchable', category: 'pdf' },
  { slug: 'pdf-to-jpg', label: 'PDF to JPG', category: 'pdf' },
  { slug: 'pdf-to-png', label: 'PDF to PNG', category: 'pdf' },
  { slug: 'images-to-pdf', label: 'Images to PDF', category: 'pdf' },
  { slug: 'scan-to-pdf', label: 'Scan to PDF', category: 'pdf' },
  { slug: 'pdf-viewer', label: 'PDF Viewer', category: 'pdf' },
];

/** First five compress follow-ups shown before "Show more". */
export const compressContinuePrimary = compressContinueTargets.slice(0, 5);

export const headerFooterContinueTargets: readonly ContinueTarget[] = [
  { slug: 'number-pdf-pages', label: 'Number pages', category: 'pdf' },
  { slug: 'pdf-bates', label: 'Bates numbering', category: 'pdf' },
  { slug: 'pdf-add-date', label: 'Stamp date', category: 'pdf' },
  { slug: 'compress-pdf', label: 'Compress PDF', category: 'pdf' },
];

export function continueHref(target: ContinueTarget, isApp: boolean): string {
  if (isApp) return `/app/${target.slug}/`;
  return `/${target.category}-tools/${target.slug}/`;
}

/** Renderable in a plain <img> tag across target browsers (TIFF is not). */
export function isThumbnailRenderable(mime: string): boolean {
  return (
    mime === 'image/png'
    || mime === 'image/jpeg'
    || mime === 'image/webp'
    || mime === 'image/avif'
    || mime === 'image/gif'
  );
}
