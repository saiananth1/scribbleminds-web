// Shared helpers for the redact-pdf audit: export inspection + pixel checks.
import { inflateSync } from 'node:zlib';
import { PDFDocument, PDFName } from 'pdf-lib';
import jpeg from 'jpeg-js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** pdfjs view of an exported PDF: page count, rotated page sizes, extractable text. */
export async function inspectText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const text = await page.getTextContent();
      pages.push({
        width: Math.round(vp.width * 100) / 100,
        height: Math.round(vp.height * 100) / 100,
        rotate: page.rotate,
        text: text.items.flatMap((i) => ('str' in i && i.str.trim() ? [i.str.trim()] : [])),
      });
      page.cleanup();
    }
    return { pageCount: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}

function decodeImage(doc, stream) {
  const dict = stream.dict;
  const width = dict.get(PDFName.of('Width')).asNumber();
  const height = dict.get(PDFName.of('Height')).asNumber();
  const filter = String(dict.get(PDFName.of('Filter')) ?? '');
  const data = stream.getContents();
  if (filter.includes('DCTDecode')) {
    const out = jpeg.decode(data, { useTArray: true, formatAsRGBA: true });
    return { width: out.width, height: out.height, rgb: rgbaToRgb(out.data) };
  }
  if (filter.includes('FlateDecode')) {
    const raw = inflateSync(data);
    return { width, height, rgb: raw };
  }
  throw new Error(`Unexpected image filter ${filter}`);
}

function rgbaToRgb(rgba) {
  const rgb = new Uint8Array((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i]; rgb[j + 1] = rgba[i + 1]; rgb[j + 2] = rgba[i + 2];
  }
  return rgb;
}

/** Decoded page images (one per page) from an exported PDF. */
export async function inspectImages(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const size = page.getSize();
    const resources = page.node.Resources();
    const xobjectValue = resources?.get(PDFName.of('XObject'));
    const images = [];
    if (xobjectValue) {
      const xobjects = doc.context.lookup(xobjectValue);
      if (xobjects && typeof xobjects === 'object' && 'entries' in xobjects) {
        for (const [, ref] of xobjects.entries()) {
          const stream = doc.context.lookup(ref);
          if (!stream) continue;
          try {
            images.push(decodeImage(doc, stream));
          } catch {
            // SMask or unknown stream: ignore.
          }
        }
      }
    }
    return { width: size.width, height: size.height, images };
  });
}

/**
 * Bounding boxes (normalized, top-left origin) of solid black blocks: rows that
 * contain a run of >= minRun pure-black pixels are grouped into rectangles.
 * minHeight is a normalized fraction (0-1); text lines fall below a mark's height.
 */
export function blackBlocks(image, minRun = 20, threshold = 25, minHeight = 0) {
  const { width, height, rgb } = image;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    let runStart = -1;
    for (let x = 0; x <= width; x += 1) {
      const black = x < width && (() => {
        const i = (y * width + x) * 3;
        return rgb[i] <= threshold && rgb[i + 1] <= threshold && rgb[i + 2] <= threshold;
      })();
      if (black && runStart < 0) runStart = x;
      else if (!black && runStart >= 0) {
        if (x - runStart >= minRun) rows.push({ y, x0: runStart, x1: x });
        runStart = -1;
      }
    }
  }
  const blocks = [];
  for (const row of rows) {
    const match = blocks.find((b) => row.y - b.y1 <= 2 && row.x0 <= b.x1 + 4 && row.x1 >= b.x0 - 4);
    if (match) {
      match.y1 = row.y;
      match.x0 = Math.min(match.x0, row.x0);
      match.x1 = Math.max(match.x1, row.x1);
    } else {
      blocks.push({ y0: row.y, y1: row.y, x0: row.x0, x1: row.x1 });
    }
  }
  return blocks
    .filter((b) => b.y1 - b.y0 >= 3 && b.x1 - b.x0 >= minRun && (b.y1 - b.y0) / height >= minHeight)
    .map((b) => ({
      left: +(b.x0 / width).toFixed(4),
      top: +(b.y0 / height).toFixed(4),
      width: +((b.x1 - b.x0) / width).toFixed(4),
      height: +((b.y1 - b.y0) / height).toFixed(4),
    }));
}

/** Fraction of near-black pixels inside a normalized rect. */
export function blackFraction(image, rect, threshold = 25) {
  const { width, height, rgb } = image;
  const x0 = Math.max(0, Math.floor(rect.left * width));
  const y0 = Math.max(0, Math.floor(rect.top * height));
  const x1 = Math.min(width, Math.ceil((rect.left + rect.width) * width));
  const y1 = Math.min(height, Math.ceil((rect.top + rect.height) * height));
  let black = 0;
  let total = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 3;
      total += 1;
      if (rgb[i] <= threshold && rgb[i + 1] <= threshold && rgb[i + 2] <= threshold) black += 1;
    }
  }
  return total ? black / total : 0;
}

/** Fraction of non-white pixels inside a normalized rect (content-presence check). */
export function inkFraction(image, rect, threshold = 245) {
  const { width, height, rgb } = image;
  const x0 = Math.max(0, Math.floor(rect.left * width));
  const y0 = Math.max(0, Math.floor(rect.top * height));
  const x1 = Math.min(width, Math.ceil((rect.left + rect.width) * width));
  const y1 = Math.min(height, Math.ceil((rect.top + rect.height) * height));
  let ink = 0;
  let total = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 3;
      total += 1;
      if (rgb[i] < threshold || rgb[i + 1] < threshold || rgb[i + 2] < threshold) ink += 1;
    }
  }
  return total ? ink / total : 0;
}

export function rectClose(a, b, tolerance = 0.035) {
  return Math.abs(a.left - b.left) <= tolerance
    && Math.abs(a.top - b.top) <= tolerance
    && Math.abs(a.width - b.width) <= tolerance
    && Math.abs(a.height - b.height) <= tolerance;
}

/** True when block fully contains rect (with tolerance). */
export function covers(block, rect, tolerance = 0.012) {
  return block.left <= rect.left + tolerance
    && block.top <= rect.top + tolerance
    && block.left + block.width >= rect.left + rect.width - tolerance
    && block.top + block.height >= rect.top + rect.height - tolerance;
}

export function fmtRect(r) {
  return `(${r.left}, ${r.top}) ${r.width}x${r.height}`;
}
