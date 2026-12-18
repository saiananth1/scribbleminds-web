import { OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

// PDF.js identifies an indirect image as e.g. "42R" or "42R3". Resolve
// paint operations against that reference, not the order of images in the PDF.
async function imageRef(page: PDFPageProxy, id: string, signal?: AbortSignal) {
  const objects = id.startsWith('g_') ? page.commonObjs : page.objs;
  const image = await new Promise<{ ref?: string } | null>((resolve, reject) => {
    signal?.throwIfAborted();
    const cancel = () => reject(signal?.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    objects.get(id, (data: { ref?: string } | null) => {
      signal?.removeEventListener('abort', cancel);
      resolve(data);
    }, (error: Error) => {
      signal?.removeEventListener('abort', cancel);
      reject(error);
    });
  });
  return image?.ref;
}

export interface ImagePlacement { width: number; height: number }

/** Largest displayed width and height in points for each image, across all its placements. */
export async function imagePlacements(pdf: PDFDocumentProxy, signal?: AbortSignal) {
  const placements = new Map<string, ImagePlacement>();
  for (let n = 1; n <= pdf.numPages; n++) {
    signal?.throwIfAborted();
    const page = await pdf.getPage(n);
    try {
      const { fnArray, argsArray } = await page.getOperatorList();
      const base = page.getViewport({ scale: 1 }).transform;
      let matrix = base;
      const stack: number[][] = [];
      const refs = new Map<string, string>();
      for (let i = 0; i < fnArray.length; i++) {
        const op = fnArray[i];
        const args = argsArray[i];
        if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
          stack.push(matrix);
          if (op === OPS.paintFormXObjectBegin && args[0]) matrix = Util.transform(matrix, args[0]);
        } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) {
          matrix = stack.pop() ?? base;
        } else if (op === OPS.transform) {
          matrix = Util.transform(matrix, args);
        } else if (op === OPS.beginAnnotation) {
          matrix = Util.transform(Util.transform(base, args[2]), args[3]);
        } else if (op === OPS.endAnnotation) {
          matrix = base;
        } else if (op === OPS.paintImageXObject || op === OPS.paintImageXObjectRepeat) {
          const id = args[0];
          const ref = refs.get(id) ?? await imageRef(page, id, signal);
          if (!ref) continue;
          refs.set(id, ref);
          // Image space is a unit square. Measuring both transformed axes
          // handles rotation, skew, and non-uniform scaling without cropping.
          const [a, b, c, d] = matrix;
          const repeated = op === OPS.paintImageXObjectRepeat;
          const width = Math.hypot(a, b) * (repeated ? Math.abs(args[1]) : 1);
          const height = Math.hypot(c, d) * (repeated ? Math.abs(args[2]) : 1);
          const previous = placements.get(ref);
          placements.set(ref, {
            width: Math.max(width, previous?.width ?? 0),
            height: Math.max(height, previous?.height ?? 0),
          });
        }
      }
    } finally {
      page.cleanup();
    }
  }
  return placements;
}
