import { PDFDocument } from 'pdf-lib';
import { ToolError, type ToolResult } from '../types';
import { encodeCanvas } from './canvas';
import { savePdf } from './edit-pdf';
import { pdfLimits } from './limits';
import { addResult } from './pdf-files';

export type Paper = 'fit' | 'a4' | 'letter';

export type FitMargin = 'none' | 'small' | 'large';

export type PageOrientation = 'portrait' | 'landscape';

export const fitMarginPoints: Record<FitMargin, number> = { none: 0, small: 18, large: 36 };

function imageDimensions(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  const view = new DataView(data);
  if (bytes.length >= 33 && view.getUint32(0) === 0x89504E47 && view.getUint32(4) === 0x0D0A1A0A
    && view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452) {
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    for (let offset = 33; offset + 12 <= bytes.length;) {
      const next = offset + view.getUint32(offset) + 12;
      if (next > bytes.length) break;
      const type = view.getUint32(offset + 4);
      if (type === 0x6163544C) throw new ToolError('Choose a still PNG. Animated PNGs are unsupported.');
      if (type === 0x49444154) return { width, height };
      offset = next;
    }
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    // Start-of-frame markers declare dimensions before the compressed pixels.
    for (let marker = 2; marker + 3 < bytes.length && bytes[marker] === 255;) {
      while (bytes[marker] === 255) marker += 1;
      const type = bytes[marker++];
      if (marker + 2 > bytes.length || type === 218 || type === 217) break;
      const length = view.getUint16(marker);
      if (length < 2 || marker + length > bytes.length) break;
      if (type >= 192 && type <= 207 && ![196, 200, 204].includes(type) && length >= 8) {
        return { width: view.getUint16(marker + 5), height: view.getUint16(marker + 3) };
      }
      marker += length;
    }
  }
  throw new ToolError('Use a valid still JPEG or PNG. Export other photo formats such as HEIC as JPEG first.');
}

export async function renderImage(file: File, rotation: number, maxSide: number, maxPixels: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const { width, height } = imageDimensions(await file.arrayBuffer());
  if (!width || !height || width * height > pdfLimits.imagePixels || Math.max(width, height) > pdfLimits.imageSide) {
    throw new ToolError('An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again.');
  }
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new ToolError('This image could not be opened. Try a fresh JPEG or PNG copy.');
  });
  const canvas = document.createElement('canvas');
  const release = () => {
    canvas.width = canvas.height = 0;
    canvas.remove();
  };
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height), Math.sqrt(maxPixels / (bitmap.width * bitmap.height)));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const sideways = rotation === 90 || rotation === 270;
    canvas.width = sideways ? h : w;
    canvas.height = sideways ? w : h;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new ToolError('Your browser could not open a canvas. Try a smaller image.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.drawImage(bitmap, -w / 2, -h / 2, w, h);
    return { canvas, release };
  } catch (error) {
    release();
    throw error;
  } finally {
    bitmap.close();
  }
}

export async function imagesToPdf(
  files: readonly File[], rotations: readonly number[], paper: Paper, scan: boolean, signal: AbortSignal,
  progress: (page: number) => void,
  options: { fitMargin?: FitMargin; orientation?: PageOrientation } = {},
) {
  if (!files.length || files.length > pdfLimits.imageFiles || files.some((file) => file.size > pdfLimits.imageBytes)
    || files.reduce((size, file) => size + file.size, 0) > pdfLimits.totalBytes) {
    throw new ToolError('Choose 1–30 images up to 10 MB each and 50 MB combined.');
  }
  const fitMargin = fitMarginPoints[options.fitMargin ?? 'none'] ?? 0;
  const landscape = (options.orientation ?? 'portrait') === 'landscape';
  const pdf = await PDFDocument.create();
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    progress(index + 1);
    const rendered = await renderImage(file, rotations[index], 2400, 5_000_000, signal);
    try {
      const jpeg = await encodeCanvas(rendered.canvas, 'image/jpeg', 0.92);
      signal.throwIfAborted();
      const image = await pdf.embedJpg(await jpeg.arrayBuffer());
      const base: [number, number] = paper === 'a4' ? [595.28, 841.89] : [612, 792];
      const dimensions: [number, number] = landscape && paper !== 'fit' ? [base[1], base[0]] : base;
      if (paper === 'fit') {
        // Fit pages scale the photo to fill a Letter-sized frame (preserving
        // aspect ratio), then size the page to the scaled photo plus margin.
        const fitBase: [number, number] = landscape ? [base[1], base[0]] : base;
        const fitScale = Math.min(fitBase[0] / image.width, fitBase[1] / image.height);
        const width = image.width * fitScale;
        const height = image.height * fitScale;
        const page = pdf.addPage([width + fitMargin * 2, height + fitMargin * 2]);
        page.drawImage(image, { width, height, x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2 });
        continue;
      }
      const margin = 18;
      const scale = Math.min((dimensions[0] - margin * 2) / image.width, (dimensions[1] - margin * 2) / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const page = pdf.addPage(dimensions);
      page.drawImage(image, { width, height, x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2 });
    } finally {
      rendered.release();
    }
  }
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, scan ? 'scan.pdf' : 'images.pdf', signal));
  return results;
}
