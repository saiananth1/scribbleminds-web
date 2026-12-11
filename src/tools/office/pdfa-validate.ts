/**
 * Ticket 13 structural checks for the declared PDF/A-2b profile.
 *
 * The LibreOffice WASM engine exports the archival copy; this module verifies
 * the export structurally before it is offered as a download: a PDF 1.7
 * header, an XMP packet carrying pdfaid markers, and an OutputIntents array.
 * Anything missing any of these is an honest failure, never a download.
 *
 * No DOM or conversion engine imports so Playwright can verify the checks
 * independently.
 */

import { PDFArray, PDFDict, PDFName, PDFStream, type PDFDocument, type PDFObject } from 'pdf-lib';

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
 * like a PDF/A-2b export. Full conformance requires an external validator.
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

/** LibreOffice can pass through fonts inside nested form XObjects without embedding them. */
export function hasUnembeddedPdfFonts(document: PDFDocument) {
  const type = PDFName.of('Type');
  const subtype = PDFName.of('Subtype');
  const font = PDFName.of('Font');
  const descriptor = PDFName.of('FontDescriptor');
  const programs = ['FontFile', 'FontFile2', 'FontFile3'].map((name) => PDFName.of(name));

  function find(object: PDFObject): boolean {
    if (object instanceof PDFStream) return find(object.dict);
    if (object instanceof PDFArray) return object.asArray().some(find);
    if (!(object instanceof PDFDict)) return false;
    if (object.get(type) === font && object.get(subtype) !== PDFName.of('Type0')
      && object.get(subtype) !== PDFName.of('Type3')) {
      const details = object.lookupMaybe(descriptor, PDFDict);
      return !details || !programs.some((key) => details.lookupMaybe(key, PDFStream));
    }
    // Indirect objects are visited separately, so references cannot form cycles here.
    return object.values().some(find);
  }

  return document.context.enumerateIndirectObjects().some(([, object]) => find(object));
}
