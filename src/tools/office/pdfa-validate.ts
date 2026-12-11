/**
 * Ticket 13 structural checks for the declared PDF/A-2b profile.
 *
 * The LibreOffice WASM engine exports the archival copy; this module verifies
 * the export structurally before it is offered as a download: a PDF 1.7
 * header, an XMP packet carrying pdfaid markers, and an OutputIntents array.
 * Anything missing any of these is an honest failure, never a download.
 *
 * Pure byte/string work with no DOM or engine imports so Playwright specs can
 * import it directly and verify the honest-failure path independently.
 */

/** The single declared V1 archival profile (see docs/research/office-engine-evaluation.md). */
export const PDFA_PROFILE = 'PDF/A-2b' as const;

function latin1(bytes: Uint8Array): string {
  let text = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    text += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return text;
}

/**
 * Returns a list of missing structural markers. Empty means the bytes look
 * like a PDF/A-2b export. This is a structural check only: external
 * conformance evidence (veraPDF CLI) runs in CI, where Java is available.
 */
export function validatePdfA2bStructure(bytes: Uint8Array): string[] {
  const issues: string[] = [];
  if (bytes.length < 8 || latin1(bytes.subarray(0, 8)) !== '%PDF-1.7') {
    issues.push('missing PDF 1.7 header');
  }
  const text = latin1(bytes);
  if (!text.includes('OutputIntents')) {
    issues.push('missing OutputIntents');
  }
  if (!text.toLowerCase().includes('pdfaid')) {
    issues.push('missing XMP pdfaid markers');
  }
  return issues;
}
