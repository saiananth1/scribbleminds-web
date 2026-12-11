import {
  ConversionError,
  WorkerBrowserConverter,
  createWasmPaths,
  type ConversionErrorCode,
} from '@matbee/libreoffice-converter/browser';
import { ToolError, type ToolJob } from '../types';
import { PDFA_PROFILE, validatePdfA2bStructure } from './pdfa-validate';

const pdfMagic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

// `/Encrypt` (trailer reference or dictionary entry) marks a password-locked
// file. PDFs up to the 10 MB cap fit comfortably in one latin1 scan.
function looksEncrypted(bytes: Uint8Array): boolean {
  let text = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    text += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return text.includes('/Encrypt');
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
  // isolation in some Chromium builds (notably headless shell) even for
  // same-origin URLs, while same-origin Blob workers boot fine — including
  // Blob workers nested inside Blob workers, which is how the engine spawns
  // its helper threads. (Same boot workaround as convert-office.ts.)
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

// The spike teardown quirk: WorkerBrowserConverter.destroy() can settle never
// because the WASM runtime aborts after results are already delivered. Record
// results first and never destroy mid-page: the singleton lives for the page
// lifetime and the browser terminates the worker on navigation/close.
export async function convertPdfToPdfA(job: ToolJob, groupId: string): Promise<Uint8Array> {
  const [file] = job.files[groupId] ?? [];
  if (!file) throw new ToolError(job.messages.missing ?? 'Choose a file to continue.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  job.signal.throwIfAborted();
  if (!/\.pdf$/i.test(file.name) || bytes.length < 5 || !pdfMagic.every((byte, index) => bytes[index] === byte)) {
    throw new ToolError(job.messages.invalid);
  }
  if (looksEncrypted(bytes)) {
    throw new ToolError(job.messages.encrypted);
  }
  let converter: WorkerBrowserConverter;
  try {
    announce('Loading the conversion engine (about 243 MB on first run)…');
    converter = await loadEngine();
  } catch {
    throw new ToolError(job.messages.engine);
  }
  job.signal.throwIfAborted();
  announce('Converting your PDF to an archival copy on this device…');
  let result: { data: Uint8Array };
  try {
    // `pdfaLevel` MUST be nested under `pdf:` — a flat top-level key is
    // silently ignored and yields a plain PDF (Phase-0 spike finding).
    result = await converter.convert(
      bytes,
      { outputFormat: 'pdf', inputFormat: 'pdf', pdf: { pdfaLevel: PDFA_PROFILE } },
      file.name,
    );
  } catch (error) {
    if (error instanceof ConversionError) {
      const code = (error as { code?: ConversionErrorCode }).code;
      if (code === 'PASSWORD_REQUIRED') throw new ToolError(job.messages.encrypted);
      throw new ToolError(job.messages.invalid);
    }
    throw error;
  }
  const output = result.data;
  if (output.length < 5 || String.fromCharCode(...output.subarray(0, 5)) !== '%PDF-') {
    throw new ToolError(job.messages.invalid);
  }
  // Honest failure: a structurally non-conformant export is reported, never
  // offered as a validated archival copy.
  const issues = validatePdfA2bStructure(output);
  if (issues.length > 0) {
    throw new ToolError(job.messages.conformance);
  }
  // Copy out of the worker-cloned buffer so no WASM-side reference is kept.
  return output.slice();
}

export function pdfaFilename(name: string) {
  const stem = name.replace(/\.pdf$/i, '').trim() || 'document';
  return `${stem}-pdfa.pdf`;
}
