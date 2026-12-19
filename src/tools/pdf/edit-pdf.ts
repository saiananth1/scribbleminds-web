import { PDFDocument, EncryptedPDFError, degrees, concatTransformationMatrix, pushGraphicsState, type PDFPage } from 'pdf-lib';
import { ToolError, type ToolResult } from '../types';
import { pdfLimits } from './limits';
import { addResult, checkPageCount, pdfStem, readPdfBytes } from './pdf-files';

import { normalizeRotation, type CropMargins, type PageEdit } from './page-state';
import type { PageEditMode } from './tool-definitions';

export async function loadEditablePdf(file: File, signal: AbortSignal) {
  const data = await readPdfBytes(file, signal);
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(data, { updateMetadata: false, throwOnInvalidObject: true });
  } catch (error) {
    // pdf-lib's ES5-style subclassing throws a plain Error, so instanceof fails.
    const encrypted = error instanceof EncryptedPDFError
      || (error instanceof Error && /is encrypted/i.test(error.message));
    if (encrypted) {
      throw new ToolError('This PDF is encrypted. Choose an unlocked copy and try again.');
    }
    throw new ToolError('This PDF could not be read. Try saving a fresh copy in your PDF reader.');
  }
  signal.throwIfAborted();
  checkPageCount(pdf.getPageCount());
  return pdf;
}

export async function savePdf(pdf: PDFDocument, filename: string, signal: AbortSignal): Promise<ToolResult> {
  signal.throwIfAborted();
  const bytes = await pdf.save();
  signal.throwIfAborted();
  return { filename, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }) };
}

export async function mergePdfs(files: readonly File[], signal: AbortSignal) {
  if (files.length < 2) throw new ToolError('Choose at least two PDFs to merge.');
  if (files.length > pdfLimits.mergeFiles || files.reduce((size, file) => size + file.size, 0) > pdfLimits.totalBytes) {
    throw new ToolError('Choose up to 12 PDFs and keep their combined size within 50 MB.');
  }
  const merged = await PDFDocument.create();
  for (const file of files) {
    const pdf = await loadEditablePdf(file, signal);
    checkPageCount(merged.getPageCount() + pdf.getPageCount());
    const pages = await merged.copyPages(pdf, pdf.getPageIndices());
    for (const page of pages) merged.addPage(page);
    signal.throwIfAborted();
  }
  const results: ToolResult[] = [];
  addResult(results, await savePdf(merged, 'merged.pdf', signal));
  return results;
}

export function visibleBox(page: PDFPage) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}

/** Draw in the visible, upright page coordinates used by PDF.js. Pair with popGraphicsState. */
export function beginVisiblePage(page: PDFPage) {
  const { x, y, width, height } = visibleBox(page);
  const rotation = normalizeRotation(page.getRotation().angle);
  const matrix = rotation === 90 ? concatTransformationMatrix(0, 1, -1, 0, x + width, y)
    : rotation === 180 ? concatTransformationMatrix(-1, 0, 0, -1, x + width, y + height)
    : rotation === 270 ? concatTransformationMatrix(0, -1, 1, 0, x, y + height)
    : concatTransformationMatrix(1, 0, 0, 1, x, y);
  page.pushOperators(pushGraphicsState(), matrix);
  return rotation === 90 || rotation === 270
    ? { x: 0, y: 0, width: height, height: width }
    : { x: 0, y: 0, width, height };
}

function applyCrop(page: PDFPage, margins: CropMargins) {
  const { top, right, bottom, left } = margins;
  const { x, y, width, height } = visibleBox(page);
  const rotation = normalizeRotation(page.getRotation().angle);
  const [west, south, east, north] = {
    0: [left, bottom, right, top],
    90: [top, left, bottom, right],
    180: [right, top, left, bottom],
    270: [bottom, right, top, left],
  }[rotation] ?? [left, bottom, right, top];
  page.setCropBox(x + width * west / 100, y + height * south / 100,
    width * (1 - (west + east) / 100), height * (1 - (south + north) / 100));
}

export async function copyPdfPages(source: PDFDocument, numbers: readonly number[]) {
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, numbers.map((number) => number - 1));
  for (const page of pages) output.addPage(page);
  return output;
}

export async function editPdf(
  file: File, mode: PageEditMode, pages: readonly PageEdit[], margins: CropMargins, signal: AbortSignal,
  output: 'combined' | 'separate' = 'combined',
) {
  const input = await loadEditablePdf(file, signal);
  const picked = pages.filter(({ checked }) => checked);
  if (['extract', 'delete', 'crop'].includes(mode) && !picked.length) {
    throw new ToolError('Select at least one page to continue.');
  }
  let outputDoc = input;
  if (mode === 'extract' && output === 'separate') {
    return extractSeparatePages(input, picked, file.name, signal);
  }
  if (mode === 'extract' || mode === 'organize') {
    const kept = mode === 'extract' ? picked : pages;
    outputDoc = await copyPdfPages(input, kept.map(({ source }) => source));
  } else if (mode === 'delete') {
    if (picked.length === pages.length) throw new ToolError('Keep at least one page in the PDF.');
    outputDoc = await copyPdfPages(input, pages.filter(({ checked }) => !checked).map(({ source }) => source));
  } else if (mode === 'rotate') {
    if (!pages.some(({ rotation }) => rotation)) {
      throw new ToolError('Select one or more pages and choose Rotate left or Rotate right.');
    }
    for (const { source, rotation } of pages) {
      const page = input.getPage(source - 1);
      if (rotation) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + rotation)));
    }
  } else {
    const { top, right, bottom, left } = margins;
    if ([top, right, bottom, left].some((value) => !Number.isFinite(value) || value < 0 || value > 95)
      || top + bottom > 95 || left + right > 95) {
      throw new ToolError('Enter margins from 0 to 95%. Leave at least 5% of the width and height.');
    }
    if (!(top || right || bottom || left)) throw new ToolError('Enter a crop margin greater than 0%.');
    for (const { source } of picked) applyCrop(input.getPage(source - 1), margins);
  }
  const results: ToolResult[] = [];
  const suffix = { extract: 'extracted', delete: 'pages-deleted', organize: 'reordered', rotate: 'rotated', crop: 'cropped' }[mode];
  addResult(results, await savePdf(outputDoc, `${pdfStem(file.name)}-${suffix}.pdf`, signal));
  return results;
}

/** One PDF per checked page, named after its source page number. Caps at the shared export limit. */
async function extractSeparatePages(
  input: PDFDocument, picked: readonly PageEdit[], filename: string, signal: AbortSignal,
) {
  const total = picked.length;
  const capped = picked.slice(0, pdfLimits.exports);
  const results: ToolResult[] = [];
  for (const { source } of capped) {
    signal.throwIfAborted();
    const output = await copyPdfPages(input, [source]);
    const result = await savePdf(output, `${pdfStem(filename)}-page-${source}.pdf`, signal);
    result.note = `Page ${source} · 1 page`;
    addResult(results, result);
  }
  if (total > capped.length) {
    results[results.length - 1].notice =
      `Only the first ${capped.length} pages were saved. Choose fewer pages for the rest.`;
  }
  return results;
}
