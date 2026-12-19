import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { loadEditablePdf } from '../../pdf/edit-pdf';
import { pdfLimits } from '../../pdf/limits';
import { addResult, pdfStem } from '../../pdf/pdf-files';
import { ToolError, type ToolProcessor, type ToolResult } from '../../types';

function jpegBytes(stream: PDFRawStream) {
  const { dict } = stream;
  const filter = dict.lookup(PDFName.of('Filter'));
  const codec = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
  const color = dict.lookup(PDFName.of('ColorSpace'));
  if (codec !== PDFName.of('DCTDecode') || (color !== PDFName.of('DeviceRGB') && color !== PDFName.of('DeviceGray'))) return;
  const bits = dict.lookup(PDFName.of('BitsPerComponent'));
  if (!(bits instanceof PDFNumber) || bits.asNumber() !== 8 || ['Decode', 'DecodeParms', 'Mask', 'SMask', 'ImageMask'].some((key) => dict.has(PDFName.of(key)))) return;
  const bytes = stream.getContents();
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return;
  // Some producers pad the stream after the EOI marker; keep everything up to it.
  let end = bytes.length;
  while (end > 2 && !(bytes[end - 2] === 255 && bytes[end - 1] === 217)) end -= 1;
  if (end <= 2) return;
  return bytes.subarray(0, end);
}

export const process: ToolProcessor = async ({ files, signal }) => {
  const file = files.pdf[0];
  const pdf = await loadEditablePdf(file, signal);
  const visited = new Set<PDFRawStream>();
  const results: ToolResult[] = [];
  const resourcesName = PDFName.of('Resources');
  const xObjectName = PDFName.of('XObject');

  for (const page of pdf.getPages()) {
    const resources = page.node.Resources();
    const work = resources ? [resources] : [];
    while (work.length) {
      signal.throwIfAborted();
      const xObjects = work.pop()!.lookup(xObjectName);
      if (!(xObjects instanceof PDFDict)) continue;
      for (const [, reference] of xObjects.entries()) {
        const object = pdf.context.lookup(reference);
        if (!(object instanceof PDFRawStream) || visited.has(object)) continue;
        visited.add(object);
        const subtype = object.dict.lookup(PDFName.of('Subtype'));
        if (subtype === PDFName.of('Form')) {
          const form = object.dict.lookup(resourcesName);
          if (form instanceof PDFDict) work.push(form);
          continue;
        }
        if (subtype !== PDFName.of('Image')) continue;
        const bytes = jpegBytes(object);
        if (!bytes) continue;
        if (results.length === pdfLimits.exports) {
          throw new ToolError('This document has more than 30 supported images. Extract a smaller set of pages first.');
        }
        addResult(results, {
          blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
          filename: `${pdfStem(file.name)}-image-${results.length + 1}.jpg`,
        });
      }
    }
  }
  if (!results.length) {
    throw new ToolError('No supported JPEG images were found. Use PDF to JPG or PDF to PNG to export whole pages.');
  }
  return results;
};
