import { configure, encrypt, decrypt, QpdfError, run } from '@arshad-shah/qpdf-wasm';
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url';

export type QpdfRequest = { operation: 'protect' | 'unlock'; bytes: ArrayBuffer; password: string };
export type QpdfReply = { bytes: ArrayBuffer } | { error: string };

configure({ wasmUrl: new URL(wasmUrl, self.location.href) });

self.onmessage = async ({ data }: MessageEvent<QpdfRequest>) => {
  try {
    const input = new Uint8Array(data.bytes);
    const inspection = await run([
      '--json', '--json-key=encrypt', '--json-key=pages', `--password=${data.operation === 'unlock' ? data.password : ''}`,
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
