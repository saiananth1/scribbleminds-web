import {
  ConversionError,
  WorkerBrowserConverter,
  createWasmPaths,
  type ConversionErrorCode,
} from '@matbee/libreoffice-converter/browser';
import { ToolError, type ToolJob } from '../types';

export type OfficeInput = 'doc' | 'docx' | 'xlsx' | 'pptx' | 'odt' | 'ods' | 'odp' | 'rtf';

const inputFor = (name: string): OfficeInput | undefined => {
  const lower = name.toLowerCase();
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.odt')) return 'odt';
  if (lower.endsWith('.ods')) return 'ods';
  if (lower.endsWith('.odp')) return 'odp';
  if (lower.endsWith('.rtf')) return 'rtf';
  return undefined;
};

const zipMagic = [0x50, 0x4b, 0x03, 0x04];
const oleMagic = [0xd0, 0xcf, 0x11, 0xe0]; // legacy .doc (OLE compound file) signature
const rtfMagic = [0x7b, 0x5c, 0x72, 0x74, 0x66]; // "{\rtf"

/** Map a filename to the conversion engine's input format, if supported.
 *  EPUB (.epub), Apple Pages (.pages) and HWP (.hwp) are deliberately
 *  absent: none verified on this engine (EPUB import fails to load, Pages
 *  and HWP have no recognition), so they are never routed to conversion. */
export function officeInputFor(name: string): OfficeInput | undefined {
  return inputFor(name);
}

// ODF/OOXML containers are ZIPs; RTF is a plain-text markup format, so each
// family gets its own magic check instead of one shared ZIP gate.
function hasExpectedMagic(input: OfficeInput, bytes: Uint8Array): boolean {
  if (input === 'rtf') {
    if (bytes.length < rtfMagic.length) return false;
    if (!rtfMagic.every((byte, index) => bytes[index] === byte)) return false;
    // Reject digit-substitution lookalikes such as "{rtX" early.
    return bytes.length > rtfMagic.length;
  }
  if (input === 'doc') {
    return bytes.length >= 4 && oleMagic.every((byte, index) => bytes[index] === byte);
  }
  return bytes.length >= 4 && zipMagic.every((byte, index) => bytes[index] === byte);
}

let engine: Promise<WorkerBrowserConverter> | undefined;

function announce(message: string) {
  try {
    const status = document.querySelector<HTMLElement>('[data-status]');
    if (status) status.textContent = message;
  } catch {
    // Status text is a courtesy; conversion continues without it.
  }
}

async function blobUrl(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Engine asset unavailable (${path}: ${response.status})`);
  const code = new Uint8Array(await response.arrayBuffer());
  // Classic `new Worker(url)` script fetches are blocked under cross-origin
  // isolation in some Chromium builds (notably headless shell), while
  // same-origin Blob workers boot fine — including Blob workers nested inside
  // Blob workers, which is how the engine spawns its helper threads.
  return URL.createObjectURL(new Blob([code.buffer as ArrayBuffer], { type: 'text/javascript' }));
}

async function loadEngine(): Promise<WorkerBrowserConverter> {
  engine ??= (async () => {
    const origin = new URL('/office-wasm/', window.location.href).href;
    const [browserWorkerJs, sofficeJs, sofficeWorkerJs] = await Promise.all([
      blobUrl('/office-dist/browser.worker.global.js'),
      blobUrl('/office-wasm/soffice.js'),
      blobUrl('/office-wasm/soffice.worker.js'),
    ]);
    const converter = new WorkerBrowserConverter({
      ...createWasmPaths(origin),
      browserWorkerJs,
      sofficeJs,
      sofficeWorkerJs,
      onProgress: (progress) => announce(`Loading the conversion engine: ${progress.message}`),
    });
    try {
      await converter.initialize();
      return converter;
    } catch (error) {
      // A failed boot must not poison later attempts (for example a retry
      // after a flaky network while fetching the ~243 MB engine).
      if (engine) engine = undefined;
      URL.revokeObjectURL(browserWorkerJs);
      URL.revokeObjectURL(sofficeJs);
      URL.revokeObjectURL(sofficeWorkerJs);
      throw error;
    }
  })();
  return engine;
}

export type OfficeEngineFailure = 'engine' | 'encrypted' | 'invalid';

export class OfficeConvertError extends Error {
  constructor(readonly kind: OfficeEngineFailure) { super(kind); }
}

/** Convert one in-memory document through the shared engine singleton. The
 *  caller maps OfficeConvertError kinds to its own user-facing messages, so
 *  ZIP entries and single files share one conversion path. */
export async function convertOfficeBytes(
  bytes: Uint8Array,
  filename: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const input = inputFor(filename);
  signal?.throwIfAborted();
  if (!input || bytes.length < 4 || !hasExpectedMagic(input, bytes)) {
    throw new OfficeConvertError('invalid');
  }
  let converter: WorkerBrowserConverter;
  try {
    announce('Loading the conversion engine (about 243 MB on first run)…');
    converter = await loadEngine();
  } catch {
    throw new OfficeConvertError('engine');
  }
  signal?.throwIfAborted();
  announce('Converting your document on this device…');
  let result: { data: Uint8Array };
  try {
    result = await converter.convert(bytes, { outputFormat: 'pdf', inputFormat: input }, filename);
  } catch (error) {
    if (error instanceof ConversionError) {
      const code = (error as { code?: ConversionErrorCode }).code;
      throw new OfficeConvertError(code === 'PASSWORD_REQUIRED' ? 'encrypted' : 'invalid');
    }
    throw error;
  }
  const output = result.data;
  if (output.length < 5 || String.fromCharCode(...output.subarray(0, 5)) !== '%PDF-') {
    throw new OfficeConvertError('invalid');
  }
  // Copy out of the worker-cloned buffer so no WASM-side reference is kept.
  return output.slice();
}

// The spike teardown quirk: WorkerBrowserConverter.destroy() can settle never
// because the WASM runtime aborts after results are already delivered. Record
// results first and never destroy mid-page: the singleton lives for the page
// lifetime and the browser terminates the worker on navigation/close.
export async function convertOfficeToPdf(job: ToolJob, groupId: string): Promise<Uint8Array> {
  const [file] = job.files[groupId] ?? [];
  if (!file) throw new ToolError(job.messages.missing ?? 'Choose a file to continue.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return await convertOfficeBytes(bytes, file.name, job.signal);
  } catch (error) {
    if (error instanceof OfficeConvertError) throw new ToolError(job.messages[error.kind] ?? job.messages.invalid);
    throw error;
  }
}

export function pdfFilename(name: string) {
  const stem = name.replace(/\.[^.]*$/, '').trim() || 'document';
  return `${stem}.pdf`;
}
