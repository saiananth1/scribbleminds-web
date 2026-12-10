import { initializeImageMagick, MagickError, ResourceLimits } from '@imagemagick/magick-wasm';
import wasmUrl from '@imagemagick/magick-wasm/magick.wasm?url';
import { convert, countTiffPages, identify, readImages, variantError } from './image-codecs';
import { editImage } from './image-edits';
import { basicInputs, maxDimension, maxFrames, maxPixels } from './formats';
import type { WorkerRequest, WorkerResponse } from './protocol';

let ready: Promise<void> | undefined;
const errors = new Set(['invalid', 'dimensions', 'sequence', 'encode', 'settings', 'rectangle', 'unreachable', 'unreachableSmall', 'background', 'worker', 'psdVariant', 'tgaVariant', 'tiffVariant']);
const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerRequest>) => Promise<void>;
  postMessage: (message: WorkerResponse) => void;
};

async function initialize() {
  try {
    await initializeImageMagick(new URL(wasmUrl, location.href));
    ResourceLimits.width = BigInt(maxDimension);
    ResourceLimits.height = BigInt(maxDimension);
    ResourceLimits.listLength = BigInt(maxFrames + 1);
    ResourceLimits.area = BigInt(maxPixels);
    ResourceLimits.disk = 0n;
    ResourceLimits.memory = 176n * 1024n * 1024n;
    ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n;
  } catch {
    throw new Error('worker');
  }
}

function classifyError(failure: unknown) {
  if (!(failure instanceof Error)) return 'invalid';
  if (errors.has(failure.message)) return failure.message;
  const reasons = failure instanceof MagickError ? [failure, ...failure.relatedErrors] : [failure];
  return reasons.some(({ message }) => /limit|exceeds|resource|cache|memory/i.test(message)) ? 'dimensions' : 'invalid';
}

scope.onmessage = async ({ data: { file, task, fields, logo } }) => {
  try {
    await (ready ??= initialize());
    const bytes = new Uint8Array(await file.arrayBuffer());
    const from = identify(bytes);
    const expected = 'from' in task ? task.from : undefined;
    if (!from || from === 'svg' || (expected ? from !== expected : !basicInputs.some((input) => input === from))) {
      throw new Error(variantError(bytes, expected, file.name) ?? 'invalid');
    }
    const images = readImages(bytes, from);
    let logoImages: ReturnType<typeof readImages> | undefined;
    try {
      let editLogo = undefined;
      if ('edit' in task && task.edit === 'watermark' && fields['watermark-mode'] === 'logo') {
        if (!logo) throw new Error('settings');
        const logoBytes = new Uint8Array(await logo.arrayBuffer());
        const logoFrom = identify(logoBytes);
        if (!logoFrom || logoFrom === 'svg' || !basicInputs.some((input) => input === logoFrom)) {
          throw new Error(variantError(logoBytes, undefined, logo.name) ?? 'invalid');
        }
        logoImages = readImages(logoBytes, logoFrom);
        editLogo = logoImages[0];
      }
      const reply = 'to' in task ? { blob: convert(images, task.to, fields), extension: task.to }
        : editImage(images[0], task.edit, fields, editLogo);
      scope.postMessage({
        ...reply,
        width: images[0].width,
        height: images[0].height,
        ...(from === 'tiff' ? { pageCount: countTiffPages(bytes) ?? 1 } : {}),
      });
    } catch (failure) {
      const code = classifyError(failure);
      if (code !== 'invalid') throw failure;
      if (from === 'psd') throw new Error('psdVariant');
      if (from === 'tiff' && (variantError(bytes, expected, file.name) ?? 'invalid') === 'tiffVariant') {
        throw new Error('tiffVariant');
      }
      throw new Error('encode');
    } finally {
      logoImages?.dispose();
      images.dispose();
    }
  } catch (failure) {
    scope.postMessage({ error: classifyError(failure) });
  }
};
