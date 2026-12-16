import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for webp->gif:
// identify: RIFF/WEBP -> 'webp'.
// readImages(bytes,'webp'): animated=true (from gif/webp), MagickReadSettings{format:WebP,
//   frameCount:undefined}; ping -> validateFrames(animated) -> read -> validateFrames ->
//   coalesce() if >1 -> per image autoOrient(); icc? transform to sRGB : !=sRGB set sRGB;
//   resetPage(); strip(); depth=8.
// validateFrames: len==0 invalid; >48 frames dimensions; checkDimensions per frame +
//   canvas (4096/side, 12.5MP); animated canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'gif',fields): quality field absent for gif (conversionDefinition lossy=false,
//   so only width/height). If len===1 OR to not in {gif,webp}: still branch
//   resizeConversion(images[0]); encode(images[0],'gif') -> prepareOutput(gif) on images[0].
//   ELSE (multi-frame to gif): for EACH image resizeConversion(image) + prepareOutput(image),
//   then images.write(Gif, verifyOutput) as a collection.
// prepareOutput(gif): NO branch in image-codecs.ts (only jpg/avif/webp/tiff have branches),
//   so gif output uses Magick defaults; delay/loop/disposal carried by the collection images.
// verifyOutput: identify(bytes)==='gif' (GIF89a/GIF87a header).
// resizeConversion: fit-inside Lanczos per-image using its own width/height, scale=min ratios.
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only creates the WebP
//   starting fixtures (animated WebP via sharp animated output from a sharp GIF input) and
//   decodes/measures outputs, never performs the webp->gif conversion under test. Browser
//   byte-equality is asserted (or not) by tests/webp-to-gif-landing.spec.ts, not proven here.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/webp-to-gif/', import.meta.url));
await mkdir(fxDir, { recursive: true });
const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }

// --- Starting pixels (same starting picture as gif-to-webp fixtures, rebuilt as WebP here)
function staticRaw() {
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (x < 32) { raw[o] = 220; raw[o+1] = 36; raw[o+2] = 34; raw[o+3] = 255; }
    else if (y < 16) { /* transparent: 0,0,0,0 */ }
    else { raw[o] = 32; raw[o+1] = 120; raw[o+2] = 208; raw[o+3] = 255; }
  }
  return raw;
}
function greenRaw() {
  const r = Buffer.alloc(W * H * 4);
  for (let k = 0; k < W * H; k++) { const o = k * 4; r[o] = 36; r[o+1] = 180; r[o+2] = 90; r[o+3] = 255; }
  return r;
}
const animStacked = Buffer.concat([staticRaw(), greenRaw()]);

// static.webp (published source fixture): lossless sharp WebP of the static picture.
const staticWebp = await sharp(staticRaw(), { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
await writeFile(fxDir + 'static.webp', staticWebp);
console.log('static.webp bytes', staticWebp.length, JSON.stringify(await sharp(staticWebp).metadata()));

// animated.webp (published source fixture): distinct delays 120/240 ms, loop 3.
// Built as instructed via sharp animated output from a GIF input: first make the GIF
// (sharp .gif with delay/loop), then sharp(animated:true).webp({delay,loop,lossless}).
async function animatedWebpFromGif(delays, loop) {
  const gif = await sharp(animStacked, { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } })
    .gif({ delay: delays, loop }).toBuffer();
  const webp = await sharp(gif, { animated: true }).webp({ delay: delays, loop, lossless: true }).toBuffer();
  return { gif, webp };
}
const mainAnim = await animatedWebpFromGif([120, 240], 3);
await writeFile(here + 'animated-source.gif', mainAnim.gif);
await writeFile(fxDir + 'animated.webp', mainAnim.webp);
console.log('animated intermediate gif bytes', mainAnim.gif.length, JSON.stringify(await sharp(mainAnim.gif).metadata()));
console.log('animated.webp bytes', mainAnim.webp.length, JSON.stringify(await sharp(mainAnim.webp).metadata()));

// Probe-only variants.
const loop0 = await animatedWebpFromGif([100, 100], 0);
console.log('loop0 probe webp', loop0.webp.length, JSON.stringify(await sharp(loop0.webp).metadata()));
const odd = await animatedWebpFromGif([33, 105], 1);
console.log('odd probe webp (33/105 loop1)', odd.webp.length, JSON.stringify(await sharp(odd.webp).metadata()));
// Tiny delays: sharp/libwebp refuse ANMF durations of 4/0 ms on encode (both the
// via-GIF route and direct raw stacking come out as 100/100 ms), so the tiny probe
// WebP is the published animated.webp with its two ANMF duration fields (24-bit LE
// at payload+12) patched in place to 4 ms and 0 ms. Lengths and frame payloads are
// unchanged, so it stays a valid animated WebP; sharp metadata confirms the delays.
function patchedWebp(base, durationsMs) {
  const buf = Buffer.from(base);
  let off = 12, idx = 0;
  while (off + 8 <= buf.length) {
    const type = buf.subarray(off, off + 4).toString('ascii');
    const size = buf.readUInt32LE(off + 4);
    if (type === 'ANMF') { buf.writeUIntLE(durationsMs[idx++], off + 8 + 12, 3); }
    off = off + 8 + size + (size % 2);
  }
  return buf;
}
async function animatedWebpRaw(delays, loop) {
  const webp = await sharp(animStacked, { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } })
    .webp({ delay: delays, loop, lossless: true }).toBuffer();
  return { webp };
}
const tiny = { webp: patchedWebp(mainAnim.webp, [4, 0]) };
console.log('tiny probe webp (4/0 loop3, ANMF-patched)', tiny.webp.length, JSON.stringify(await sharp(tiny.webp).metadata()));
const tinyB = await animatedWebpRaw([15, 25], 0);
console.log('tinyB probe webp (15/25 loop0, direct raw)', tinyB.webp.length, JSON.stringify(await sharp(tinyB.webp).metadata()));

// Alpha-ramp probe-only static WebP: colour 200,40,80, alpha = x*4 (0..252) across width, all rows.
const alphaRaw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  alphaRaw[o] = 200; alphaRaw[o+1] = 40; alphaRaw[o+2] = 80; alphaRaw[o+3] = x * 4;
}
const alphaWebp = await sharp(alphaRaw, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
console.log('alpha-ramp probe webp', alphaWebp.length, JSON.stringify(await sharp(alphaWebp).metadata()));

// Palette probe-only static WebP: every pixel a distinct-ish colour (64*32 combos).
const palRaw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  palRaw[o] = x * 4; palRaw[o+1] = y * 8; palRaw[o+2] = (x * 2 + y * 4) % 256; palRaw[o+3] = 255;
}
const palWebp = await sharp(palRaw, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
{
  const u = new Set();
  for (let i = 0; i < palRaw.length; i += 4) u.add(`${palRaw[i]},${palRaw[i+1]},${palRaw[i+2]}`);
  console.log('palette probe input unique RGB', u.size, 'webp bytes', palWebp.length);
}

// --- WebP RIFF parse (source fixtures)
function u24le(buf, o) { return buf[o] | (buf[o+1] << 8) | (buf[o+2] << 16); }
function parseChunks(buf, start, end) {
  const out = []; let i = start;
  while (i + 8 <= end) {
    const type = buf.subarray(i, i + 4).toString('ascii');
    const size = buf.readUInt32LE(i + 4);
    out.push({ type, size, offset: i, payload: i + 8 });
    i = i + 8 + size + (size % 2);
  }
  return out;
}
function parseWebP(buf, label) {
  const riff = buf.subarray(0, 4).toString('ascii'), webp = buf.subarray(8, 12).toString('ascii');
  console.log(label, `bytes=${buf.length} riff=${riff}/${webp}`);
  let frames = 0;
  for (const c of parseChunks(buf, 12, buf.length)) {
    let extra = '';
    if (c.type === 'VP8X') {
      const flags = buf[c.payload];
      extra = `flags=0x${flags.toString(16)} canvas=${u24le(buf, c.payload + 4) + 1}x${u24le(buf, c.payload + 7) + 1}`;
    } else if (c.type === 'ANIM') {
      extra = `bgBytes(BGRA)=${[...buf.subarray(c.payload, c.payload + 4)]} loopCount=${buf.readUInt16LE(c.payload + 4)} (0=infinite)`;
    } else if (c.type === 'ANMF') {
      const flagByte = buf[c.payload + 15];
      const subs = parseChunks(buf, c.payload + 16, c.payload + c.size);
      extra = `frame${frames++} x=${u24le(buf, c.payload) * 2} y=${u24le(buf, c.payload + 3) * 2} w=${u24le(buf, c.payload + 6) + 1} h=${u24le(buf, c.payload + 9) + 1} durationMs=${u24le(buf, c.payload + 12)} blendBit=${(flagByte >> 1) & 1} disposeBit=${flagByte & 1} subchunks=[${subs.map((s) => `${s.type}(${s.size})`).join(',')}]`;
    } else if (c.type === 'VP8L' || c.type === 'VP8 ' || c.type === 'ALPH') {
      extra = `firstBytes=${[...buf.subarray(c.payload, Math.min(c.payload + 8, c.payload + c.size))].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`;
    }
    console.log(`  ${label} chunk ${c.type} size=${c.size} @${c.offset} ${extra}`);
  }
}
parseWebP(staticWebp, 'SRC static.webp');
parseWebP(mainAnim.webp, 'SRC animated.webp');
parseWebP(odd.webp, 'SRC odd.webp');
parseWebP(tiny.webp, 'SRC tiny.webp');
parseWebP(tinyB.webp, 'SRC tinyB.webp');

// --- GIF byte parse: NETSCAPE loop + GCE delays/disposal/transparency (simple block walk)
function parseGif(buf, label) {
  const packed0 = buf[10];
  const gctSize = packed0 & 0x80 ? 3 * (2 ** ((packed0 & 7) + 1)) : 0;
  console.log(label, `bytes=${buf.length} header=${buf.subarray(0, 6).toString('ascii')} logical=${buf.readUInt16LE(6)}x${buf.readUInt16LE(8)} packed=0x${packed0.toString(16)} gctEntries=${gctSize / 3} bgIndex=${buf[11]} aspect=${buf[12]}`);
  let i = 13 + gctSize;
  let frame = 0, loopRaw = null;
  if (gctSize) console.log(label, `GCT first entries=${[...buf.subarray(13, 13 + Math.min(gctSize, 15))].join(',')}`);
  while (i < buf.length) {
    const b = buf[i];
    if (b === 0x21) {
      const tag = buf[i + 1];
      if (tag === 0xF9) {
        const packed = buf[i + 3];
        console.log(label, `GCE before frame ${frame}: delayCs=${buf.readUInt16LE(i + 4)} delayMs=${buf.readUInt16LE(i + 4) * 10} packed=0x${packed.toString(16).padStart(2, '0')} disposal=${(packed >> 2) & 7} userInput=${(packed >> 1) & 1} transparentFlag=${packed & 1} transIndex=${buf[i + 6]} bytes=${[...buf.subarray(i, i + 8)].map((x) => x.toString(16).padStart(2, '0')).join(' ')}`);
        i += 8;
      } else if (tag === 0xFF) {
        const sz = buf[i + 2];
        const app = buf.subarray(i + 3, i + 3 + sz).toString('ascii');
        let j = i + 3 + sz; let first = true; const data = [];
        while (buf[j] !== 0) { if (first && app.startsWith('NETSCAPE')) data.push(buf.readUInt16LE(j + 2)); first = false; j += 1 + buf[j]; }
        if (app.startsWith('NETSCAPE')) loopRaw = data[0];
        console.log(label, `APP ext '${app}' netscapeLoopRaw=${app.startsWith('NETSCAPE') ? data[0] : 'n/a'}`);
        i = j + 1;
      } else {
        let j = i + 2;
        while (j < buf.length && buf[j] !== 0) { j += 1 + buf[j]; }
        console.log(label, `EXT 0x${tag.toString(16)} skipped at ${i} -> ${j + 1}`);
        i = j + 1;
      }
    } else if (b === 0x2C) {
      const fw = buf.readUInt16LE(i + 5), fh = buf.readUInt16LE(i + 7);
      const packed = buf[i + 9];
      const lct = packed & 0x80 ? 2 ** ((packed & 7) + 1) : 0;
      console.log(label, `frame ${frame} descriptor @${i}: left=${buf.readUInt16LE(i + 1)} top=${buf.readUInt16LE(i + 3)} ${fw}x${fh} packed=0x${packed.toString(16)} lctEntries=${lct} interlace=${(packed >> 6) & 1}`);
      i += 10 + (lct ? 3 * lct : 0);
      console.log(label, `frame ${frame} LZW min code size=${buf[i]}`);
      i += 1;
      while (i < buf.length && buf[i] !== 0) { i += 1 + buf[i]; }
      i += 1; frame++;
    } else if (b === 0x3B) { console.log(label, `trailer at ${i}; frames=${frame} netscapeLoopRaw=${loopRaw}`); break; }
    else { console.log(label, `unknown byte 0x${b.toString(16)} at ${i}`); break; }
  }
  return { frames: frame, loopRaw };
}

async function describeGif(buf, label, srcWebp) {
  parseGif(buf, label);
  let meta;
  try { meta = await sharp(buf).metadata(); } catch (e) { console.log(label, 'sharp meta FAILED', String(e)); return; }
  console.log(label, 'sharp meta', JSON.stringify(meta));
  const pages = meta.pages || 1;
  for (let p = 0; p < pages; p++) {
    try {
      const d = await sharp(buf, { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const u = new Set();
      for (let k = 0; k < d.data.length; k += 4) u.add(`${d.data[k]},${d.data[k+1]},${d.data[k+2]},${d.data[k+3]}`);
      console.log(`${label} page${p} uniqueRGBA=${u.size} uniquesSample=${[...u].slice(0, 8).join(' | ')}`);
      for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31], [56, 8], [4, 8], [20, 4], [24, 12]]) {
        if (x < d.info.width && y < d.info.height) console.log(`${label} page${p} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
      }
      if (srcWebp) {
        const sMeta = await sharp(srcWebp).metadata();
        if (p < (sMeta.pages || 1)) {
          const s = await sharp(srcWebp, { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          if (s.info.width === d.info.width && s.info.height === d.info.height) {
            let maxRgb = 0, sum = 0, n = 0, maxA = 0; const seen = new Set();
            for (let k = 0; k < d.data.length; k += 4) {
              seen.add(`${d.data[k]},${d.data[k+1]},${d.data[k+2]},${d.data[k+3]}`);
              const dA = Math.abs(d.data[k+3] - s.data[k+3]); if (dA > maxA) maxA = dA;
              if (s.data[k+3] === 255 && d.data[k+3] === 255) {
                for (let ch = 0; ch < 3; ch++) { const dd = Math.abs(d.data[k+ch] - s.data[k+ch]); if (dd > maxRgb) maxRgb = dd; sum += dd; n++; }
              }
            }
            console.log(`${label} page${p} deviation vs src webp page${p} (both-opaque RGB only): max=${maxRgb} mean=${n ? (sum / n).toFixed(3) : 'n/a'} alphaMaxAll=${maxA} uniqueRGBA=${seen.size}`);
          } else console.log(`${label} page${p} dims differ from src page, skip deviation`);
        }
      }
    } catch (e) { console.log(`${label} page${p} decode FAILED`, String(e)); }
  }
}

// --- Magick mirror
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');
const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48, maxAnimationPixels = 12_000_000;
function checkDimensions(w, h) { if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions'); }
function validateMirror(images, animated, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const image of images) { const { width, height, page } = image; checkDimensions(width, height); cw = Math.max(cw, page.width, width + Math.max(0, page.x)); ch = Math.max(ch, page.height, height + Math.max(0, page.y)); }
  checkDimensions(cw, ch);
  if (animated && cw * ch * images.length > maxAnimationPixels) throw new Error('dimensions');
  console.log(label, 'validate OK frames', images.length, 'canvas', cw, 'x', ch, 'animPx', animated ? cw * ch * images.length : 'n/a');
}
function imgInfo(im, label) {
  let extra = '';
  for (const k of ['delay', 'ticksPerSecond', 'iterations', 'scene', 'animationDelay', 'animationIterations']) {
    try { extra += ` ${k}=${im[k]}`; } catch (e) { extra += ` ${k}Err`; }
  }
  try { extra += ` artifactNames=${im.artifactNames}`; } catch (e) {}
  console.log(label, `${im.width}x${im.height}`, 'page', JSON.stringify({ w: im.page.width, h: im.page.height, x: im.page.x, y: im.page.y }), 'depth', im.depth, 'hasAlpha', im.hasAlpha, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, extra);
}
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length);
  for (let i = 0; i < images.length; i++) imgInfo(images[i], `${label} ping[${i}]`);
  validateMirror(images, true, label + ' ping');
  images.read(bytes, settings);
  console.log(label, 'read len', images.length);
  for (let i = 0; i < images.length; i++) imgInfo(images[i], `${label} read[${i}]`);
  validateMirror(images, true, label + ' read');
  if (images.length > 1) { images.coalesce(); console.log(label, 'after coalesce len', images.length); for (let i = 0; i < images.length; i++) imgInfo(images[i], `${label} coalesced[${i}]`); }
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  for (let i = 0; i < images.length; i++) imgInfo(images[i], `${label} postproc[${i}]`);
  return images;
}
function resizeMirror(image, widthField, heightField, label) {
  if (widthField === undefined && heightField === undefined) return;
  const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
  const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
  console.log(label, `resize ${image.width}x${image.height} -> ${tw}x${th} (scale ${scale})`);
  if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
}
function prepareMirror(image, label) {
  // image-codecs prepareOutput has no gif branch: no quality/define changes.
  console.log(label, 'prepareOutput gif: no-op (no gif branch in image-codecs.ts)');
}
function convertMirror(images, label, { widthField, heightField } = {}) {
  // EXACT convert() branch for to='gif': len===1 -> still; else animated collection.
  if (images.length === 1) {
    resizeMirror(images[0], widthField, heightField, label + ' still');
    prepareMirror(images[0], label + ' still');
    let out; images[0].write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
    console.log(label, 'STILL branch bytes', out.length, Buffer.from(out.subarray(0, 6)).toString('ascii'));
    return out;
  }
  console.log(label, `ANIMATED branch: len=${images.length} >1 and to=gif -> per-frame resize+prepare, collection write`);
  for (const image of images) { resizeMirror(image, widthField, heightField, label); prepareMirror(image, label); }
  let out; images.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
  console.log(label, 'ANIMATED branch bytes', out.length, Buffer.from(out.subarray(0, 6)).toString('ascii'));
  return out;
}
async function runCase(srcBytes, srcLabel, caseLabel, opts, outFile, publishName) {
  console.log(`\n=== CASE ${caseLabel} (src=${srcLabel} opts=${JSON.stringify(opts)}) ===`);
  const images = readMirror(new Uint8Array(srcBytes), caseLabel);
  const out = convertMirror(images, caseLabel, opts);
  await writeFile(here + outFile, out);
  if (publishName) await writeFile(fxDir + publishName, out);
  await describeGif(Buffer.from(out), caseLabel, srcBytes);
  images.dispose();
  return out;
}

// Cases
await runCase(staticWebp, 'static.webp', 'STATIC blank', {}, 'static-blank.gif', 'static.gif');
await runCase(staticWebp, 'static.webp', 'STATIC w32', { widthField: 32 }, 'static-w32.gif', null);
await runCase(mainAnim.webp, 'animated.webp', 'ANIM blank', {}, 'animated-blank.gif', 'animated.gif');
await runCase(mainAnim.webp, 'animated.webp', 'ANIM w32', { widthField: 32 }, 'animated-w32.gif', null);
await runCase(loop0.webp, 'loop0.webp(probe-only)', 'LOOP0 blank', {}, 'loop0-blank.gif', null);
await runCase(odd.webp, 'odd.webp(probe-only)', 'ODD 33/105 loop1 blank', {}, 'odd-blank.gif', null);
await runCase(tiny.webp, 'tiny.webp(probe-only,ANMF-patched)', 'TINY 4/0 loop3 blank', {}, 'tiny-blank.gif', null);
await runCase(tinyB.webp, 'tinyB.webp(probe-only,direct)', 'TINYB 15/25 loop0 blank', {}, 'tinyB-blank.gif', null);
const alphaOut = await runCase(alphaWebp, 'alpha-ramp.webp(probe-only)', 'ALPHA-RAMP blank', {}, 'alpha-blank.gif', null);
{
  const d = await sharp(Buffer.from(alphaOut)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('ALPHA-RAMP sampled x (input alpha=x*4) -> output pixel at (x,16):');
  for (const x of [0, 4, 8, 12, 16, 20, 24, 28, 30, 31, 32, 33, 36, 40, 48, 56, 63]) {
    console.log(`  x=${x} inAlpha=${x * 4} out=${pxFrom(d.data, d.info, x, 16)}`);
  }
  // Find threshold: first x where output alpha=255 scanning left->right.
  let firstOpaque = -1;
  for (let x = 0; x < W; x++) { if (pxFrom(d.data, d.info, x, 16)[3] === 255) { firstOpaque = x; break; } }
  let lastTrans = -1;
  for (let x = W - 1; x >= 0; x--) { if (pxFrom(d.data, d.info, x, 16)[3] === 0) { lastTrans = x; break; } }
  console.log(`ALPHA-RAMP firstOpaqueX=${firstOpaque} (inAlpha=${firstOpaque * 4}) lastTransparentX=${lastTrans} (inAlpha=${lastTrans * 4})`);
}
await runCase(palWebp, 'palette.webp(probe-only)', 'PALETTE blank', {}, 'palette-blank.gif', null);

// Alpha-edge probe-only static WebP: exact alphas around the snap point, repeated every row.
const edgeAlphas = [120, 124, 125, 126, 127, 128, 129, 132];
const edgeRaw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  edgeRaw[o] = 200; edgeRaw[o+1] = 40; edgeRaw[o+2] = 80; edgeRaw[o+3] = edgeAlphas[x % edgeAlphas.length];
}
const edgeWebp = await sharp(edgeRaw, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
const edgeOut = await runCase(edgeWebp, 'alpha-edge.webp(probe-only)', 'ALPHA-EDGE blank', {}, 'alpha-edge-blank.gif', null);
{
  const d = await sharp(Buffer.from(edgeOut)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('ALPHA-EDGE sampled:');
  for (let x = 0; x < edgeAlphas.length; x++) console.log(`  inAlpha=${edgeAlphas[x]} out=${pxFrom(d.data, d.info, x, 16)}`);
}

// refusal probe (mirror of identify + read for bad bytes named .webp)
{
  const bad = Buffer.from('not a webp');
  const ok = bad.length >= 12 && bad.subarray(0, 4).toString('ascii') === 'RIFF' && bad.subarray(8, 12).toString('ascii') === 'WEBP';
  console.log('\nbad bytes identify webp?', ok, '-> worker invalid message path');
  try {
    const s = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
    const ims = MagickImageCollection.create(); ims.ping(new Uint8Array(bad), s); ims.read(new Uint8Array(bad), s);
    console.log('bad unexpectedly read len', ims.length); ims.dispose();
  } catch (e) { console.log('bad Magick read threw:', String(e).slice(0, 200)); }
}
console.log('done');
