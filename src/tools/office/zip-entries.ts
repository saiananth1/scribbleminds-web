/**
 * Minimal client-side ZIP reader for the ZIP-to-PDF tool (Ticket 12).
 *
 * Everything runs locally in the browser tab: no dependency, no worker, no
 * upload. Only stored (method 0) and DEFLATE (method 8) entries are read;
 * entries are located through the central directory so declared sizes are
 * known BEFORE inflating — the zip-bomb guard. Inflate uses the platform
 * DecompressionStream, so no codec ships with the page.
 */

export interface ZipEntry {
  filename: string;
  data: Uint8Array;
}

export type ZipGuard = 'invalid' | 'encrypted' | 'too-many' | 'too-large';

export class ZipReadError extends Error {
  constructor(readonly kind: ZipGuard, detail?: string) {
    super(detail ?? kind);
  }
}

/** Entry-count, per-entry, and total-inflated caps (the zip-bomb guard). */
export const zipEntryLimit = 20;
export const zipEntryBytes = 10 * 1024 * 1024;
export const zipTotalBytes = 30 * 1024 * 1024;

const eocdSignature = 0x06054b50;
const centralSignature = 0x02014b50;

function view(bytes: Uint8Array, offset: number, length: number): DataView {
  if (offset < 0 || offset + length > bytes.length) throw new ZipReadError('invalid', 'Archive is truncated.');
  return new DataView(bytes.buffer, bytes.byteOffset + offset, length);
}

function readName(bytes: Uint8Array, offset: number, length: number): string {
  const name = view(bytes, offset, length);
  return new TextDecoder('utf-8', { fatal: false }).decode(
    new Uint8Array(name.buffer, name.byteOffset, name.byteLength),
  );
}

async function inflate(raw: Uint8Array, expected: number, label: string): Promise<Uint8Array> {
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream('deflate-raw');
  } catch {
    throw new ZipReadError('invalid', `“${label}” uses compression this browser cannot read.`);
  }
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  // Read concurrently with writing: Chromium's DecompressionStream can
  // deadlock (writer.write never settles) if the readable side is not being
  // drained while the compressed bytes are written.
  const reading = (async () => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      // Enforce the cap on ACTUAL inflated bytes too: declared sizes can lie.
      if (total > Math.min(expected > 0 ? expected : zipEntryBytes, zipEntryBytes)) {
        await reader.cancel().catch(() => {});
        throw new ZipReadError('too-large', `“${label}” inflates past the 10 MB per-file limit.`);
      }
      chunks.push(value);
    }
    return { chunks, total };
  })();
  try {
    await writer.write(raw as unknown as Uint8Array<ArrayBuffer>);
    await writer.close().catch(() => {});
  } catch {
    // A failed write surfaces through the read side (done or rejection).
  }
  const { chunks, total } = await reading;
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

/**
 * Read the convertible entries of a ZIP archive. Directories, macOS resource
 * forks, and nested archives stay unread (the caller reports them as
 * skipped). Guard failures throw ZipReadError with a stable kind the caller
 * maps to user-facing copy.
 */
export async function readZipEntries(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<ZipEntry[]> {
  if (bytes.length < 22) throw new ZipReadError('invalid', 'This file is not a readable ZIP archive.');
  // The end-of-central-directory record sits at the tail (plus an optional
  // comment of up to 65,535 bytes); scan the tail window for it.
  const tail = Math.min(bytes.length, 65_557 + 22);
  let eocd = -1;
  for (let at = bytes.length - 22; at >= bytes.length - tail; at -= 1) {
    if (view(bytes, at, 4).getUint32(0, true) === eocdSignature) {
      eocd = at;
      break;
    }
  }
  if (eocd < 0) throw new ZipReadError('invalid', 'This file is not a readable ZIP archive.');
  const directory = view(bytes, eocd, 22);
  const count = directory.getUint16(10, true);
  const centralSize = directory.getUint32(12, true);
  const centralOffset = directory.getUint32(16, true);
  if (count < 1) throw new ZipReadError('invalid', 'This ZIP archive contains no files.');
  if (centralOffset + centralSize > bytes.length || centralOffset + centralSize < centralOffset) {
    throw new ZipReadError('invalid', 'This file is not a readable ZIP archive.');
  }

  const entries: { name: string; method: number; encrypted: boolean; compressed: number; uncompressed: number; localOffset: number }[] = [];
  let at = centralOffset;
  for (let index = 0; index < count; index += 1) {
    signal?.throwIfAborted();
    if (view(bytes, at, 4).getUint32(0, true) !== centralSignature) {
      throw new ZipReadError('invalid', 'This file is not a readable ZIP archive.');
    }
    const header = view(bytes, at, 46);
    const flags = header.getUint16(8, true);
    const method = header.getUint16(10, true);
    const compressed = header.getUint32(20, true);
    const uncompressed = header.getUint32(24, true);
    const nameLength = header.getUint16(28, true);
    const extraLength = header.getUint16(30, true);
    const commentLength = header.getUint16(32, true);
    const localOffset = header.getUint32(42, true);
    const name = readName(bytes, at + 46, nameLength);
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

  const out: ZipEntry[] = [];
  let total = 0;
  // Skip directories, macOS resource forks, and hidden metadata: they are
  // never convertible documents, so they do not count against the file limit.
  const kept = entries.filter((entry) => {
    const base = entry.name.split('/').pop() ?? '';
    return base && !entry.name.endsWith('/') && !base.startsWith('._') && base !== '.DS_Store';
  });
  if (kept.length > zipEntryLimit) {
    throw new ZipReadError('too-many', `This ZIP holds ${kept.length} files; convert up to ${zipEntryLimit} at a time.`);
  }
  for (const entry of kept) {
    signal?.throwIfAborted();
    const base = entry.name.split('/').pop() ?? '';
    if (entry.encrypted) throw new ZipReadError('encrypted', `“${base}” is password-protected. Remove the password and try again.`);
    if (entry.method !== 0 && entry.method !== 8) {
      throw new ZipReadError('invalid', `“${base}” uses an unsupported compression method.`);
    }
    if (entry.uncompressed > zipEntryBytes) {
      throw new ZipReadError('too-large', `“${base}” inflates past the 10 MB per-file limit.`);
    }
    total += entry.uncompressed;
    if (total > zipTotalBytes) {
      throw new ZipReadError('too-large', 'These files inflate past the 30 MB total limit. Convert fewer files at a time.');
    }
    // Local header: signature + 26 fixed bytes, then name + extra to skip.
    const local = view(bytes, entry.localOffset, 30);
    if (local.getUint32(0, true) !== 0x04034b50) {
      throw new ZipReadError('invalid', 'This file is not a readable ZIP archive.');
    }
    const localName = local.getUint16(26, true);
    const localExtra = local.getUint16(28, true);
    const dataOffset = entry.localOffset + 30 + localName + localExtra;
    const raw = view(bytes, dataOffset, entry.compressed);
    const data = entry.method === 0
      ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice()
      : await inflate(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength), entry.uncompressed, base);
    out.push({ filename: base, data });
  }
  return out;
}
