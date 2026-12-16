import { readFile } from 'node:fs/promises';
import { initializeImageMagick, initializeImageMagickx64 } from '@imagemagick/magick-wasm';
const attempts = [
  ['x64-init + x64 bytes', initializeImageMagickx64, '../../node_modules/@imagemagick/magick-wasm/dist/x64/magick.wasm'],
  ['plain-init + x86 bytes', initializeImageMagick, '../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm'],
  ['x64-init + x86 bytes', initializeImageMagickx64, '../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm'],
];
for (const [name, fn, rel] of attempts) {
  try {
    const url = new URL(rel, import.meta.url);
    const bytes = new Uint8Array(await readFile(url));
    console.log(name, 'wasm bytes', bytes.length);
    await fn(bytes);
    console.log('OK', name);
    process.exit(0);
  } catch(e){ console.log('FAIL', name, e.message); }
}
process.exit(2);
