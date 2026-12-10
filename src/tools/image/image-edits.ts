import {
  AlphaAction, Channels, CompositeOperator, EvaluateOperator, FilterType, ImageMagick,
  MagickFormat, MagickGeometry, MagickReadSettings, Percentage, Point,
  type IMagickImage,
} from '@imagemagick/magick-wasm';
import type { FieldValue } from '../types';
import { checkDimensions, encode } from './image-codecs';
import { maxBackgroundPixels, type OutputFormat } from './formats';
import type { Edit } from './protocol';

type Fields = Readonly<Record<string, FieldValue>>;

function numberField(fields: Fields, id: string, min: number, max: number) {
  const value = fields[id];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error('settings');
  return value;
}

function resize(image: IMagickImage, width: number, height: number) {
  checkDimensions(width, height);
  if (width === image.width && height === image.height) return;
  image.resize(new MagickGeometry(`${width}x${height}!`), FilterType.Lanczos);
  image.resetPage();
}

function scale(image: IMagickImage, factor: number) {
  resize(image, Math.max(1, Math.round(image.width * factor)), Math.max(1, Math.round(image.height * factor)));
}

function resizeFromFields(image: IMagickImage, fields: Fields) {
  if (fields.mode === 'scale') return scale(image, numberField(fields, 'scale', 1, 400) / 100);
  const width = fields.width === null ? undefined : numberField(fields, 'width', 1, 4096);
  const height = fields.height === null ? undefined : numberField(fields, 'height', 1, 4096);
  if (width === undefined && height === undefined) throw new Error('settings');
  if (width !== undefined && height !== undefined && fields.mode === 'exact') return resize(image, width, height);
  scale(image, Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height));
}

function compress(image: IMagickImage, fields: Fields) {
  const limit = numberField(fields, 'bytes', 1, 16_777_216);
  const extension: 'webp' | 'jpg' = fields.output === 'webp' ? 'webp' : 'jpg';
  const minQuality = 5;
  const maxQuality = 94;
  const attempt = (quality: number) => encode(image, extension, quality);
  function fit() {
    let smallest = attempt(minQuality);
    if (smallest.size > limit) return;
    let low = minQuality + 1;
    let high = maxQuality;
    while (low <= high) {
      const quality = Math.floor((low + high) / 2);
      const candidate = attempt(quality);
      if (candidate.size <= limit) {
        smallest = candidate;
        low = quality + 1;
      } else high = quality - 1;
    }
    return smallest;
  }
  while (true) {
    const blob = fit();
    if (blob && blob.size <= limit) return { blob, extension };
    if (!fields.downscale) throw new Error('unreachable');
    if (image.width === 1 && image.height === 1) throw new Error('unreachableSmall');
    scale(image, 0.70);
  }
}

function rectangles(image: IMagickImage, fields: Fields) {
  const specs = [
    { suffix: '', include: true },
    { suffix: '-2', include: fields['include-second'] === true },
    { suffix: '-3', include: fields['include-third'] === true },
  ];
  const areas: MagickGeometry[] = [];
  for (const { suffix, include } of specs) {
    if (!include) continue;
    const left = numberField(fields, `left${suffix}`, 0, 99);
    const top = numberField(fields, `top${suffix}`, 0, 99);
    const width = numberField(fields, `area-width${suffix}`, 1, 100);
    const height = numberField(fields, `area-height${suffix}`, 1, 100);
    if (left + width > 100 || top + height > 100) throw new Error('rectangle');
    const x = Math.floor(left / 100 * image.width);
    const y = Math.floor(top / 100 * image.height);
    areas.push(new MagickGeometry(x, y, Math.ceil((left + width) / 100 * image.width) - x,
      Math.ceil((top + height) / 100 * image.height) - y));
  }
  if (!areas.length) throw new Error('settings');
  return areas;
}

function blurArea(image: IMagickImage, fields: Fields) {
  const areas = rectangles(image, fields);
  const amount = numberField(fields, 'strength', 1, 100) / 100;
  for (const area of areas) {
    image.clone((patch) => {
      patch.crop(area);
      patch.resetPage();
      patch.blur(0, Math.max(1, Math.min(100, Math.min(area.width, area.height) * (0.05 + amount * 0.7))));
      image.composite(patch, CompositeOperator.Copy, new Point(area.x, area.y));
    });
  }
}

function rgbaImage(bytes: Uint8Array, width: number, height: number, edit: (layer: IMagickImage) => void) {
  ImageMagick.read(bytes, new MagickReadSettings({ format: MagickFormat.Rgba, width, height, depth: 8 }), edit);
}

function overlayText(image: IMagickImage, fields: Fields, watermark: boolean) {
  const text = typeof fields.text === 'string' ? fields.text.trim().slice(0, 100) : '';
  if (!text) {
    if (watermark) throw new Error('settings');
    return;
  }
  const size = numberField(fields, 'text-size', 3, 40);
  const fontSize = Math.max(1, Math.floor(Math.min(image.width, image.height) * size / 100));
  const margin = Math.floor(Math.min(image.width, image.height) * 0.04);
  const width = image.width - margin * 2;
  const height = Math.min(image.height, Math.ceil(fontSize * 1.6));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('worker');
  context.font = `bold ${fontSize}px sans-serif`;
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.globalAlpha = watermark ? numberField(fields, 'opacity', 10, 100) / 100 : 1;
  context.lineWidth = Math.max(1, fontSize * 0.11);
  context.lineJoin = 'round';
  context.fillStyle = fields['text-color'] === 'black' ? '#000' : '#fff';
  context.strokeStyle = fields['text-color'] === 'black' ? '#fff' : '#000';
  context.strokeText(text, width / 2, height / 2, width - 1);
  context.fillText(text, width / 2, height / 2, width - 1);
  const y = fields.position === 'top' ? margin : fields.position === 'center'
    ? Math.floor((image.height - height) / 2) : Math.max(0, image.height - height - margin);
  const pixels = context.getImageData(0, 0, width, height).data;
  rgbaImage(new Uint8Array(pixels.buffer), width, height, (layer) => {
    image.composite(layer, CompositeOperator.Over, new Point(margin, y));
  });
}

const logoCorners = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);

function overlayLogo(image: IMagickImage, logo: IMagickImage, fields: Fields) {
  const corner = fields['logo-corner'];
  if (typeof corner !== 'string' || !logoCorners.has(corner)) throw new Error('settings');
  const size = numberField(fields, 'logo-size', 5, 50);
  const opacity = numberField(fields, 'opacity', 10, 100) / 100;
  const margin = Math.floor(Math.min(image.width, image.height) * 0.04);
  const maxWidth = image.width - margin * 2;
  const maxHeight = image.height - margin * 2;
  if (maxWidth < 1 || maxHeight < 1) throw new Error('settings');
  const scale = Math.min(image.width * size / 100 / logo.width, maxWidth / logo.width, maxHeight / logo.height);
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('settings');
  const width = Math.max(1, Math.floor(logo.width * scale));
  const height = Math.max(1, Math.floor(logo.height * scale));
  logo.resize(new MagickGeometry(`${width}x${height}!`));
  logo.resetPage();
  logo.alpha(AlphaAction.On);
  if (opacity < 1) logo.evaluate(Channels.Alpha, EvaluateOperator.Multiply, opacity);
  const x = corner.endsWith('right') ? image.width - margin - width : margin;
  const y = corner.startsWith('bottom') ? image.height - margin - height : margin;
  image.composite(logo, CompositeOperator.Over, new Point(x, y));
}

function removeBackground(image: IMagickImage, fields: Fields) {
  const { width, height } = image;
  if (width * height > maxBackgroundPixels) throw new Error('background');
  const distance = 255 * numberField(fields, 'tolerance', 0, 100) / 100;
  const corner = fields.corner;
  const start = (corner === 'bottom-left' || corner === 'bottom-right' ? (height - 1) * width : 0)
    + (corner === 'top-right' || corner === 'bottom-right' ? width - 1 : 0);
  const pixels = image.getPixels((data) => data.toByteArray(0, 0, width, height, 'RGBA')?.slice());
  if (!pixels) throw new Error('invalid');
  const [red, green, blue, alpha] = pixels.subarray(start * 4, start * 4 + 4);
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  let tail = 0;
  function visit(index: number) {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    if (pixels![offset + 3] !== 0 && (alpha === 0 || Math.max(
      Math.abs(pixels![offset] - red), Math.abs(pixels![offset + 1] - green), Math.abs(pixels![offset + 2] - blue),
    ) > distance)) return;
    pixels![offset + 3] = 0;
    queue[tail++] = index;
  }
  visit(start);
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    if (index % width > 0) visit(index - 1);
    if (index % width < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index + width < visited.length) visit(index + width);
  }
  return pixels;
}

export function editImage(image: IMagickImage, edit: Edit, fields: Fields, logo?: IMagickImage): { blob: Blob; extension: OutputFormat } {
  switch (edit) {
    case 'compress': return compress(image, fields);
    case 'resize': resizeFromFields(image, fields); break;
    case 'upscale': scale(image, Number(fields.factor)); break;
    case 'crop': image.crop(rectangles(image, fields)[0]); image.resetPage(); break;
    case 'rotate': image.rotate(Number(fields.angle)); image.resetPage(); break;
    case 'flip': if (fields.direction === 'vertical') image.flip(); else image.flop(); break;
    case 'watermark': {
      if (fields['watermark-mode'] === 'logo') {
        if (!logo) throw new Error('settings');
        overlayLogo(image, logo, fields);
      } else overlayText(image, fields, true);
      break;
    }
    case 'photo': {
      const brightness = numberField(fields, 'brightness', -100, 100);
      const contrast = numberField(fields, 'contrast', -100, 100);
      const saturation = numberField(fields, 'saturation', 0, 200);
      if (brightness || contrast) image.brightnessContrast(new Percentage(brightness), new Percentage(contrast), Channels.RGB);
      if (saturation !== 100) image.modulate(new Percentage(100), new Percentage(saturation), new Percentage(100));
      overlayText(image, fields, false);
      break;
    }
    case 'blur': blurArea(image, fields); break;
    case 'background': {
      const pixels = removeBackground(image, fields);
      let blob: Blob | undefined;
      rgbaImage(pixels, image.width, image.height, (layer) => {
        layer.alpha(AlphaAction.On);
        blob = encode(layer, 'png');
      });
      if (!blob) throw new Error('encode');
      return { blob, extension: 'png' };
    }
    case 'preview': scale(image, Math.min(1, 768 / Math.max(image.width, image.height))); break;
  }
  return { blob: encode(image, 'png'), extension: 'png' };
}
