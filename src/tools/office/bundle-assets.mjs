import { cp, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Serves the LibreOffice WASM runtime (Tickets 10/11, Office/ODF->PDF) the
// same way pdfAssets() serves pdfjs/tesseract: from the npm package in dev,
// copied into the build output for Hostinger. The engine is large (about
// 243 MB), so it lives under its own URL prefix and is only downloaded by the
// Office pages that need it.
const packageRoot = dirname(fileURLToPath(import.meta.resolve('@matbee/libreoffice-converter/package.json')));
const wasmFiles = ['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.worker.js'];
const workerFile = join(packageRoot, 'dist', 'browser.worker.global.js');

const wasmTypes = new Map([
  ['.js', 'text/javascript'],
  ['.wasm', 'application/wasm'],
  ['.data', 'application/octet-stream'],
]);

// Pages that boot the engine need cross-origin isolation (SharedArrayBuffer).
export const officeIsolatedPaths = [
  '/pdf-tools/word-to-pdf/', '/pdf-tools/odt-to-pdf/', '/app/word-to-pdf/', '/app/odt-to-pdf/',
  '/pdf-tools/excel-to-pdf/', '/pdf-tools/powerpoint-to-pdf/',
  '/pdf-tools/ods-to-pdf/', '/pdf-tools/odp-to-pdf/',
  '/pdf-tools/rtf-to-pdf/',
  '/pdf-tools/zip-to-pdf/',
  '/app/excel-to-pdf/', '/app/powerpoint-to-pdf/',
  '/app/ods-to-pdf/', '/app/odp-to-pdf/',
  '/app/rtf-to-pdf/',
  '/app/zip-to-pdf/',
  '/pdf-tools/pdf-to-pdfa/', '/app/pdf-to-pdfa/',
];

export function needsOfficeIsolation(pathname) {
  return officeIsolatedPaths.some((page) => pathname === page || pathname === page.slice(0, -1));
}

export function officeIsolationHeaders(set) {
  set('Cross-Origin-Opener-Policy', 'same-origin');
  set('Cross-Origin-Embedder-Policy', 'require-corp');
}

export default function officeAssets() {
  return {
    name: 'scribbleminds-office-assets',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (request, response, next) => {
          const url = new URL(request.url ?? '/', 'http://localhost');
          if (needsOfficeIsolation(url.pathname) && !response.headersSent) {
            officeIsolationHeaders(response.setHeader.bind(response));
          }
          const wasm = url.pathname.match(/^\/office-wasm\/([\w.-]+)$/);
          if (wasm && wasmFiles.includes(wasm[1])) {
            try {
              const file = join(packageRoot, 'wasm', wasm[1]);
              if (!(await stat(file)).isFile()) return next();
              const dot = wasm[1].lastIndexOf('.');
              response.setHeader('Content-Type', wasmTypes.get(wasm[1].slice(dot)) ?? 'application/octet-stream');
              response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
              response.end(await readFile(file));
              return;
            } catch (error) {
              return next(error.code === 'ENOENT' ? undefined : error);
            }
          }
          if (url.pathname === '/office-dist/browser.worker.global.js') {
            try {
              response.setHeader('Content-Type', 'text/javascript');
              response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
              response.end(await readFile(workerFile));
              return;
            } catch (error) {
              return next(error);
            }
          }
          next();
        });
      },
      'astro:build:done': async ({ dir }) => {
        const { mkdir } = await import('node:fs/promises');
        const output = fileURLToPath(new URL('office-wasm/', dir));
        await mkdir(output, { recursive: true });
        await Promise.all(wasmFiles.map((file) => cp(join(packageRoot, 'wasm', file), join(output, file))));
        const workerDir = fileURLToPath(new URL('office-dist/', dir));
        await mkdir(workerDir, { recursive: true });
        await cp(workerFile, join(workerDir, 'browser.worker.global.js'));
      },
    },
  };
}
