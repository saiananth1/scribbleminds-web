export function jpegInfo(bytes) {
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return { ok: false, reason: 'no SOI marker' };
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return { ok: false, reason: `expected marker at ${i}` };
    let marker = bytes[i + 1];
    while (marker === 0xff) { i++; marker = bytes[i + 1]; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      const components = bytes[i + 9];
      return { ok: true, width, height, components, eoi: bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9 };
    }
    i += 2 + length;
  }
  return { ok: false, reason: 'no SOF found' };
}

export function unzipEntries(buffer) {
  const entries = [];
  let i = 0;
  while (i < buffer.length - 4) {
    if (buffer[i] === 0x50 && buffer[i + 1] === 0x4b && buffer[i + 2] === 0x03 && buffer[i + 3] === 0x04) {
      const method = buffer.readUInt16LE(i + 8);
      const compSize = buffer.readUInt32LE(i + 18);
      const nameLen = buffer.readUInt16LE(i + 26);
      const extraLen = buffer.readUInt16LE(i + 28);
      const name = buffer.subarray(i + 30, i + 30 + nameLen).toString('utf8');
      const dataStart = i + 30 + nameLen + extraLen;
      entries.push({ name, method, size: compSize, data: buffer.subarray(dataStart, dataStart + compSize) });
      i = dataStart + compSize;
    } else if (buffer[i] === 0x50 && buffer[i + 1] === 0x4b && buffer[i + 2] === 0x01 && buffer[i + 3] === 0x02) {
      break;
    } else i++;
  }
  return entries;
}
