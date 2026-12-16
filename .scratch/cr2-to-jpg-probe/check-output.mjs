import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickImageCollection, MagickReadSettings, MagickFormat } from '@imagemagick/magick-wasm';

for (const name of ['out-jpg92.jpg', 'out-jpg75.jpg', 'embedded-preview-ifd0.jpg', 'decoded.png']) {
  const buf = await readFile(fileURLToPath(new URL(`./${name}`, import.meta.url)));
  const m = await sharp(buf).metadata();
  console.log(name, JSON.stringify({
    format: m.format, width: m.width, height: m.height, channels: m.channels,
    hasAlpha: m.hasAlpha, hasProfile: m.hasProfile, profile: m.profile ? m.profile.length : undefined,
    exifBytes: m.exif ? m.exif.length : 0, xmpBytes: m.xmp ? m.xmp.length : 0, iptcBytes: m.iptc ? m.iptc.length : 0,
    samplingFactor: m.samplingFactor, progressive: m.progressive,
  }));
  if (m.exif) {
    try { const e = await sharp(buf).metadata(); console.log('  exif head hex', Buffer.from(m.exif).subarray(0, 32).toString('hex')); } catch {}
  }
}
// APP segments present in probe JPG92
{
  const buf = await readFile(fileURLToPath(new URL('./out-jpg92.jpg', import.meta.url)));
  const segs = []; let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xda) { segs.push('SOS'); break; }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9)) { segs.push(`FF${marker.toString(16)}`); i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    const name = marker >= 0xe0 && marker <= 0xef ? `APP${marker - 0xe0}` : `FF${marker.toString(16)}`;
    segs.push(`${name}(${len - 2}B${marker >= 0xe0 && marker <= 0xef ? ' ' + buf.subarray(i + 4, Math.min(i + 4 + 12, i + 2 + len)).toString('ascii').replace(/[^\x20-\x7e]/g, '.') : ''})`);
    i += 2 + len;
  }
  console.log('JPG92 segments:', segs.join(' '));
}
// Magick ping of probe JPG: profiles/attributes after strip+encode
const wasmPath = fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url));
await initializeImageMagick(new Uint8Array(await readFile(wasmPath)));
{
  const buf = await readFile(fileURLToPath(new URL('./out-jpg92.jpg', import.meta.url)));
  const coll = MagickImageCollection.create();
  coll.ping(new Uint8Array(buf), new MagickReadSettings({ format: MagickFormat.Jpeg, frameCount: 1 }));
  const im = coll[0];
  console.log(`ping(JPG92) ${im.width}x${im.height} depth=${im.depth} colorSpace=${im.colorSpace} profiles=${JSON.stringify(im.profileNames)} attributes=${JSON.stringify(im.attributeNames)}`);
  coll.dispose();
}
// enum values for orientation / colorspace names
{
  const buf = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/cr2-to-jpg/canon-eos-20d.cr2', import.meta.url)));
  const coll = MagickImageCollection.create();
  const s = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
  s.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  coll.ping(new Uint8Array(buf), s);
  console.log(`ping(CR2) colorSpace=${coll[0].colorSpace} orientation=${coll[0].orientation}`);
  coll.dispose();
}
console.log('done');
