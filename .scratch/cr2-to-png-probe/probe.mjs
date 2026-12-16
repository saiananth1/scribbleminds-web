import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, ResourceLimits } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Real fixture provenance: tests/fixtures/image-tools/canon-eos-20d.cr2 (CC0 sample per
// docs/research/browser-image-verification.md, SHA-256 db78660d...03), copied byte-identical to
// tests/fixtures/examples/cr2-to-png/canon-eos-20d.cr2. NO CR2 bytes are invented here.
// EXIF/dims observed in this probe are recorded in the probe log only; the landing page uses
// only the verified decode-path numbers (fixture size, developed dims, output size/pixels).

const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/cr2-to-png/canon-eos-20d.cr2', import.meta.url));
const bytes = new Uint8Array(await readFile(fixturePath));
const sha = (b) => createHash('sha256').update(b).digest('hex');
console.log('fixture bytes', bytes.length, 'sha256', sha(bytes));
console.log(' header bytes 0..3', [...bytes.subarray(0, 4)], 'bytes 8..11', [...bytes.subarray(8, 12)],
  'ascii(8,4)', JSON.stringify(String.fromCharCode(...bytes.subarray(8, 12))));
console.log(' identify() TIFF branch: littleEndian(getUint32(0)==0x49492a00)=', new DataView(bytes.buffer).getUint32(0).toString(16),
  ' ascii(8,4)==="CR\\x02\\x00" =', String.fromCharCode(...bytes.subarray(8, 12)) === 'CR\x02\x00');

// ---- Parse TIFF IFD chain manually (diagnostic only: what previews sit inside, vs developed output)
function parseIfds(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
  const ifds = [];
  let off = view.getUint32(4, le);
  for (let n = 0; off && off + 2 <= buf.length && n < 6; n++) {
    const count = view.getUint16(off, le);
    const tags = {};
    for (let i = 0; i < count; i++) {
      const e = off + 2 + i * 12;
      const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), total = view.getUint32(e + 4, le);
      const sz = (typeSize[type] || 1) * total;
      const valOff = sz <= 4 ? e + 8 : view.getUint32(e + 8, le);
      const vals = [];
      for (let k = 0; k < Math.min(total, 4); k++) {
        if (type === 3) vals.push(view.getUint16(valOff + k * 2, le));
        else if (type === 4) vals.push(view.getUint32(valOff + k * 4, le));
        else if (type === 1 || type === 7) vals.push(buf[valOff + k]);
      }
      tags[tag] = { type, total, vals, valOff: sz <= 4 ? null : valOff };
    }
    ifds.push({ index: n, offset: off, count, tags });
    off = view.getUint32(off + 2 + count * 12, le);
  }
  return ifds;
}
const ifds = parseIfds(bytes);
let biggestPreview = null;
for (const ifd of ifds) {
  const t = ifd.tags;
  const line = {
    ifd: ifd.index, tags: ifd.count,
    width: t[256]?.vals, height: t[257]?.vals, bits: t[258]?.vals, compression: t[259]?.vals,
    photometric: t[262]?.vals, orientation: t[274]?.vals,
    stripOffsets: t[273]?.vals, stripByteCounts: t[279]?.vals, stripCount: t[273]?.total,
  };
  console.log(' IFD', JSON.stringify(line));
  if (t[259]?.vals[0] === 6 && t[273] && t[279]) { // JPEG-compressed strip(s): embedded preview candidate
    const off0 = t[273].vals[0], len0 = t[279].vals[0];
    const cand = bytes.subarray(off0, off0 + len0);
    if (!biggestPreview || len0 > biggestPreview.bytes.length) biggestPreview = { ifd: ifd.index, bytes: Buffer.from(cand), width: t[256]?.vals[0], height: t[257]?.vals[0] };
  }
}
if (biggestPreview) {
  console.log(` embedded JPEG preview candidate: IFD${biggestPreview.ifd} ${biggestPreview.width}x${biggestPreview.height} declared, ${biggestPreview.bytes.length} bytes, magic`, [...biggestPreview.bytes.subarray(0, 3)]);
  try {
    const meta = await sharp(biggestPreview.bytes).metadata();
    console.log('  sharp preview meta', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, space: meta.space, channels: meta.channels }));
    const raw = await sharp(biggestPreview.bytes).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => { const o = (y * raw.info.width + x) * raw.info.channels; return [...raw.data.subarray(o, o + raw.info.channels)]; };
    const cw = raw.info.width, ch = raw.info.height;
    for (const [x, y] of [[Math.floor(cw / 2), Math.floor(ch / 2)], [Math.floor(cw / 4), Math.floor(ch / 4)], [Math.floor(cw * 3 / 4), Math.floor(ch * 3 / 4)]])
      console.log(`  preview pixel ${x},${y}`, px(x, y));
  } catch (e) { console.log('  preview sharp decode failed:', e.message); }
} else console.log(' no JPEG-compressed IFD strip found');

// ---- Magick WASM x86 (browser variant, same bytes image-worker.ts loads)
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);
// Mirror image-worker.ts ResourceLimits (worker sets these before readImages)
try {
  ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n;
  ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n;
  ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n;
  console.log(' ResourceLimits mirrored from image-worker.ts');
} catch (e) { console.log(' ResourceLimits set failed (continuing):', e.message); }

function safe(fn) { try { return fn(); } catch { return 'n/a'; } }
function describe(label, image) {
  console.log(` ${label}: ${image.width}x${image.height} depth=${safe(() => image.depth)} colorSpace=${safe(() => image.colorSpace)} hasAlpha=${safe(() => image.hasAlpha)} profiles=${JSON.stringify(safe(() => image.profileNames))} orientation=${safe(() => image.orientation)} format=${safe(() => image.format)}`);
}

// Code-equivalent mirror of src/tools/image/image-codecs.ts readImages()+convert(to=png):
//  settings = {format: MagickFormat.Cr2, frameCount: 1}            (cr2 not gif/webp => frameCount 1)
//  if (from==='dng'||from==='cr2') settings.setDefine(MagickFormat.Dng,'use-camera-wb',true)  <-- AS CODED (Dng, not Cr2)
//  ping -> validateFrames (4096/side, 12.5MP) -> read -> validateFrames
//  per image: autoOrient(); icc? transformColorSpace(srgbProfile) : colorSpace=sRGB if !=; resetPage(); strip(); depth=8
//  convert png: resizeConversion (blank=no-op; width fitted Lanczos), prepareOutput(png)=no-op, write Png
function magickConvert(mode, fitWidth) {
  const t0 = Date.now();
  const settings = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
  if (mode === 'coded') settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  else if (mode === 'cr2define') settings.setDefine(MagickFormat.Cr2, 'use-camera-wb', true);
  else if (mode === 'none') { /* no define */ }
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(`[mode=${mode} fitWidth=${fitWidth}] ping len=${images.length}`);
  describe('ping', images[0]);
  images.read(bytes, settings);
  describe('read (before autoOrient)', images[0]);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      console.log(' icc branch: transformColorSpace(bundled sRGB)');
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) {
      console.log(` colorSpace branch: set sRGB (was ${image.colorSpace})`);
      image.colorSpace = ColorSpace.sRGB;
    } else console.log(' colorSpace branch: already sRGB');
    image.resetPage(); image.strip(); image.depth = 8;
  }
  describe('decoded (after autoOrient/icc-or-sRGB/strip/depth8)', images[0]);
  const image = images[0];
  if (fitWidth !== undefined) {
    const scale = Math.min(fitWidth / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${fitWidth} -> ${tw}x${th} (Lanczos)`);
  }
  let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  console.log(`[mode=${mode} fitWidth=${fitWidth}] PNG bytes ${out.length} sha256 ${sha(out)} in ${Date.now() - t0}ms`);
  return out;
}

async function samples(label, buffer, points) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x, y] of points) {
    const o = (y * r.info.width + x) * r.info.channels;
    console.log(' ', label, `pixel ${x},${y}`, [...r.data.subarray(o, o + 4)]);
  }
  return r;
}

const centrePoints = [[1761, 1174], [881, 587], [2641, 1761], [100, 100], [3400, 2200], [1761, 100], [100, 1174]];

const coded = magickConvert('coded', undefined);
console.log(' coded PNG meta', JSON.stringify(await sharp(coded).metadata()));
console.log(' coded PNG stats', JSON.stringify((await sharp(coded).stats()).channels.map(c => ({ min: c.min, max: c.max, mean: Math.round(c.mean * 10) / 10, stdev: Math.round(c.stdev * 10) / 10 }))));
await samples('coded-PNG', coded, centrePoints);

const none = magickConvert('none', undefined);
console.log(' none-define PNG identical to coded?', Buffer.from(none).equals(Buffer.from(coded)));
await samples('none-PNG', none, [[1761, 1174], [881, 587], [2641, 1761]]);

const cr2def = magickConvert('cr2define', undefined);
console.log(' cr2-define PNG identical to coded?', Buffer.from(cr2def).equals(Buffer.from(coded)));
await samples('cr2define-PNG', cr2def, [[1761, 1174], [881, 587], [2641, 1761]]);

const fitted = magickConvert('coded', 1200);
console.log(' fitted(w1200) PNG meta', JSON.stringify(await sharp(fitted).metadata()));
await samples('fitted-PNG', fitted, [[600, 400], [300, 250], [1000, 650], [50, 50]]);

// ---- Refusal diagnostics: bad bytes named .cr2 (identify logic replicated; worker throws 'invalid')
console.log('REFUSAL bad bytes "not a cr2..." (<12b): identify branch length<12 => undefined (image-worker: from!=expected => invalid)');
try {
  const s = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(new Uint8Array(Buffer.from('not a cr2 at all, plain text bytes')), s);
  console.log(' magick ping bad bytes unexpectedly len', c.length, safe(() => `${c[0].width}x${c[0].height}`)); c.dispose();
} catch (e) { console.log(' magick ping bad bytes throws:', e.message); }
try {
  const s = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(bytes.subarray(0, 1000), s); c.read(bytes.subarray(0, 1000), s);
  console.log(' truncated fixture: read len', c.length, safe(() => `${c[0].width}x${c[0].height}`)); c.dispose();
} catch (e) { console.log(' truncated fixture read throws:', e.message); }
console.log('done');
