/**
 * Lightweight, read-only central-directory ZIP reader for instant client-side
 * previews of OOXML (.xlsx, .docx, .pptx), OpenDocument (.ods, .odt, .odp),
 * and .zip archives. Only requested entries are inflated using the browser's
 * built-in DecompressionStream, with strict entry and byte guards.
 */

export interface ZipDirectoryEntry {
  name: string;
  method: number;
  encrypted: boolean;
  compressed: number;
  uncompressed: number;
  localOffset: number;
}

const eocdSignature = 0x06054b50;
const centralSignature = 0x02014b50;
const localSignature = 0x04034b50;
const maxDirectoryEntries = 2000;
const defaultMaxEntryBytes = 4 * 1024 * 1024;

function sliceView(bytes: Uint8Array, offset: number, length: number): DataView | undefined {
  if (offset < 0 || length < 0 || offset + length > bytes.length) return undefined;
  return new DataView(bytes.buffer, bytes.byteOffset + offset, length);
}

function decodeUtf8(bytes: Uint8Array, offset: number, length: number): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(offset, offset + length));
}

export function listZipDirectory(bytes: Uint8Array): ZipDirectoryEntry[] | undefined {
  if (bytes.length < 22) return undefined;
  const tail = Math.min(bytes.length, 65_557 + 22);
  let eocd = -1;
  for (let at = bytes.length - 22; at >= bytes.length - tail; at -= 1) {
    if (sliceView(bytes, at, 4)?.getUint32(0, true) === eocdSignature) {
      eocd = at;
      break;
    }
  }
  if (eocd < 0) return undefined;
  const directory = sliceView(bytes, eocd, 22);
  if (!directory) return undefined;
  const count = directory.getUint16(10, true);
  const centralSize = directory.getUint32(12, true);
  const centralOffset = directory.getUint32(16, true);
  if (!count || count > maxDirectoryEntries) return undefined;
  if (centralOffset + centralSize > bytes.length || centralOffset + centralSize < centralOffset) return undefined;

  const entries: ZipDirectoryEntry[] = [];
  let at = centralOffset;
  for (let index = 0; index < count; index += 1) {
    const header = sliceView(bytes, at, 46);
    if (!header || header.getUint32(0, true) !== centralSignature) return undefined;
    const flags = header.getUint16(8, true);
    const method = header.getUint16(10, true);
    const compressed = header.getUint32(20, true);
    const uncompressed = header.getUint32(24, true);
    const nameLength = header.getUint16(28, true);
    const extraLength = header.getUint16(30, true);
    const commentLength = header.getUint16(32, true);
    const localOffset = header.getUint32(42, true);
    if (at + 46 + nameLength + extraLength + commentLength > bytes.length) return undefined;
    const name = decodeUtf8(bytes, at + 46, nameLength);
    entries.push({
      name,
      method,
      encrypted: (flags & 0x1) !== 0,
      compressed,
      uncompressed,
      localOffset,
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function inflateRaw(raw: Uint8Array, limit: number): Promise<Uint8Array | undefined> {
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream('deflate-raw');
  } catch {
    return undefined;
  }
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const reading = (async () => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        return undefined;
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  })();

  try {
    await writer.write(raw as unknown as Uint8Array<ArrayBuffer>);
    await writer.close().catch(() => {});
  } catch {
    // Surface failure through the read side.
  }
  return reading;
}

export async function readZipEntryBytes(
  bytes: Uint8Array,
  entry: ZipDirectoryEntry,
  maxBytes = defaultMaxEntryBytes,
): Promise<Uint8Array | undefined> {
  if (entry.encrypted) return undefined;
  if (entry.method !== 0 && entry.method !== 8) return undefined;
  if (entry.uncompressed > maxBytes) return undefined;
  const local = sliceView(bytes, entry.localOffset, 30);
  if (!local || local.getUint32(0, true) !== localSignature) return undefined;
  const localName = local.getUint16(26, true);
  const localExtra = local.getUint16(28, true);
  const dataOffset = entry.localOffset + 30 + localName + localExtra;
  if (dataOffset + entry.compressed > bytes.length) return undefined;
  const raw = bytes.subarray(dataOffset, dataOffset + entry.compressed);
  if (entry.method === 0) return raw.slice();
  return inflateRaw(raw, maxBytes);
}

export async function readZipEntryText(
  bytes: Uint8Array,
  entries: readonly ZipDirectoryEntry[],
  targetPath: string,
  maxBytes = defaultMaxEntryBytes,
): Promise<string | undefined> {
  const normalized = targetPath.replace(/^\/+/, '');
  const entry = entries.find((item) => item.name === normalized)
    ?? entries.find((item) => item.name.toLowerCase() === normalized.toLowerCase());
  if (!entry) return undefined;
  const data = await readZipEntryBytes(bytes, entry, maxBytes);
  if (!data) return undefined;
  return new TextDecoder('utf-8', { fatal: false }).decode(data);
}
