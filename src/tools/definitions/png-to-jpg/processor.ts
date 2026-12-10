import { ToolError, type ToolProcessor } from '../../types';
import { maxDimension, maxPixels } from './limits';

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const IHDR = 0x49484452;
const acTL = 0x6163544c;
const IDAT = 0x49444154;
const IEND = 0x49454e44;

async function inspectPng(file: File, messages: Readonly<Record<string, string>>) {
  const data = await file.arrayBuffer();
  const bytes = new Uint8Array(data);
  const view = new DataView(data);

  if (bytes.length < 33 || !pngSignature.every((byte, index) => bytes[index] === byte)
    || view.getUint32(8) !== 13 || view.getUint32(12) !== IHDR) {
    throw new ToolError(messages.invalid);
  }

  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height) throw new ToolError(messages.invalid);
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) {
    throw new ToolError(messages.dimensions);
  }

  let hasImageData = false;
  for (let offset = 33; offset + 12 <= view.byteLength;) {
    const size = view.getUint32(offset);
    const type = view.getUint32(offset + 4);
    const next = offset + size + 12;
    if (next > view.byteLength) break;
    if (type === acTL) throw new ToolError(messages.animation);
    if (type === IDAT && size) hasImageData = true;
    if (type === IEND && size === 0 && hasImageData) return { width, height };
    offset = next;
  }
  throw new ToolError(messages.invalid);
}

async function encodeJpeg(canvas: HTMLCanvasElement, error: string, quality: number | undefined): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality === undefined ? 0.92 : quality / 100));
  if (!blob || blob.type !== 'image/jpeg') throw new ToolError(error);
  const start = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
  const end = new Uint8Array(await blob.slice(-2).arrayBuffer());
  if (start[0] !== 0xff || start[1] !== 0xd8 || start[2] !== 0xff || end[0] !== 0xff || end[1] !== 0xd9) {
    throw new ToolError(error);
  }
  return blob;
}

function optionalDimension(value: unknown, settings: string): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > maxDimension) {
    throw new ToolError(settings);
  }
  return value;
}

function optionalQuality(value: unknown, settings: string): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100) {
    throw new ToolError(settings);
  }
  return value;
}

export const process: ToolProcessor = async ({ files, fields, messages, signal, onDispose }) => {
  const [file] = files.image;
  const { width, height } = await inspectPng(file, messages);
  signal.throwIfAborted();

  const targetWidth = optionalDimension(fields.width, messages.settings);
  const targetHeight = optionalDimension(fields.height, messages.settings);
  const quality = optionalQuality(fields.quality, messages.settings);
  const scale = targetWidth === undefined && targetHeight === undefined ? 1 : Math.min(
    targetWidth === undefined ? Infinity : targetWidth / width,
    targetHeight === undefined ? Infinity : targetHeight / height,
  );
  if (!Number.isFinite(scale) || scale <= 0) throw new ToolError(messages.settings);
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  if (outWidth > maxDimension || outHeight > maxDimension || outWidth * outHeight > maxPixels) {
    throw new ToolError(messages.dimensions);
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'none' }).catch(() => {
    throw new ToolError(messages.invalid);
  });
  onDispose(() => bitmap.close());
  signal.throwIfAborted();
  if (bitmap.width !== width || bitmap.height !== height) throw new ToolError(messages.invalid);

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  onDispose(() => { canvas.width = canvas.height = 0; });
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new ToolError(messages.encode);

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outWidth, outHeight);
  ctx.drawImage(bitmap, 0, 0, outWidth, outHeight);
  bitmap.close();

  const blob = await encodeJpeg(canvas, messages.encode, quality);
  signal.throwIfAborted();
  const baseName = file.name.replace(/\.png$/i, '');
  return [{ blob, filename: `${baseName || 'image'}.jpg`, dimensions: { width: outWidth, height: outHeight } }];
};
