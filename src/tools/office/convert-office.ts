import {
  ConversionError,
  WorkerBrowserConverter,
  createWasmPaths,
  type ConversionErrorCode,
} from '@matbee/libreoffice-converter/browser';
import { ToolError, type ToolJob } from '../types';

export type OfficeInput = 'doc' | 'docx' | 'xlsx' | 'pptx' | 'odt' | 'ods' | 'odp';

const inputFor = (name: string): OfficeInput | undefined => {
  const lower = name.toLowerCase();
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.odt')) return 'odt';
  if (lower.endsWith('.ods')) return 'ods';
  if (lower.endsWith('.odp')) return 'odp';
  return undefined;
};

const zipMagic = [0x50, 0x4b, 0x03, 0x04];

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

// The spike teardown quirk: WorkerBrowserConverter.destroy() can settle never
// because the WASM runtime aborts after results are already delivered. Record
// results first and never destroy mid-page: the singleton lives for the page
// lifetime and the browser terminates the worker on navigation/close.
export async function convertOfficeToPdf(job: ToolJob, groupId: string): Promise<Uint8Array> {
  const [file] = job.files[groupId] ?? [];
  if (!file) throw new ToolError(job.messages.missing ?? 'Choose a file to continue.');
  const input = inputFor(file.name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  job.signal.throwIfAborted();
  if (!input || bytes.length < 4 || !zipMagic.every((byte, index) => bytes[index] === byte)) {
    throw new ToolError(job.messages.invalid);
  }
  let converter: WorkerBrowserConverter;
  try {
    announce('Loading the conversion engine (about 243 MB on first run)…');
    converter = await loadEngine();
  } catch {
    throw new ToolError(job.messages.engine);
  }
  job.signal.throwIfAborted();
  announce('Converting your document on this device…');
  let result: { data: Uint8Array };
  try {
    result = await converter.convert(bytes, { outputFormat: 'pdf', inputFormat: input }, file.name);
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
  // Copy out of the worker-cloned buffer so no WASM-side reference is kept.
  return output.slice();
}

export function pdfFilename(name: string) {
  const stem = name.replace(/\.[^.]*$/, '').trim() || 'document';
  return `${stem}.pdf`;
}
