import { cp, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
const assetFolders = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];

export default function pdfAssets() {
  return {
    name: 'scribbleminds-pdf-assets',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (request, response, next) => {
          const path = new URL(request.url ?? '/', 'http://localhost').pathname;
          const [, folder, name] = path.match(/\/pdf-assets\/(\w+)\/([\w.-]+)$/) ?? [];
          if (!assetFolders.includes(folder) || name === '.' || name === '..') return next();
          const file = join(packageRoot, folder, name);
          try {
            if (!(await stat(file)).isFile()) return next();
            const type = name.endsWith('.wasm') ? 'application/wasm' : name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
            response.setHeader('Content-Type', type);
            response.end(await readFile(file));
          } catch (error) {
            next(error.code === 'ENOENT' ? undefined : error);
          }
        });
      },
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({ vite: { optimizeDeps: { include: ['pdf-lib', 'pdfjs-dist/legacy/build/pdf.mjs'] } } });
      },
      'astro:build:done': async ({ dir }) => {
        // The Node adapter reports the client directory for public assets.
        const output = fileURLToPath(new URL('pdf-assets/', dir));
        await Promise.all(assetFolders.map((folder) => cp(join(packageRoot, folder), join(output, folder), { recursive: true })));
        await cp(join(packageRoot, 'LICENSE'), join(output, 'LICENSE'));
      },
    },
  };
}
