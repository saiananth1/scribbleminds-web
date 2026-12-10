// Generates multi-entry ICO fixtures for the largest-entry regression test.
// Each fixture bundles a 48x48 red/transparent entry and a 16x16 opaque blue
// entry as PNG payloads; the two files differ only in directory order.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const width = 48;
const height = 48;
const raw = Buffer.alloc(width * height * 4);
for (let y = 0; y < height; y += 1) {
  for (let x = 0; x < width; x += 1) {
    const offset = (y * width + x) * 4;
    if (x < width / 2) {
      raw[offset] = 220;
      raw[offset + 1] = 20;
      raw[offset + 2] = 20;
      raw[offset + 3] = 255;
    }
  }
}
const large = await sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
const small = await sharp({
  create: { width: 16, height: 16, channels: 4, background: { r: 20, g: 60, b: 220, alpha: 1 } },
})
  .png()
  .toBuffer();

function ico(entries) {
  const headerSize = 6 + 16 * entries.length;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = headerSize;
  const parts = [header];
  entries.forEach(([size, bytes], index) => {
    const entry = header.subarray(6 + 16 * index, 6 + 16 * (index + 1));
    entry[0] = size;
    entry[1] = size;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bit count
    entry.writeUInt32LE(bytes.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += bytes.length;
    parts.push(bytes);
  });
  return Buffer.concat(parts);
}

writeFileSync(new URL('../tests/fixtures/image-tools/multi-size-smallest-first.ico', import.meta.url), ico([[16, small], [48, large]]));
writeFileSync(new URL('../tests/fixtures/image-tools/multi-size-largest-first.ico', import.meta.url), ico([[48, large], [16, small]]));
console.log('wrote fixtures', large.length, small.length);
