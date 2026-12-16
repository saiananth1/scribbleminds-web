import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for ico->avif (conversionDefinition('ico','avif')):
// identify(): len>=12 gate, then bytes.length>8 && u16le(0)===0 && u16le(2)===1 && u16le(4)>0 => 'ico'
//   (CUR type 2 is therefore refused before decode). largestIcoEntry(): count=u16le(4); if count<1 or
//   6+count*16>len return 0; area=(bWidth||256)*(bHeight||256) per 16B entry; strict '>' so first wins ties.
// readImages(): MagickReadSettings{format:Ico, frameCount:1, frameIndex:largestIcoEntry(bytes)}; ping;
//   validateFrames (1..4096/side, <=12_500_000px, canvas incl page); read; validateFrames again; per image:
//   autoOrient(); icc? transform sRGB : non-sRGB? set sRGB; resetPage(); strip(); depth=8.
// convert() single branch: resizeConversion fit-inside Lanczos; prepareOutput(avif): quality ?? 85,
//   NO speed define, NO lossless branch for AVIF. write Avif + verifyOutput identify==='avif' (ftyp).
// Equivalence limits: Node uses repo x86 magick.wasm with initializeImageMagick(Uint8Array) (browser path
//   loads same build via URL in image-worker.ts). sharp only builds embedded PNG entries and measures
//   outputs in Node. Browser agreement asserted by tests/ico-to-avif-landing.spec.ts, not proven here.
//   Byte counts are probe measurements, not a promise for every runtime/image.

const FIX_DIR = fileURLToPath(new URL('../../tests/fixtures/examples/ico-to-avif', import.meta.url));
const OUT_DIR = fileURLToPath(new URL('./', import.meta.url));
await mkdir(FIX_DIR, { recursive: true });
await mkdir(OUT_DIR, { recursive: true });

// ---------- entry PNGs via sharp raw ----------
async function pngEntry(width, height, pixelFn) {
  const raw = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b, a] = pixelFn(x, y);
    const o = (y * width + x) * 4;
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
  }
  return sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

const red16Fn = () => [220, 36, 34, 255];
const blue32Fn = () => [34, 84, 220, 255];
// 48x48 green quadrants: TL opaque green, TR half-alpha green, BL transparent green, BR opaque yellow
const green48Fn = (x, y) => {
  const left = x < 24, top = y < 24;
  if (top && left) return [36, 180, 90, 255];
  if (top && !left) return [36, 180, 90, 128];
  if (!top && left) return [36, 180, 90, 0];
  return [240, 200, 40, 255];
};
const purple24Fn = (x) => x < 12 ? [140, 60, 200, 255] : [20, 120, 200, 255];

const entryFns = {
  red16: { w: 16, fn: red16Fn },
  blue32: { w: 32, fn: blue32Fn },
  green48: { w: 48, fn: green48Fn },
  purple24: { w: 24, fn: purple24Fn },
};
const pngCache = {};
for (const [name, { w, fn }] of Object.entries(entryFns)) {
  pngCache[name] = await pngEntry(w, w, fn);
  console.log(`entry ${name}: ${w}x${w} pngBytes=${pngCache[name].length} sig=${pngCache[name].subarray(0,8).toString('hex')}`);
}

function buildIco(names) {
  const headerLen = 6 + names.length * 16;
  const total = headerLen + names.reduce((s, n) => s + pngCache[n].length, 0);
  const buf = Buffer.alloc(total);
  buf.writeUInt16LE(0, 0); // idReserved
  buf.writeUInt16LE(1, 2); // idType = ICO (2 would be CUR)
  buf.writeUInt16LE(names.length, 4); // idCount
  let offset = headerLen;
  names.forEach((name, i) => {
    const { w } = entryFns[name];
    const png = pngCache[name];
    const e = 6 + i * 16;
    buf[e] = w === 256 ? 0 : w;     // bWidth (0 means 256)
    buf[e + 1] = w === 256 ? 0 : w; // bHeight
    buf[e + 2] = 0;                 // bColorCount (>=8bpp)
    buf[e + 3] = 0;                 // bReserved
    buf.writeUInt16LE(1, e + 4);    // wPlanes
    buf.writeUInt16LE(32, e + 6);   // wBitCount
    buf.writeUInt32LE(png.length, e + 8);  // dwBytesInRes
    buf.writeUInt32LE(offset, e + 12);     // dwImageOffset
    png.copy(buf, offset);
    offset += png.length;
  });
  return buf;
}

const multi = buildIco(['red16', 'green48', 'blue32']);       // largest (48) is middle entry, index 1
const reversed = buildIco(['blue32', 'green48', 'red16']);    // reversed order; largest still index 1
const single = buildIco(['purple24']);                        // single-entry case
const tieAB = buildIco(['red16', 'blue32', 'blue32']);        // placeholder replaced below (need two 32 entries diff colours)
await writeFile(`${FIX_DIR}/multi.ico`, multi);
await writeFile(`${FIX_DIR}/single.ico`, single);
await writeFile(`${OUT_DIR}/reversed.ico`, reversed);
console.log(`multi.ico bytes=${multi.length} entries order=[16 red,48 green,32 blue]`);
console.log(`reversed.ico bytes=${reversed.length} order=[32 blue,48 green,16 red]`);
console.log(`single.ico bytes=${single.length} order=[24 purple halves]`);

// Tie fixtures (scratch only): two entries of equal area 32x32, different colours, both orders.
const tieRed32Fn = () => [220, 36, 34, 255];
const tieBlue32Fn2 = () => [34, 84, 220, 255];
entryFns.red32 = { w: 32, fn: tieRed32Fn };
pngCache.red32 = await pngEntry(32, 32, tieRed32Fn);
const tieAB2 = buildIco(['red32', 'blue32']);   // first entry red32
const tieBA2 = buildIco(['blue32', 'red32']);   // first entry blue32
await writeFile(`${OUT_DIR}/tie-red-first.ico`, tieAB2);
await writeFile(`${OUT_DIR}/tie-blue-first.ico`, tieBA2);
console.log(`tie-red-first.ico bytes=${tieAB2.length}; tie-blue-first.ico bytes=${tieBA2.length}`);

// ---------- code mirrors ----------
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const u16 = (o) => bytes.readUInt16LE(o);
  if (bytes.length > 8 && u16(0) === 0 && u16(2) === 1 && u16(4) > 0) return 'ico';
  return undefined;
}
function largestIcoEntryMirror(bytesIn) {
  const bytes = Buffer.isBuffer(bytesIn) ? bytesIn : Buffer.from(bytesIn);
  if (bytes.length < 8) return 0;
  const count = bytes.readUInt16LE(4);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0, bestArea = 0;
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    const area = (bytes[o] || 256) * (bytes[o + 1] || 256);
    if (area > bestArea) { bestArea = area; best = i; }
  }
  return best;
}
function isoBrandMirror(bytes) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = view.getUint32(0);
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  return brands;
}
for (const [label, buf] of [['multi', multi], ['reversed', reversed], ['single', single], ['tie-red-first', tieAB2], ['tie-blue-first', tieBA2]]) {
  console.log(`identify[${label}]=${identifyMirror(buf)} largestIcoEntry=${largestIcoEntryMirror(buf)} count=${buf.readUInt16LE(4)}` +
    ` entries=[${Array.from({length: buf.readUInt16LE(4)}, (_,i)=>`${buf[6+i*16]||256}x${buf[7+i*16]||256}@off${buf.readUInt32LE(6+i*16+12)}+${buf.readUInt32LE(6+i*16+8)}B`).join(',')}]`);
}
// CUR: same bytes with idType=2 -> identify must refuse
const cur = Buffer.from(multi); cur.writeUInt16LE(2, 2);
console.log(`identify[CUR type2]=${identifyMirror(cur)} (expect undefined -> invalid refusal)`);
console.log(`identify['not an ico file']= ${identifyMirror(Buffer.from('not an ico file at all'))}`);
console.log(`identify[reserved=1]=${identifyMirror(Buffer.from((()=>{const b=Buffer.from(multi); b.writeUInt16LE(1,0); return b;})()))} (expect undefined)`);
console.log(`identify[count=0]=${identifyMirror(Buffer.from((()=>{const b=Buffer.from(multi); b.writeUInt16LE(0,4); return b;})()))} (expect undefined)`);

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label, { useFrameIndex = true } = {}) {
  const idx = largestIcoEntryMirror(bytes);
  const settings = new MagickReadSettings({
    format: MagickFormat.Ico,
    frameCount: 1,
    ...(useFrameIndex ? { frameIndex: idx } : {}),
  });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(`${label} ping(withFrameIndex=${useFrameIndex},idx=${idx}): len=${images.length}` +
    (images.length ? ` [0]=${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${String(images[0].colorSpace)} profiles=[${images[0].profileNames}] hasAlpha=${images[0].hasAlpha}` : ''));
  // validateFrames mirror
  for (const im of images) {
    if (im.width < 1 || im.height < 1 || im.width > 4096 || im.height > 4096 || im.width * im.height > 12_500_000) throw new Error('dimensions');
  }
  images.read(bytes, settings);
  console.log(`${label} read: len=${images.length} [0]=${images[0].width}x${images[0].height}`);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) console.log(`${label} icc present -> transform sRGB`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
  }
  return images;
}

function pngTransport(image) { let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); }); return out; }
async function samplePng(png, points) {
  const d = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  return points.map(([x, y]) => `(${x},${y})=[${px(x, y)}]`).join(' ');
}

function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  console.log(`${label} quality=${image.quality}`);
  let out; image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} AVIF bytes=${out.length} brand@8=${Buffer.from(out.subarray(8,12)).toString('ascii')} brands=${JSON.stringify(isoBrandMirror(out))}`);
  return out;
}

async function describeAvif(bytes, label, sourceFn, srcSize) {
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (d.info.width === srcSize && d.info.height === srcSize && sourceFn) {
    let maxRgb = 0, maxA = 0, sum = 0, n = 0, maxRgbOpaque = 0, sumO = 0, nO = 0;
    for (let y = 0; y < srcSize; y++) for (let x = 0; x < srcSize; x++) {
      const src = sourceFn(x, y), got = px(x, y);
      for (let c = 0; c < 3; c++) { const df = Math.abs(src[c] - got[c]); if (df > maxRgb) maxRgb = df; sum += df; n++; if (src[3] === 255 && df > maxRgbOpaque) maxRgbOpaque = df; if (src[3] === 255) { sumO += df; nO++; } }
      maxA = Math.max(maxA, Math.abs(src[3] - got[3]));
    }
    console.log(`${label} deviation vs chosen entry: maxAbsRGB=${maxRgb} meanAbsRGB=${(sum/n).toFixed(3)} maxAbsRGB(opaque src)=${maxRgbOpaque} meanAbsRGB(opaque)=${(sumO/Math.max(nO,1)).toFixed(3)} maxAbsAlpha=${maxA}`);
  }
  return { meta, px };
}

// ---------- case A: multi-entry, largest is middle ----------
{
  // default exposure without frameIndex (diagnostic only: what Magick exposes untreated)
  try {
    const s = new MagickReadSettings({ format: MagickFormat.Ico });
    const col = MagickImageCollection.create();
    col.ping(new Uint8Array(multi), s);
    console.log(`A-diagnostic no-frameIndex ping: len=${col.length} entries=[${Array.from({length: col.length}, (_,i)=>`${col[i].width}x${col[i].height}`).join(',')}]`);
    col.dispose();
  } catch (e) { console.log('A-diagnostic no-frameIndex ping threw:', String(e?.message ?? e).slice(0,200)); }

  const images = readMirror(new Uint8Array(multi), 'A-multi');
  const png = pngTransport(images[0]);
  console.log('A-multi decoded(via PNG): ' + await samplePng(png, [[12,12],[36,12],[12,36],[36,36],[8,8],[40,40]]));
  const avif = convertMirror(images, 'A-multi-default85');
  await writeFile(`${OUT_DIR}/multi.avif`, avif);
  const r = await describeAvif(avif, 'A-multi-default85', green48Fn, 48);
  for (const [x,y] of [[12,12],[36,12],[12,36],[36,36]]) console.log(`A pixel ${x},${y} src=[${green48Fn(x,y)}] got=[${r.px(x,y)}]`);
  images.dispose();
}
// ---------- case B: reversed entry order ----------
{
  const images = readMirror(new Uint8Array(reversed), 'B-reversed');
  const png = pngTransport(images[0]);
  console.log('B-reversed decoded(via PNG): ' + await samplePng(png, [[12,12],[36,12],[12,36],[36,36]]));
  const avif = convertMirror(images, 'B-reversed-default85');
  await writeFile(`${OUT_DIR}/reversed.avif`, avif);
  const r = await describeAvif(avif, 'B-reversed-default85', green48Fn, 48);
  for (const [x,y] of [[12,12],[36,12],[12,36],[36,36]]) console.log(`B pixel ${x},${y} src=[${green48Fn(x,y)}] got=[${r.px(x,y)}]`);
  images.dispose();
}
// ---------- case C: single entry ----------
{
  const images = readMirror(new Uint8Array(single), 'C-single');
  const png = pngTransport(images[0]);
  console.log('C-single decoded(via PNG): ' + await samplePng(png, [[6,12],[18,12]]));
  const avif = convertMirror(images, 'C-single-default85');
  await writeFile(`${OUT_DIR}/single.avif`, avif);
  const r = await describeAvif(avif, 'C-single-default85', purple24Fn, 24);
  for (const [x,y] of [[6,12],[18,12]]) console.log(`C pixel ${x},${y} src=[${purple24Fn(x,y)}] got=[${r.px(x,y)}]`);
  images.dispose();
}
// ---------- case D: width fit on multi ----------
{
  const images = readMirror(new Uint8Array(multi), 'D-multi-w24');
  const avif = convertMirror(images, 'D-multi-w24-q85', { width: 24 });
  await writeFile(`${OUT_DIR}/multi-w24.avif`, avif);
  const r = await describeAvif(avif, 'D-multi-w24-q85', null, 24);
  for (const [x,y] of [[6,6],[18,6],[6,18],[18,18]]) console.log(`D pixel ${x},${y} got=[${r.px(x,y)}] (green/yellow quadrants scaled)`);
  images.dispose();
}
// ---------- case E: quality 100 / 50 on multi ----------
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(multi), `E-q${q}`);
  const avif = convertMirror(images, `E-q${q}`, { quality: q });
  await writeFile(`${OUT_DIR}/multi-q${q}.avif`, avif);
  const r = await describeAvif(avif, `E-q${q}`, green48Fn, 48);
  for (const [x,y] of [[12,12],[36,36]]) console.log(`E-q${q} pixel ${x},${y} src=[${green48Fn(x,y)}] got=[${r.px(x,y)}]`);
  images.dispose();
}
// ---------- case F: ties (equal area) both orders ----------
for (const [label, buf, expectFirst] of [['F-tie-red-first', tieAB2, 'red'], ['F-tie-blue-first', tieBA2, 'blue']]) {
  const images = readMirror(new Uint8Array(buf), label);
  const png = pngTransport(images[0]);
  console.log(`${label} decoded(via PNG) centre: ` + await samplePng(png, [[16,16]]) + ` (first entry colour = ${expectFirst})`);
  const avif = convertMirror(images, `${label}-default85`);
  const r = await describeAvif(avif, `${label}-default85`, null, 32);
  console.log(`${label} AVIF centre got=[${r.px(16,16)}]`);
  images.dispose();
}
// ---------- case G: CUR through pinned decode (code refuses at identify; show decoder would accept if reached - diagnostic only) ----------
{
  try {
    const s = new MagickReadSettings({ format: MagickFormat.Ico, frameCount: 1, frameIndex: largestIcoEntryMirror(cur) });
    const col = MagickImageCollection.create();
    col.ping(new Uint8Array(cur), s);
    console.log(`G-CUR pinned-ping diagnostic (UNREACHABLE in code, identify refuses first): len=${col.length} [0]=${col[0].width}x${col[0].height}`);
    col.dispose();
  } catch (e) { console.log('G-CUR pinned-ping threw:', String(e?.message ?? e).slice(0,200)); }
}
console.log('done');
