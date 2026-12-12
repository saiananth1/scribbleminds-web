import { processFilesExtras } from './files-extras';
import { createZipArchive } from '../zip';
import type { WorkbenchOutput, WorkbenchSuiteProcessor } from '../types';

const MAX_BYTES = 100 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeZipFilename(name: string): string {
  const leaf = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f]/g, '') ?? '';
  return leaf || 'file.bin';
}

function sniffMagic(bytes: Uint8Array): string {
  const hex = Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.startsWith('25504446')) return 'PDF Document (%PDF)';
  if (hex.startsWith('89504e470d0a1a0a')) return 'PNG Image';
  if (hex.startsWith('ffd8ff')) return 'JPEG Image';
  if (hex.startsWith('47494638')) return 'GIF Image';
  if (hex.startsWith('52494646') && bytes.length >= 12) {
    const fourcc = String.fromCharCode(...bytes.slice(8, 12));
    if (fourcc === 'WEBP') return 'WebP Image';
    if (fourcc === 'WAVE') return 'WAV Audio';
    if (fourcc === 'AVI ') return 'AVI Video';
  }
  if (hex.startsWith('504b0304') || hex.startsWith('504b0506')) return 'ZIP / Office Open XML Archive';
  if (hex.startsWith('494433') || hex.startsWith('fffb') || hex.startsWith('fff3')) return 'MP3 Audio';
  if (hex.startsWith('1a45dfa3')) return 'WebM / Matroska Media';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp') return 'MP4 / HEIC / ISO Base Media';
  const ascii = Array.from(bytes.slice(0, 64)).every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126));
  return ascii ? 'Plain Text / UTF-8' : 'Binary / Other';
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support native DEFLATE decompression.');
  }
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

interface ParsedZipEntry {
  filename: string;
  compression: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function parseZipDirectory(bytes: Uint8Array): ParsedZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Not a valid ZIP archive (missing End of Central Directory).');

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  if (centralOffset >= bytes.length) throw new Error('Corrupted ZIP central directory.');

  const decoder = new TextDecoder();
  const entries: ParsedZipEntry[] = [];
  let ptr = centralOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory entry.');
    }
    const flags = view.getUint16(ptr + 8, true);
    if (flags & 1) throw new Error('Encrypted ZIP archives are not supported.');
    const compression = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const filename = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;
    if (!filename.endsWith('/')) {
      entries.push({ filename, compression, compressedSize, uncompressedSize, localHeaderOffset });
    }
  }
  return entries;
}

async function extractZip(file: File): Promise<WorkbenchOutput> {
  if (file.size > MAX_BYTES) throw new Error('Choose a ZIP archive up to 100 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = parseZipDirectory(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let totalOut = 0;
  const downloads: { filename: string; blob: Blob }[] = [];
  const rows: string[][] = [['File', 'Method', 'Compressed', 'Uncompressed']];

  for (const entry of entries) {
    totalOut += entry.uncompressedSize;
    if (totalOut > MAX_BYTES) throw new Error('Extracted archive contents exceed the 100 MB browser limit.');
    const off = entry.localHeaderOffset;
    if (off + 30 > bytes.length || view.getUint32(off, true) !== 0x04034b50) {
      throw new Error(`Invalid local header for ${entry.filename}.`);
    }
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    const dataStart = off + 30 + nameLen + extraLen;
    const slice = bytes.subarray(dataStart, dataStart + entry.compressedSize);

    let out: Uint8Array<ArrayBuffer>;
    if (entry.compression === 0) {
      out = new Uint8Array(slice);
    } else if (entry.compression === 8) {
      out = await inflateRaw(slice);
    } else {
      throw new Error(`Unsupported ZIP compression method (${entry.compression}) for ${entry.filename}.`);
    }

    const cleanName = sanitizeZipFilename(entry.filename);
    downloads.push({ filename: cleanName, blob: new Blob([out], { type: 'application/octet-stream' }) });
    rows.push([
      entry.filename,
      entry.compression === 0 ? 'Store' : 'Deflate',
      formatBytes(entry.compressedSize),
      formatBytes(out.byteLength),
    ]);
  }

  return {
    meta: `Extracted ${downloads.length} file(s) from ${file.name} (${formatBytes(totalOut)} total).`,
    rows,
    downloads,
  };
}

export const processFilesSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processFilesExtras(slug, values, files);
  if (extra) return extra;
  if (slug === 'file-info') {
    const file = files[0];
    if (!file) throw new Error('Choose a file to inspect.');
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const hex = Array.from(head.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(' ');
    const sha256 = file.size <= MAX_BYTES ? await sha256Hex(await file.arrayBuffer()) : 'Skipped (> 100 MB)';
    return {
      meta: `${file.name} · ${formatBytes(file.size)}`,
      rows: [
        ['Property', 'Value'],
        ['Filename', file.name],
        ['Size', `${file.size.toLocaleString()} bytes (${formatBytes(file.size)})`],
        ['Declared MIME', file.type || 'Unknown'],
        ['Detected Signature', sniffMagic(head)],
        ['Last Modified', new Date(file.lastModified).toISOString()],
        ['Header (Hex)', hex || '(empty)'],
        ['SHA-256', sha256],
      ],
    };
  }

  if (slug === 'zip-create') {
    if (!files.length) throw new Error('Choose one or more files to package into a ZIP archive.');
    const total = files.reduce((sum, f) => sum + f.size, 0);
    if (total > MAX_BYTES) throw new Error('Total selected file size exceeds 100 MB.');
    const seen = new Map<string, number>();
    const entries = await Promise.all(
      files.map(async (f) => {
        const base = sanitizeZipFilename(f.name);
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        const filename = count === 0 ? base : base.replace(/(\.[^.]+)?$/, `-${count + 1}$1`);
        return { filename, data: new Uint8Array(await f.arrayBuffer()) };
      }),
    );
    const archive = createZipArchive(entries);
    const archiveName = String(values.archiveName || 'archive').trim().replace(/\.zip$/i, '') || 'archive';
    return {
      meta: `Bundled ${entries.length} file(s) (${formatBytes(archive.size)}).`,
      downloads: [{ filename: `${archiveName}.zip`, blob: archive }],
    };
  }

  if (slug === 'zip-extract') {
    const file = files[0];
    if (!file) throw new Error('Choose a .zip archive to extract.');
    return extractZip(file);
  }

  if (slug === 'file-compare') {
    if (files.length < 2) throw new Error('Select two files to compare.');
    const [a, b] = files;
    if (a.size > MAX_BYTES || b.size > MAX_BYTES) throw new Error('Each file must be 100 MB or smaller.');
    const [bufA, bufB] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    const [hashA, hashB] = await Promise.all([sha256Hex(bufA), sha256Hex(bufB)]);
    const bytesA = new Uint8Array(bufA);
    const bytesB = new Uint8Array(bufB);
    let firstDiff = -1;
    const minLen = Math.min(bytesA.length, bytesB.length);
    for (let i = 0; i < minLen; i += 1) {
      if (bytesA[i] !== bytesB[i]) {
        firstDiff = i;
        break;
      }
    }
    const identical = hashA === hashB && a.size === b.size;
    return {
      meta: identical ? 'Files are byte-for-byte identical.' : 'Files differ.',
      rows: [
        ['Attribute', a.name, b.name],
        ['Size', `${a.size.toLocaleString()} B (${formatBytes(a.size)})`, `${b.size.toLocaleString()} B (${formatBytes(b.size)})`],
        ['SHA-256', hashA, hashB],
        ['Result', identical ? 'Identical' : firstDiff >= 0 ? `First byte diff at offset ${firstDiff}` : `Length differs at byte ${minLen}`, ''],
      ],
    };
  }

  throw new Error(`Unknown files-suite tool: ${slug}`);
};
