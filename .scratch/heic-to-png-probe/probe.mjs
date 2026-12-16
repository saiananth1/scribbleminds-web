// Probe: can @imagemagick/magick-wasm run in Node (repo pkg 0.0.46) and
// convert tests/fixtures/image-tools/still.heic via the repo's readImages/convert logic?
// We replicate image-codecs.ts steps in JS (autoOrient, ICC->sRGB, strip, depth 8,
// frameCount 1 for HEIC, encode PNG) because the TS source needs strip-types.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagickx64, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const stillPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const bytes = new Uint8Array(await readFile(stillPath));
log('still.heic bytes', bytes.length);
log('ftyp major brand', String.fromCharCode(...bytes.subarray(8,12)));

// sharp metadata attempt on HEIC (may fail)
try {
  const m = await sharp(bytes).metadata();
  log('sharp metadata still.heic OK', JSON.stringify(m));
} catch (e) {
  log('sharp metadata still.heic FAILED:', e.message);
}

// header parse: search ispe box for dimensions (width,height BE uint32)
try {
  const buf = Buffer.from(bytes);
  const idx = buf.indexOf('ispe');
  log('ispe offset', idx);
  if (idx >= 0) {
    log('ispe width', buf.readUInt32BE(idx+8), 'height', buf.readUInt32BE(idx+12));
  }
} catch(e){ log('ispe parse failed', e.message); }

try {
  const wasmBytes = await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x64/magick.wasm', import.meta.url)));
  log('initializing x64 with bytes', wasmBytes.length);
  await initializeImageMagickx64(new Uint8Array(wasmBytes));
  log('initializeImageMagickx64(x64 bytes) OK');
} catch (e) {
  log('initializeImageMagickx64 FAILED:', e && e.message);
  process.exit(2);
}

try {
  ResourceLimits.width = 4096n; ResourceLimits.height = 4096n;
  ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n;
  ResourceLimits.disk = 0n; ResourceLimits.memory = 176n*1024n*1024n; ResourceLimits.maxMemoryRequest = 100n*1024n*1024n;
} catch(e){ log('resource limits set failed (non-fatal)', e.message); }

try {
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log('ping count', images.length, images.length? `first ${images[0].width}x${images[0].height} depth=${images[0].depth} alpha=${images[0].alpha} format=${images[0].format} colorSpace=${images[0].colorSpace} profiles=${images[0].profileNames}` : '');
  images.read(bytes, settings);
  log('read count', images.length);
  for (const image of images) {
    log(' before autoOrient', image.width, image.height, 'orientation?', image.orientation ?? '(n/a)');
    image.autoOrient();
    log(' after autoOrient', image.width, image.height);
    if (image.profileNames.includes('icc')) {
      log(' has icc profile -> would transform to sRGB profile (skipped details in probe?)');
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      log(' colorSpace not sRGB -> set sRGB, was', image.colorSpace);
      image.colorSpace = ColorSpace.sRGB;
    } else { log(' colorSpace already sRGB'); }
    image.resetPage();
    image.strip();
    image.depth = 8;
    log(' after strip/depth8', image.width, image.height, 'alpha=', image.alpha, 'depth=', image.depth);
  }
  const img = images[0];
  let pngBytes;
  img.write(MagickFormat.Png, (b) => { pngBytes = Uint8Array.from(b); });
  log('PNG bytes length', pngBytes.length);
  const outPath = fileURLToPath(new URL('../../public/examples/heic-to-png/still.png', import.meta.url));
  await writeFile(outPath, pngBytes);
  const meta = await sharp(pngBytes).metadata();
  log('sharp PNG metadata', JSON.stringify(meta));
  const raw = await sharp(pngBytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const px = (x,y)=>{ const o=(y*raw.info.width+x)*raw.info.channels; return [...raw.data.subarray(o,o+raw.info.channels)]; };
  log('pixel(8,12)', px(8,12), 'pixel(40,12)', px(40,12), 'pixel(0,0)', px(0,0));
  // also copy source heic to examples for download link, byte-identical fixture
  const srcCopy = fileURLToPath(new URL('../../public/examples/heic-to-png/still.heic', import.meta.url));
  await writeFile(srcCopy, bytes);
  log('wrote', outPath, 'and', srcCopy);
  images.dispose?.();
} catch (e) {
  log('CONVERT FAILED:', e && e.message);
  log(e && e.stack);
  if (e && e.relatedErrors) log('related', e.relatedErrors.map(x=>x.message));
  process.exit(3);
}
