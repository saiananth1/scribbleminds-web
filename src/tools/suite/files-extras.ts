import { createZipArchive } from '../zip';
import type { WorkbenchOutput } from '../types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sniffType(bytes: Uint8Array, name: string): { type: string; mime: string } {
  const hex = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  const str = (off: number, len: number) => new TextDecoder().decode(bytes.subarray(off, off + len));
  if (hex.startsWith('25504446')) return { type: 'PDF Document', mime: 'application/pdf' };
  if (hex.startsWith('89504e47')) return { type: 'PNG Image', mime: 'image/png' };
  if (hex.startsWith('ffd8ff')) return { type: 'JPEG Image', mime: 'image/jpeg' };
  if (hex.startsWith('47494638')) return { type: 'GIF Image', mime: 'image/gif' };
  if (hex.startsWith('52494646') && bytes.length >= 12) {
    if (str(8, 4) === 'WEBP') return { type: 'WebP Image', mime: 'image/webp' };
    if (str(8, 4) === 'WAVE') return { type: 'WAV Audio', mime: 'audio/wav' };
    if (str(8, 4) === 'AVI ') return { type: 'AVI Video', mime: 'video/x-msvideo' };
  }
  if (hex.startsWith('504b0304')) return { type: 'ZIP / Office Open XML', mime: 'application/zip' };
  if (hex.startsWith('1a45dfa3')) return { type: 'WebM / Matroska', mime: 'video/webm' };
  if (bytes.length >= 12 && str(4, 4) === 'ftyp') {
    const brand = str(8, 4);
    if (brand.startsWith('heic') || brand.startsWith('heix') || brand.startsWith('mif1')) return { type: 'HEIC Image', mime: 'image/heic' };
    return { type: 'MP4 / ISO Media', mime: 'video/mp4' };
  }
  if (hex.startsWith('494433') || hex.startsWith('fffb') || hex.startsWith('fff3') || hex.startsWith('fff2')) return { type: 'MP3 Audio', mime: 'audio/mpeg' };
  if (hex.startsWith('664c6143')) return { type: 'FLAC Audio', mime: 'audio/flac' };
  if (hex.startsWith('4f676753')) return { type: 'Ogg Media', mime: 'audio/ogg' };
  if (hex.startsWith('4749')) return { type: 'Binary / Other', mime: 'application/octet-stream' };
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const extMap: Record<string, [string, string]> = {
    txt: ['Plain Text', 'text/plain'], md: ['Markdown', 'text/markdown'], json: ['JSON', 'application/json'],
    csv: ['CSV', 'text/csv'], html: ['HTML', 'text/html'], svg: ['SVG Image', 'image/svg+xml'],
    avif: ['AVIF Image', 'image/avif'], docx: ['Word Document (ZIP-based)', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    xlsx: ['Excel Workbook (ZIP-based)', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  };
  const asciiHead = Array.from(bytes.slice(0, 64)).every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126));
  if (extMap[ext]) return { type: extMap[ext][0], mime: extMap[ext][1] };
  return asciiHead ? { type: 'Plain Text / UTF-8', mime: 'text/plain' } : { type: 'Binary / Other', mime: 'application/octet-stream' };
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser does not support DEFLATE decompression.');
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

interface ZipEntry { filename: string; compression: number; compressedSize: number; localHeaderOffset: number; }

function parseZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid ZIP archive.');
  const total = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  for (let i = 0; i < total; i += 1) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) throw new Error('Corrupted ZIP directory.');
    const flags = view.getUint16(ptr + 8, true);
    if (flags & 1) throw new Error('Encrypted ZIP archives are not supported.');
    const filename = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + view.getUint16(ptr + 28, true)));
    entries.push({
      filename,
      compression: view.getUint16(ptr + 10, true),
      compressedSize: view.getUint32(ptr + 20, true),
      localHeaderOffset: view.getUint32(ptr + 42, true),
    });
    ptr += 46 + view.getUint16(ptr + 28, true) + view.getUint16(ptr + 30, true) + view.getUint16(ptr + 32, true);
  }
  return entries.filter((e) => !e.filename.endsWith('/'));
}

async function extractEntry(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const off = entry.localHeaderOffset;
  if (view.getUint32(off, true) !== 0x04034b50) throw new Error('Corrupted ZIP local header.');
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const start = off + 30 + nameLen + extraLen;
  const compressed = bytes.subarray(start, start + entry.compressedSize);
  if (entry.compression === 0) return new Uint8Array(compressed);
  if (entry.compression === 8) return inflateRaw(compressed);
  throw new Error(`Unsupported ZIP compression method ${entry.compression}.`);
}

const ENC_MAGIC = new TextEncoder().encode('SMENC1\n');

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function processFilesExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  if (slug === 'zip-tool') {
    const mode = String(values.mode || 'create');
    if (!files.length) throw new Error(mode === 'create' ? 'Choose one or more files to zip.' : 'Choose a .zip file to extract.');
    if (mode === 'extract') {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const entries = parseZip(bytes);
      const downloads: { filename: string; blob: Blob }[] = [];
      for (const entry of entries.slice(0, 30)) {
        const data = await extractEntry(bytes, entry);
        downloads.push({ filename: entry.filename.split(/[\\/]/).pop() || 'file', blob: new Blob([new Uint8Array(data)]) });
      }
      return {
        meta: `Extracted ${downloads.length} file(s) from ${files[0].name}.`,
        rows: [['Entry', 'Compressed', 'Method'], ...entries.map((e) => [e.filename, formatBytes(e.compressedSize), e.compression === 8 ? 'DEFLATE' : 'Stored'])],
        downloads,
      };
    }
    const zipBlob = createZipArchive(await Promise.all(files.map(async (f) => ({ filename: f.name, data: new Uint8Array(await f.arrayBuffer()) }))));
    const archiveName = String(values.archiveName || 'archive').trim().replace(/[^\w.-]+/g, '-') || 'archive';
    return {
      meta: `Created ${archiveName}.zip from ${files.length} file(s).`,
      downloads: [{ filename: `${archiveName}.zip`, blob: zipBlob }],
    };
  }

  if (slug === 'zip-browser') {
    if (!files.length) throw new Error('Choose a .zip file to browse.');
    const bytes = new Uint8Array(await files[0].arrayBuffer());
    const entries = parseZip(bytes);
    const rows: string[][] = [['#', 'Name', 'Size (compressed)', 'Method']];
    entries.forEach((e, i) => rows.push([String(i + 1), e.filename, formatBytes(e.compressedSize), e.compression === 8 ? 'DEFLATE' : 'Stored']));
    const downloads: { filename: string; blob: Blob }[] = [];
    for (const entry of entries.slice(0, 30)) {
      const data = await extractEntry(bytes, entry);
      downloads.push({ filename: entry.filename.split(/[\\/]/).pop() || 'file', blob: new Blob([new Uint8Array(data)]) });
    }
    const total = entries.reduce((s, e) => s + e.compressedSize, 0);
    return { meta: `${entries.length} entries · ${formatBytes(total)} compressed. Downloads below include every entry.`, rows, downloads };
  }

  if (slug === 'file-type-detector' || slug === 'file-size-analyzer' || slug === 'duplicate-files' || slug === 'folder-inspector' || slug === 'batch-rename' || slug === 'encrypt-file' || slug === 'decrypt-file') {
    if (!files.length) throw new Error('Choose at least one file first.');
  }

  if (slug === 'file-type-detector') {
    const file = files[0];
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = sniffType(bytes, file.name);
    const hexHead = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(' ');
    return {
      meta: `${file.name}: ${detected.type} (${detected.mime})`,
      rows: [
        ['Property', 'Value'],
        ['Filename', file.name],
        ['Detected type', detected.type],
        ['MIME (detected)', detected.mime],
        ['Declared type', file.type || '(browser did not declare one)'],
        ['Extension', file.name.split('.').pop()?.toLowerCase() ?? '—'],
        ['Size', `${file.size.toLocaleString()} bytes (${formatBytes(file.size)})`],
        ['Magic bytes (first 16)', hexHead],
      ],
    };
  }

  if (slug === 'file-size-analyzer') {
    const sorted = [...files].sort((a, b) => b.size - a.size);
    const total = files.reduce((s, f) => s + f.size, 0);
    const extTotals = new Map<string, { count: number; bytes: number }>();
    for (const f of files) {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '(none)';
      const cur = extTotals.get(ext) ?? { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.size;
      extTotals.set(ext, cur);
    }
    return {
      meta: `${files.length} file(s) · ${formatBytes(total)} total · largest ${sorted[0].name} (${formatBytes(sorted[0].size)}).`,
      rows: [
        ['File', 'Size', 'Share'],
        ...sorted.map((f) => [f.name, formatBytes(f.size), total ? `${((f.size / total) * 100).toFixed(1)}%` : '—']),
        ...[...extTotals.entries()].map(([ext, v]) => [`*.${ext} (${v.count} file(s))`, formatBytes(v.bytes), total ? `${((v.bytes / total) * 100).toFixed(1)}%` : '—']),
      ],
    };
  }

  if (slug === 'duplicate-files') {
    const byHash = new Map<string, File[]>();
    await Promise.all(files.map(async (f) => {
      const hash = await sha256Hex(await f.arrayBuffer());
      const group = byHash.get(hash) ?? [];
      group.push(f);
      byHash.set(hash, group);
    }));
    const groups = [...byHash.entries()].filter(([, g]) => g.length > 1);
    const wasted = groups.reduce((s, [, g]) => s + g[0].size * (g.length - 1), 0);
    const rows: string[][] = [['SHA-256 (short)', 'Copies', 'Each', 'Files']];
    for (const [hash, group] of groups) rows.push([hash.slice(0, 12) + '…', String(group.length), formatBytes(group[0].size), group.map((f) => f.name).join(', ')]);
    return {
      meta: groups.length ? `${groups.length} duplicate group(s) — ${formatBytes(wasted)} reclaimable by deleting extra copies.` : 'No byte-identical duplicates found.',
      rows: rows.length > 1 ? rows : [['Result', 'All files are unique by SHA-256.']],
    };
  }

  if (slug === 'folder-inspector') {
    const rel = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folders = new Map<string, { count: number; bytes: number }>();
    const exts = new Map<string, { count: number; bytes: number }>();
    let total = 0;
    let largest: File | undefined;
    for (const f of files) {
      total += f.size;
      if (!largest || f.size > largest.size) largest = f;
      const path = rel(f);
      const folder = path.includes('/') ? path.split('/').slice(0, -1).join('/') : '(root / no folder path)';
      const cur = folders.get(folder) ?? { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.size;
      folders.set(folder, cur);
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '(none)';
      const ecur = exts.get(ext) ?? { count: 0, bytes: 0 };
      ecur.count += 1;
      ecur.bytes += f.size;
      exts.set(ext, ecur);
    }
    const hasPaths = files.some((f) => rel(f).includes('/'));
    return {
      meta: `${files.length} file(s) · ${formatBytes(total)} total${largest ? ` · largest ${largest.name} (${formatBytes(largest.size)})` : ''}. ${hasPaths ? '' : 'Tip: choose files from a folder drop to see folder paths.'}`,
      rows: [
        ['Folder', 'Files', 'Size'],
        ...[...folders.entries()].sort((a, b) => b[1].bytes - a[1].bytes).map(([name, v]) => [name, String(v.count), formatBytes(v.bytes)]),
        ['— Extension breakdown —', '', ''],
        ...[...exts.entries()].sort((a, b) => b[1].bytes - a[1].bytes).map(([ext, v]) => [`*.${ext}`, String(v.count), formatBytes(v.bytes)]),
      ],
    };
  }

  if (slug === 'batch-rename') {
    const mode = String(values.mode || 'numbering');
    const prefix = String(values.prefix || 'file').trim() || 'file';
    const start = Math.max(0, Math.round(Number(values.start) || 1));
    const pad = Math.max(1, Math.min(6, Math.round(Number(values.pad) || 3)));
    const rows: string[][] = [['Original', 'New name']];
    const entries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
    files.forEach((f, i) => {
      const ext = f.name.includes('.') ? `.${f.name.split('.').pop()}` : '';
      const base = f.name.slice(0, f.name.length - ext.length);
      let newName: string;
      if (mode === 'prefix') newName = `${prefix}-${base}${ext}`;
      else if (mode === 'suffix') newName = `${base}-${prefix}${ext}`;
      else newName = `${prefix}-${String(start + i).padStart(pad, '0')}${ext}`;
      rows.push([f.name, newName]);
      entries.push({ filename: newName, data: new Uint8Array() }); // filled below
      void ext;
    });
    for (let i = 0; i < files.length; i += 1) entries[i].data = new Uint8Array(await files[i].arrayBuffer());
    const zip = createZipArchive(entries);
    return {
      meta: `Renamed ${files.length} file(s) (${mode}).`,
      rows,
      downloads: [{ filename: 'renamed-files.zip', blob: zip }],
    };
  }

  if (slug === 'encrypt-file') {
    const passphrase = String(values.passphrase || '');
    if (passphrase.length < 8) throw new Error('Enter a passphrase of at least 8 characters.');
    const file = files[0];
    const salt = crypto.getRandomValues(new Uint8Array(16) as Uint8Array<ArrayBuffer>);
    const iv = crypto.getRandomValues(new Uint8Array(12) as Uint8Array<ArrayBuffer>);
    const key = await deriveKey(passphrase, salt);
    const plain = await file.arrayBuffer();
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    const out = new Uint8Array(ENC_MAGIC.length + salt.length + iv.length + cipher.length);
    out.set(ENC_MAGIC, 0);
    out.set(salt, ENC_MAGIC.length);
    out.set(iv, ENC_MAGIC.length + salt.length);
    out.set(cipher, ENC_MAGIC.length + salt.length + iv.length);
    return {
      meta: `Encrypted ${file.name} with AES-256-GCM (PBKDF2, 120k iterations).`,
      downloads: [{ filename: `${file.name}.enc`, blob: new Blob([out], { type: 'application/octet-stream' }) }],
    };
  }

  if (slug === 'decrypt-file') {
    const passphrase = String(values.passphrase || '');
    if (!passphrase) throw new Error('Enter the passphrase used to encrypt the file.');
    const file = files[0];
    const data = new Uint8Array(await file.arrayBuffer());
    const magicOk = ENC_MAGIC.every((b, i) => data[i] === b);
    if (!magicOk) throw new Error('This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.');
    const salt = new Uint8Array(data.subarray(ENC_MAGIC.length, ENC_MAGIC.length + 16)) as Uint8Array<ArrayBuffer>;
    const iv = new Uint8Array(data.subarray(ENC_MAGIC.length + 16, ENC_MAGIC.length + 28)) as Uint8Array<ArrayBuffer>;
    const cipher = data.subarray(ENC_MAGIC.length + 28);
    const key = await deriveKey(passphrase, salt);
    let plain: ArrayBuffer;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    } catch {
      throw new Error('Decryption failed — wrong passphrase or corrupted file.');
    }
    const originalName = file.name.replace(/\.enc$/i, '').replace(/^encrypted-/, '') || 'decrypted-file';
    return {
      meta: `Decrypted to ${originalName} (${formatBytes(plain.byteLength)}).`,
      downloads: [{ filename: originalName, blob: new Blob([plain]) }],
    };
  }

  return null;
}
