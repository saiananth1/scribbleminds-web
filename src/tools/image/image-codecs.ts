import {
  AlphaAction, ColorProfile, ColorSpace, CompressionMethod, MagickColors, MagickFormat,
  MagickImageCollection, MagickReadSettings, type IMagickImage, type IMagickImageCollection,
} from '@imagemagick/magick-wasm';
import { srgbProfile } from './srgb-profile';
import { formats, maxAnimationPixels, maxDimension, maxFrames, maxPixels, type InputFormat, type OutputFormat } from './formats';

const codecs = {
  jpg: MagickFormat.Jpeg, png: MagickFormat.Png, webp: MagickFormat.WebP, avif: MagickFormat.Avif,
  gif: MagickFormat.Gif, tiff: MagickFormat.Tiff, heic: MagickFormat.Heic,
  psd: MagickFormat.Psd, dng: MagickFormat.Dng, cr2: MagickFormat.Cr2,
  bmp: MagickFormat.Bmp, ico: MagickFormat.Ico, tga: MagickFormat.Tga,
} as const;

export function checkDimensions(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
    || width > maxDimension || height > maxDimension || width * height > maxPixels) {
    throw new Error('dimensions');
  }
}

function isoFormat(ascii: (offset: number, size: number) => string, size: number, view: DataView) {
  if (size < 16 || ascii(4, 4) !== 'ftyp') return;
  const end = view.getUint32(0);
  if (end < 16 || end > Math.min(4096, size)) return;
  const brands = [ascii(8, 4)];
  for (let offset = 16; offset + 4 <= end; offset += 4) brands.push(ascii(offset, 4));
  if (brands.some((brand) => ['avis', 'hevc', 'hevx', 'msf1'].includes(brand))) throw new Error('sequence');
  if (brands.includes('avif')) return 'avif';
  if (brands.some((brand) => ['heic', 'heix', 'heim', 'heis', 'hevm', 'hevs'].includes(brand))) return 'heic';
}

function identifyTga(bytes: Uint8Array, view: DataView): 'tga' | undefined {
  if (bytes.length < 30) return;
  const footer = String.fromCharCode(...bytes.subarray(bytes.length - 18, bytes.length - 1));
  if (footer === 'TRUEVISION-XFILE.') return 'tga';
  // Header sanity with exact size match: uncompressed true-color, no color map.
  if (bytes[1] !== 0 || bytes[2] !== 2) return;
  const bits = bytes[16];
  if (bits !== 24 && bits !== 32) return;
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  if (!width || !height || width > 4096 || height > 4096) return;
  const pixels = 18 + bytes[0] + width * height * (bits / 8);
  if (bytes.length === pixels || bytes.length === pixels + 26) return 'tga';
  return;
}

export function identify(bytes: Uint8Array): InputFormat | undefined {
  if (bytes.length < 12) return;
  const ascii = (offset: number, size: number) => String.fromCharCode(...bytes.subarray(offset, offset + size));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      const type = ascii(offset + 4, 4);
      if (type === 'acTL') throw new Error('sequence');
      if (type === 'IDAT') return 'png';
      offset += 12 + length;
    }
    return;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
  if (bytes.length > 8 && view.getUint16(0, true) === 0 && view.getUint16(2, true) === 1 && view.getUint16(4, true) > 0) return 'ico';
  const tga = identifyTga(bytes, view);
  if (tga) return tga;
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') return 'gif';
  if (bytes.length >= 26 && ascii(0, 4) === '8BPS' && view.getUint16(4) === 1
    && view.getUint16(22) === 8 && view.getUint16(24) === 3) return 'psd';

  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count * 12 > bytes.length) return;
    let tiffRgb = false;
    for (let index = ifd + 2; index < ifd + 2 + count * 12; index += 12) {
      const tag = view.getUint16(index, littleEndian);
      if (tag === 50706) return 'dng'; // DNGVersion, in IFD0
      if (tag === 262) tiffRgb = view.getUint16(index + 8, littleEndian) === 2;
    }
    return tiffRgb ? 'tiff' : undefined;
  }
  return isoFormat(ascii, bytes.length, view);
}

function largestIcoEntry(bytes: Uint8Array): number {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0;
  let bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    // A zero byte means 256 pixels in the ICO directory.
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    if (area > bestArea) {
      bestArea = area;
      best = index;
    }
  }
  return best;
}

function validateFrames(images: IMagickImageCollection, animated: boolean, from: InputFormat) {
  if (!images.length) throw new Error('invalid');
  if (from === 'tiff' && images[0].depth > 8) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let canvasWidth = 0;
  let canvasHeight = 0;
  for (const image of images) {
    const { width, height, page } = image;
    checkDimensions(width, height);
    canvasWidth = Math.max(canvasWidth, page.width, width + Math.max(0, page.x));
    canvasHeight = Math.max(canvasHeight, page.height, height + Math.max(0, page.y));
  }
  checkDimensions(canvasWidth, canvasHeight);
  if (animated && canvasWidth * canvasHeight * images.length > maxAnimationPixels) throw new Error('dimensions');
}

export function readImages(bytes: Uint8Array, from: Exclude<InputFormat, 'svg'>) {
  const animated = from === 'gif' || from === 'webp';
  const images = MagickImageCollection.create();
  const settings = new MagickReadSettings({
    format: codecs[from],
    frameCount: animated ? undefined : 1,
    // ICO containers bundle several sizes; decode the largest directory entry
    // so the exported still matches the documented largest-entry behavior.
    ...(from === 'ico' ? { frameIndex: largestIcoEntry(bytes) } : {}),
  });
  if (from === 'dng' || from === 'cr2') {
    settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  }
  try {
    images.ping(bytes, settings);
    validateFrames(images, animated, from);
    images.read(bytes, settings);
    validateFrames(images, animated, from);
    if (animated && images.length > 1) images.coalesce();
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (byte) => byte.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      }
      else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage();
      image.strip();
      image.depth = 8;
    }
    return images;
  } catch (error) {
    images.dispose();
    throw error;
  }
}

export function encode(image: IMagickImage, to: OutputFormat, quality?: number) {
  prepareOutput(image, to, quality);
  return image.write(codecs[to], (bytes) => verifyOutput(bytes, to));
}

function prepareOutput(image: IMagickImage, to: OutputFormat, quality?: number) {
  if (to === 'jpg') {
    image.backgroundColor = MagickColors.White;
    image.alpha(AlphaAction.Remove);
    image.quality = quality ?? 92;
  }
  if (to === 'avif') image.quality = 85;
  if (to === 'webp') {
    image.quality = quality ?? 100;
    image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
    image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  }
  if (to === 'tiff') image.settings.compression = CompressionMethod.Zip;
}

function verifyOutput(bytes: Uint8Array, to: OutputFormat) {
  if (identify(bytes) !== to) throw new Error('encode');
  return new Blob([bytes.slice()], { type: formats[to].mime });
}

export function convert(images: IMagickImageCollection, to: OutputFormat) {
  if (images.length === 1 || (to !== 'gif' && to !== 'webp')) return encode(images[0], to);
  for (const image of images) prepareOutput(image, to);
  return images.write(codecs[to], (bytes) => verifyOutput(bytes, to));
}
