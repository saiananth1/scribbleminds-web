import { JpegEmbedder, PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber, PDFRawStream } from 'pdf-lib';
import { encodeCanvas } from './canvas';
import type { CompressLevelSettings } from './compress-levels';
import type { ImagePlacement } from './image-placements';
import { openLocalPdf } from './local-pdf';
import { pdfLimits } from './limits';

const name = PDFName.of;

async function inflateBytes(bytes: Uint8Array, expected: number, signal: AbortSignal) {
  const out = new Uint8Array(expected);
  const reader = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  let count = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (count + value.length > expected) return;
      out.set(value, count);
      count += value.length;
    }
    if (count === expected) return out;
  } finally {
    await reader.cancel();
  }
}

function unfilterPng(raw: Uint8Array, width: number, height: number, channels: number) {
  const rowBytes = width * channels;
  const out = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const src = y * (rowBytes + 1);
    const dst = y * rowBytes;
    const filter = raw[src];
    if (filter > 4) return;
    for (let x = 0; x < rowBytes; x++) {
      const byte = raw[src + 1 + x];
      const a = x >= channels ? out[dst + x - channels] : 0;
      const b = y > 0 ? out[dst - rowBytes + x] : 0;
      let recon = byte;
      if (filter === 1) recon = byte + a;
      else if (filter === 2) recon = byte + b;
      else if (filter === 3) recon = byte + ((a + b) >> 1);
      else if (filter === 4) {
        const c = y > 0 && x >= channels ? out[dst - rowBytes + x - channels] : 0;
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = byte + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[dst + x] = recon & 0xff;
    }
  }
  return out;
}

// Flate images contain row-major samples, optionally prefixed with a PNG filter
// byte per row. Bound inflation to declared dimensions and skip indexed palettes.
async function inflatePixels(bytes: Uint8Array, width: number, height: number, channels: 1 | 3, pngPredictor: boolean, signal: AbortSignal) {
  const rowBytes = width * channels;
  const expected = (rowBytes + (pngPredictor ? 1 : 0)) * height;
  const inflated = await inflateBytes(bytes, expected, signal);
  if (!inflated) return;
  const samples = pngPredictor ? unfilterPng(inflated, width, height, channels) : inflated;
  if (!samples) return;
  const image = new ImageData(width, height);
  const pixels = image.data;
  if (channels === 1) {
    for (let s = 0, d = 0; s < samples.length; s++, d += 4) {
      const sample = samples[s];
      pixels[d] = pixels[d + 1] = pixels[d + 2] = sample;
      pixels[d + 3] = 255;
    }
  } else {
    for (let s = 0, d = 0; s < samples.length; s += 3, d += 4) {
      pixels[d] = samples[s];
      pixels[d + 1] = samples[s + 1];
      pixels[d + 2] = samples[s + 2];
      pixels[d + 3] = 255;
    }
  }
  return image;
}

function colorChannels(dict: PDFDict): 1 | 3 | undefined {
  const color = dict.lookup(name('ColorSpace'));
  if (color === name('DeviceGray')) return 1;
  if (color === name('DeviceRGB')) return 3;
  if (!(color instanceof PDFArray) || color.size() === 0) return;
  const space = color.lookup(0);
  if (color.size() === 1) {
    if (space === name('DeviceGray')) return 1;
    if (space === name('DeviceRGB')) return 3;
    return;
  }
  if (color.size() === 2 && space === name('ICCBased')) {
    const profile = color.lookup(1);
    if (!(profile instanceof PDFRawStream)) return;
    const components = profile.dict.lookup(name('N'));
    if (components instanceof PDFNumber) {
      const n = components.asNumber();
      if (n === 1 || n === 3) return n;
    }
  }
}

function hasIdentityDecode(dict: PDFDict, channels: 1 | 3) {
  if (!dict.has(name('Decode'))) return true;
  const decode = dict.lookup(name('Decode'));
  if (!(decode instanceof PDFArray) || decode.size() !== channels * 2) return false;
  for (let i = 0; i < channels * 2; i++) {
    const entry = decode.lookup(i);
    if (!(entry instanceof PDFNumber) || entry.asNumber() !== (i % 2)) return false;
  }
  return true;
}

function lookupDecodeParms(dict: PDFDict): PDFDict | null | undefined {
  if (!dict.has(name('DecodeParms'))) return null;
  let parms = dict.lookup(name('DecodeParms'));
  if (parms instanceof PDFArray) {
    if (parms.size() !== 1) return undefined;
    parms = parms.lookup(0);
  }
  if (parms === PDFNull || parms === undefined) return null;
  return parms instanceof PDFDict ? parms : undefined;
}

function numberParam(dict: PDFDict, key: string) {
  const value = dict.lookup(name(key));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
}

// For a strictly black-and-white scan keep every pixel instead of creating
// JPEG artifacts around letters. PDF sample rows start on byte boundaries.
function packMonochrome(image: ImageData, stream: PDFRawStream) {
  const { width, height, data } = image;
  const stride = Math.ceil(width / 8);
  const packed = new Uint8Array(stride * height);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    let bit = y * stride * 8;
    for (let x = 0; x < width; x++, offset += 4, bit++) {
      const sample = data[offset];
      if ((sample !== 0 && sample !== 255) || data[offset + 1] !== sample || data[offset + 2] !== sample) return;
      if (sample) packed[bit >> 3] |= 128 >> (bit & 7);
    }
  }
  const bytes = stream.dict.context.flateStream(packed).getContents();
  if (bytes.length >= stream.getContentsSize() * 0.99) return stream;
  const dict = stream.dict.clone();
  dict.delete(name('Decode'));
  dict.delete(name('DecodeParms'));
  dict.set(name('ColorSpace'), name('DeviceGray'));
  dict.set(name('BitsPerComponent'), PDFNumber.of(1));
  dict.set(name('Filter'), name('FlateDecode'));
  return PDFRawStream.of(dict, bytes);
}

async function decode(stream: PDFRawStream, signal: AbortSignal) {
  const { dict } = stream;
  if (['Mask', 'SMask', 'ImageMask', 'Alternates', 'F'].some(key => dict.has(name(key)))) return;
  const channels = colorChannels(dict);
  if (!channels || !hasIdentityDecode(dict, channels)) return;
  if (dict.lookup(name('BitsPerComponent'), PDFNumber).asNumber() !== 8) return;
  const width = dict.lookup(name('Width'), PDFNumber).asNumber();
  const height = dict.lookup(name('Height'), PDFNumber).asNumber();
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= pdfLimits.imageSide)
      || width * height > pdfLimits.imagePixels) return;

  const filter = dict.lookup(name('Filter'));
  const codec = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
  const parms = lookupDecodeParms(dict);
  if (parms === undefined) return;
  const bytes = stream.getContents();
  if (codec === name('FlateDecode')) {
    let pngPredictor = false;
    if (parms) {
      const predictor = numberParam(parms, 'Predictor') ?? 1;
      if (predictor !== 1) {
        if (predictor < 10 || predictor > 15) return;
        const colors = numberParam(parms, 'Colors') ?? 1;
        const bpc = numberParam(parms, 'BitsPerComponent') ?? 8;
        const columns = numberParam(parms, 'Columns') ?? 1;
        if (colors !== channels || bpc !== 8 || columns !== width) return;
        pngPredictor = true;
      }
    }
    return inflatePixels(bytes, width, height, channels, pngPredictor, signal);
  }
  if (codec !== name('DCTDecode')) return;
  if (parms) {
    const keys = parms.keys();
    if (keys.some(key => key !== name('ColorTransform'))) return;
    const transform = numberParam(parms, 'ColorTransform');
    if (transform !== undefined && !(transform === 1 || (channels === 1 && transform === 0))) return;
  }
  const jpeg = new Uint8Array(bytes);
  const header = await JpegEmbedder.for(jpeg);
  if (header.width !== width || header.height !== height || header.colorSpace !== (channels === 1 ? 'DeviceGray' : 'DeviceRGB')) return;
  return createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }), { imageOrientation: 'none' });
}

function imageScale(bitmap: ImageBitmap, settings: CompressLevelSettings, placement?: ImagePlacement) {
  const longest = Math.max(bitmap.width, bitmap.height);
  const cap = Math.min(1, settings.maxSide / longest);
  if (!placement || !(placement.width > 0 && placement.height > 0)) return cap;
  const pointsPerPixel = Math.max(placement.width / bitmap.width, placement.height / bitmap.height);
  // Leave a little resolution for zooming in on small logos and icons.
  return Math.min(cap, Math.max(256 / longest, pointsPerPixel * settings.ppi / 72));
}

async function shrink(stream: PDFRawStream, settings: CompressLevelSettings, signal: AbortSignal, placement?: ImagePlacement) {
  const source = await decode(stream, signal);
  if (!source) return;
  if (source instanceof ImageData) {
    const mono = packMonochrome(source, stream);
    if (mono) return mono === stream ? undefined : mono;
  }
  const bitmap = source instanceof ImageData ? await createImageBitmap(source) : source;
  const canvas = document.createElement('canvas');
  try {
    signal.throwIfAborted();
    const scale = imageScale(bitmap, settings, placement);
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encoded = await encodeCanvas(canvas, 'image/jpeg', settings.quality);
    if (encoded.size >= stream.getContentsSize() * 0.99) return;
    const dict = stream.dict.clone();
    dict.delete(name('Decode'));
    dict.delete(name('DecodeParms'));
    dict.set(name('Width'), PDFNumber.of(canvas.width));
    dict.set(name('Height'), PDFNumber.of(canvas.height));
    dict.set(name('ColorSpace'), name('DeviceRGB'));
    dict.set(name('Filter'), name('DCTDecode'));
    return PDFRawStream.of(dict, new Uint8Array(await encoded.arrayBuffer()));
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

export async function compressImages(input: Blob, settings: CompressLevelSettings, signal: AbortSignal) {
  signal.throwIfAborted();
  const pdf = await PDFDocument.load(await input.arrayBuffer(), { updateMetadata: false, throwOnInvalidObject: true });
  // Replace each shared image once, at its original reference. Keep the page
  // content streams and the text, vector graphics and annotations they use.
  const images = pdf.context.enumerateIndirectObjects().filter(
    (entry): entry is [typeof entry[0], PDFRawStream] =>
      entry[1] instanceof PDFRawStream && entry[1].dict.lookup(name('Subtype')) === name('Image'),
  );
  const masks = new Set(images.flatMap(([, stream]) => ['SMask', 'Mask'].map(key => stream.dict.get(name(key)))));
  const candidates = images.filter(([ref, stream]) => !masks.has(ref) && stream.getContentsSize() >= 4096);
  if (!candidates.length) return;

  let placements: Map<string, ImagePlacement> | undefined;
  try {
    const local = await openLocalPdf(input, { signal });
    try {
      placements = await local.imagePlacements();
    } finally {
      await local.close();
    }
  } catch {
    // Use the existing level limits if a document cannot be measured.
    signal.throwIfAborted();
  }

  let changed = false;
  for (const [ref, stream] of candidates) {
    signal.throwIfAborted();
    try {
      const placement = placements?.get(`${ref.objectNumber}R${ref.generationNumber || ''}`);
      const replacement = await shrink(stream, settings, signal, placement);
      if (!replacement) continue;
      pdf.context.assign(ref, replacement);
      changed = true;
    } catch {
      // A decoder failure should leave just this image intact.
      signal.throwIfAborted();
    }
  }
  signal.throwIfAborted();
  if (!changed) return;
  const output = await pdf.save({ updateFieldAppearances: false });
  return new Blob([output as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
