// Probe: JPG -> WebP using repo-exact image-codecs.ts logic via
// @imagemagick/magick-wasm x86 build (browser variant, same as heic probes).
// readImages: autoOrient, ICC->sRGB transform if icc else set sRGB, resetPage, strip, depth=8.
// prepareOutput(webp): quality = typed ?? 100; lossless define = (quality===undefined); method=3.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const wasm = new Uint8Array(await readFile(here('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm')));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { console.log('limits', e.message); }
const srgbSrc = await readFile(here('../../src/tools/image/srgb-profile.ts'), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];

// --- deterministic photographic JPG: seeded raw buffer via sharp, quality 90 ---
function mulberry32(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const W = 640, H = 400;
const rand = mulberry32(20261214);
const raw = Buffer.alloc(W * H * 3);
// coarse noise grid smoothed by bilinear-ish sampling for texture
const grid = 9, gw = Math.ceil(W / grid) + 2, gh = Math.ceil(H / grid) + 2;
const noise = Array.from({ length: gw * gh }, () => rand() * 2 - 1);
const fine = Array.from({ length: W * H }, () => rand() * 2 - 1);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 3;
  const horizon = H * 0.55 + Math.sin(x * 0.012) * 14 + Math.sin(x * 0.045 + 1.7) * 5;
  let r, g, b;
  if (y < horizon) { // sky gradient + sun
    const t = y / horizon;
    r = 92 + t * 70; g = 145 + t * 55; b = 205 - t * 40;
    const dx = x - W * 0.72, dy = y - H * 0.24, d = Math.hypot(dx, dy);
    const sun = Math.exp(-(d * d) / (2 * 26 * 26));
    r += sun * 130; g += sun * 105; b += sun * 30;
    const cloud = Math.sin(x * 0.03 + y * 0.08) * Math.cos(y * 0.05 - x * 0.01);
    r += cloud * 8; g += cloud * 8; b += cloud * 6;
  } else { // hills / field
    const t = (y - horizon) / Math.max(1, H - horizon);
    r = 78 - t * 25; g = 122 + t * 18; b = 58 + t * 10;
    const path = Math.abs(x - (W * 0.38 + (y - horizon) * 0.35));
    if (path < 16) { r = 168; g = 142; b = 104; }
  }
  const gx = Math.min(gw - 2, Math.floor(x / grid)), gy = Math.min(gh - 2, Math.floor(y / grid));
  const fx = (x % grid) / grid, fy = (y % grid) / grid;
  const n0 = noise[gy * gw + gx] * (1 - fx) * (1 - fy) + noise[gy * gw + gx + 1] * fx * (1 - fy)
    + noise[(gy + 1) * gw + gx] * (1 - fx) * fy + noise[(gy + 1) * gw + gx + 1] * fx * fy;
  const idx = y * W + x;
  const tex = n0 * 20 + fine[idx] * 9;
  raw[o] = Math.max(0, Math.min(255, Math.round(r + tex)));
  raw[o + 1] = Math.max(0, Math.min(255, Math.round(g + tex * 0.9)));
  raw[o + 2] = Math.max(0, Math.min(255, Math.round(b + tex * 0.8)));
}
const photoJpg = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
await writeFile(here('./photo.jpg'), photoJpg);
console.log('generated photo.jpg', W + 'x' + H, photoJpg.length, 'bytes (sharp jpeg q90)');

async function convert(bytes, quality) {
  const settings = new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  const img = images[0];
  const before = { w: img.width, h: img.height, alpha: String(img.alpha), profiles: img.profileNames };
  img.quality = quality ?? 100;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  images.dispose?.();
  return { out, before };
}

async function run(label, bytes, qualities, savePrefix) {
  const metaIn = await sharp(bytes).metadata();
  console.log(`\n== ${label}: input ${bytes.length} bytes, sharp ${metaIn.width}x${metaIn.height} hasAlpha=${metaIn.hasAlpha} orientation=${metaIn.orientation ?? '-'} icc=${metaIn.icc ? metaIn.icc.length : 0} exif=${metaIn.exif ? metaIn.exif.length : 0}`);
  for (const q of qualities) {
    const { out, before } = await convert(bytes, q);
    const m = await sharp(out).metadata();
    console.log(`  quality=${q === undefined ? 'blank(default lossless)' : q}: magick ${before.w}x${before.h} -> WebP ${out.length} bytes, sharp ${m.format} ${m.width}x${m.height} hasAlpha=${m.hasAlpha} exif=${m.exif ? m.exif.length : 0} icc=${m.icc ? m.icc.length : 0}`);
    if (savePrefix) await writeFile(here(`./${savePrefix}-${q === undefined ? 'default' : q}.webp`), out);
  }
}

await run('photo.jpg (generated)', photoJpg, [undefined, 92, 80, 100], 'photo');
const rgb = new Uint8Array(await readFile(here('../../tests/fixtures/image-tools/rgb.jpg')));
await run('rgb.jpg fixture', rgb, [undefined, 92, 100], 'rgb');
const oriented = new Uint8Array(await readFile(here('../../tests/fixtures/image-tools/oriented.jpg')));
await run('oriented.jpg fixture', oriented, [undefined], 'oriented');
console.log('\ndone');
