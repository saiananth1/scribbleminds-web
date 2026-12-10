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
