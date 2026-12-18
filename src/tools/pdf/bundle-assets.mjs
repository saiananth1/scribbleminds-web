import { cp, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
const workerSource = join(packageRoot, 'legacy', 'build', 'pdf.worker.min.mjs');
const assetFolders = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];
const tesseractRoot = dirname(fileURLToPath(import.meta.resolve('tesseract.js/package.json')));
const tesseractCore = dirname(fileURLToPath(import.meta.resolve('tesseract.js-core/package.json')));
const ocrAssets = new Map([
  ['eng.traineddata.gz', fileURLToPath(new URL('4.0.0_best_int/eng.traineddata.gz', import.meta.resolve('@tesseract.js-data/eng')))],
  ['Tesseract-LICENSE.md', join(tesseractRoot, 'LICENSE.md')],
  ['Tesseract-core-LICENSE', join(tesseractCore, 'LICENSE')],
  ['worker.min.js.LICENSE.txt', join(tesseractRoot, 'dist', 'worker.min.js.LICENSE.txt')],
]);

export default function pdfAssets() {
  return {
    name: 'scribbleminds-pdf-assets',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (request, response, next) => {
          const path = new URL(request.url ?? '/', 'http://localhost').pathname;
          const [, folder, name] = path.match(/\/pdf-assets\/(\w+)\/([\w.-]+)$/) ?? [];
          const file = folder === 'worker' && name === 'pdf.worker.min.mjs' ? workerSource :
            folder === 'ocr' ? ocrAssets.get(name) :
            assetFolders.includes(folder) && name !== '.' && name !== '..' ? join(packageRoot, folder, name) : undefined;
          if (!file) return next();
          try {
            if (!(await stat(file)).isFile()) return next();
            const type = name.endsWith('.wasm') ? 'application/wasm' : /\.(m?js)$/.test(name) ? 'text/javascript' : 'application/octet-stream';
            response.setHeader('Content-Type', type);
            response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
            response.end(await readFile(file));
          } catch (error) {
            next(error.code === 'ENOENT' ? undefined : error);
          }
        });
      },
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({ vite: { optimizeDeps: { include: ['pdf-lib', 'pdfjs-dist/legacy/build/pdf.mjs', 'tesseract.js'] } } });
      },
      'astro:build:done': async ({ dir }) => {
        // The Node adapter reports the client directory for public assets.
        const output = fileURLToPath(new URL('pdf-assets/', dir));
        await Promise.all(assetFolders.map((folder) => cp(join(packageRoot, folder), join(output, folder), { recursive: true })));
        await cp(workerSource, join(output, 'worker', 'pdf.worker.min.mjs'));
        await cp(join(packageRoot, 'LICENSE'), join(output, 'LICENSE'));
        await Promise.all(Array.from(ocrAssets, ([name, file]) => cp(file, join(output, 'ocr', name))));
      },
    },
  };
}
