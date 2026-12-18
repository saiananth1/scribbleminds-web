import { configure, encrypt, decrypt, optimize, QpdfError, run, type Permissions } from '@arshad-shah/qpdf-wasm';
import { resourcePatch, type ResourceTable } from './compress-resources';
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url';

export type QpdfRequest =
  | { operation: 'protect' | 'unlock'; bytes: ArrayBuffer; password: string }
  | { operation: 'change-password'; bytes: ArrayBuffer; oldPassword: string; newPassword: string }
  | { operation: 'restrict'; bytes: ArrayBuffer; password: string; permissions: Permissions }
  | { operation: 'compress'; bytes: ArrayBuffer };
export type QpdfReply = { bytes: ArrayBuffer } | { error: string };

configure({ wasmUrl: new URL(wasmUrl, self.location.href) });

self.onmessage = async ({ data }: MessageEvent<QpdfRequest>) => {
  try {
    const input = new Uint8Array(data.bytes);
    if (data.operation === 'compress') {
      const inspection = await run([
        '--json', '--json-key=encrypt', '--json-key=pages',
        // Keep encoded resources in the worker's in-memory filesystem. Inline
        // base64 output can exhaust mobile memory even for a small document.
        '--json-key=qpdf', '--json-stream-data=file', '--json-stream-prefix=resource',
        '--decode-level=none', 'input.pdf',
      ], { 'input.pdf': input });
      if (inspection.exitCode !== 0) {
        if (/invalid password|incorrect password/i.test(inspection.stderr)) {
          return sendError('This PDF is encrypted. Choose an unlocked copy and try again.');
        }
        throw new QpdfError('QPDF_ERROR', 'Invalid input');
      }
      const { encrypt: security, pages, qpdf } = JSON.parse(inspection.stdout) as {
        encrypt: { encrypted: boolean };
        pages: unknown[];
        qpdf: ResourceTable;
      };
      if (security.encrypted) return sendError('Choose an unlocked PDF to compress.');
      if (!pages.length || pages.length > 100) return sendError('Choose a PDF with 1 to 100 pages.');
      const patch = resourcePatch(qpdf, inspection.files);
      if (patch) {
        // Apply the reference changes in the same pass as structural cleanup.
        const updated = await run([
          'input.pdf', '--update-from-json=patch.json', '--object-streams=generate',
          '--compress-streams=y', '--recompress-flate', '--compression-level=9',
          '--remove-unreferenced-resources=yes', 'output.pdf',
        ], { 'input.pdf': input, 'patch.json': patch });
        const candidate = updated.files['output.pdf'];
        if (updated.exitCode === 0 && candidate?.length && candidate.length < input.length) {
          const bytes = candidate.buffer as ArrayBuffer;
          self.postMessage({ bytes } satisfies QpdfReply, { transfer: [bytes] });
          return;
        }
      }
      const result = await optimize(input, {
        objectStreams: 'generate',
        compressStreams: true,
        recompressFlate: true,
        removeUnreferenced: true,
      });
      if (!result.bytes.length) throw new QpdfError('QPDF_ERROR', 'Compression failed');
      const bytes = result.bytes.buffer as ArrayBuffer;
      self.postMessage({ bytes } satisfies QpdfReply, { transfer: [bytes] });
      return;
    }
    const password = data.operation === 'unlock' || data.operation === 'restrict' ? data.password : data.operation === 'change-password' ? data.oldPassword : '';
    const inspection = await run([
      '--json', '--json-key=encrypt', '--json-key=pages', `--password=${password}`,
      'input.pdf',
    ], { 'input.pdf': input });
    if (inspection.exitCode !== 0) {
      if (/invalid password|incorrect password/i.test(inspection.stderr)) {
        throw new QpdfError('WRONG_PASSWORD', 'Invalid password');
      }
      throw new QpdfError('QPDF_ERROR', 'Invalid input');
    }
    const { encrypt: security, pages } = JSON.parse(inspection.stdout) as {
      encrypt: { encrypted: boolean; ownerpasswordmatched: boolean; userpasswordmatched: boolean };
      pages: unknown[];
    };
    if (!pages.length || pages.length > 100) return sendError('Choose a PDF with 1 to 100 pages.');
    let result;
    if (data.operation === 'protect') {
      if (security.encrypted) return sendError('Choose an unlocked PDF to protect.');
      const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      result = await encrypt(input, { userPassword: data.password, ownerPassword });
    } else if (data.operation === 'restrict') {
      if (security.encrypted) return sendError('Choose an unlocked PDF to restrict.');
      const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      result = await encrypt(input, { userPassword: data.password, ownerPassword, permissions: data.permissions });
    } else if (data.operation === 'change-password') {
      if (!security.encrypted) return sendError('This PDF already opens without encryption.');
      if (!security.ownerpasswordmatched && !security.userpasswordmatched) return sendError('Enter the correct current PDF password.');
      const decrypted = await decrypt(input, data.oldPassword);
      const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      result = await encrypt(decrypted.bytes, { userPassword: data.newPassword, ownerPassword });
    } else {
      if (!security.encrypted) return sendError('This PDF already opens without encryption.');
      if (!security.ownerpasswordmatched && !security.userpasswordmatched) return sendError('Enter the correct PDF password.');
      result = await decrypt(input, data.password);
    }
    if (result.warnings.length) throw new QpdfError('QPDF_ERROR', 'Input requires repair');
    const bytes = result.bytes.buffer as ArrayBuffer;
    self.postMessage({ bytes } satisfies QpdfReply, { transfer: [bytes] });
  } catch (error) {
    sendError(error instanceof QpdfError && error.code === 'WRONG_PASSWORD'
      ? data.operation === 'protect' ? 'Choose an unlocked PDF to protect.' : 'Enter the correct PDF password.'
      : 'This PDF could not be processed. Try saving a fresh copy in your PDF reader.');
  }
};

function sendError(error: string) {
  self.postMessage({ error } satisfies QpdfReply);
}
