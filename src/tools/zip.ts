/**
 * Minimal client-side ZIP writer (stored, uncompressed entries).
 *
 * Everything runs locally in the browser tab: no dependency, no worker, no
 * upload. Stored entries are the right default here because multi-output
 * results are already-compressed bytes (JPG, PNG, PDF).
 */

export interface ZipEntry {
  filename: string;
  data: Uint8Array<ArrayBuffer>;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let value = 0; value < 256; value += 1) {
    let entry = value;
    for (let bit = 0; bit < 8; bit += 1) {
      entry = entry & 1 ? 0xedb88320 ^ (entry >>> 1) : entry >>> 1;
    }
    table[value] = entry >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const day = ((Math.max(date.getFullYear(), 1980) - 1980) << 9) | (((date.getMonth() + 1) & 0xf) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}

/**
 * Build a ZIP archive from already-produced result blobs. Filenames must
 * already be sanitised (no slashes, backslashes, or control characters).
 */
export function createZipArchive(entries: readonly ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const names = entries.map(({ filename }) => encoder.encode(filename));
  const { time, day } = dosDateTime(new Date());
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  const push = (target: Uint8Array<ArrayBuffer>[], view: DataView<ArrayBuffer>) => {
    target.push(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  };

  for (const [index, { data }] of entries.entries()) {
    const name = names[index];
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 filenames
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.byteLength, true);
    local.setUint32(22, data.byteLength, true);
    local.setUint16(26, name.byteLength, true);
    local.setUint16(28, 0, true);
    push(chunks, local);
    chunks.push(name, data);
    offset += 30 + name.byteLength + data.byteLength;

    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true);
    record.setUint16(4, 20, true);
    record.setUint16(6, 20, true);
    record.setUint16(8, 0x0800, true);
    record.setUint16(10, 0, true);
    record.setUint16(12, time, true);
    record.setUint16(14, day, true);
    record.setUint32(16, crc, true);
    record.setUint32(20, data.byteLength, true);
    record.setUint32(24, data.byteLength, true);
    record.setUint16(28, name.byteLength, true);
    record.setUint32(42, offset - data.byteLength - name.byteLength - 30, true);
    push(central, record);
    central.push(name);
  }

  const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

/** `<stem>-<suffix>.zip`, falling back to `download` for extensionless names. */
export function zipFilename(stem: string, suffix: string): string {
  const clean = stem.trim() || 'download';
  return `${clean}-${suffix}.zip`;
}
