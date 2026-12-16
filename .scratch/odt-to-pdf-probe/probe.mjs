// Probe for tests/fixtures/office/notes.odt (copied to tests/fixtures/examples/odt-to-pdf/notes.odt).
// Pure Node ZIP local-header parsing + zlib inflate: no external deps.
// Full LibreOffice conversion is NOT run here: the site converter is the browser
// WorkerBrowserConverter build (@matbee/libreoffice-converter/browser) driven from a
// page worker (src/tools/office/convert-office.ts loadEngine/blobUrl), so a Node run
// would not prove the in-page path. Live conversion is covered by the Playwright spec.
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../../tests/fixtures/examples/odt-to-pdf/notes.odt', import.meta.url));
const buf = await readFile(path);
console.log('bytes', buf.length);
console.log('magic', buf.subarray(0, 4).toString('hex'));

const entries = [];
let off = 0;
while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
  const method = buf.readUInt16LE(off + 8);
  const compSize = buf.readUInt32LE(off + 18);
  const uncompSize = buf.readUInt32LE(off + 22);
  const nameLen = buf.readUInt16LE(off + 26);
  const extraLen = buf.readUInt16LE(off + 28);
  const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
  const dataStart = off + 30 + nameLen + extraLen;
  const raw = buf.subarray(dataStart, dataStart + compSize);
  const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
  entries.push({ name, method, compSize, uncompSize, data });
  off = dataStart + compSize;
}
console.log('entries', entries.map((e) => `${e.name}:${e.uncompSize}`).join(', '));
console.log('totalUncompressed', entries.reduce((s, e) => s + e.uncompSize, 0));
const byName = Object.fromEntries(entries.map((e) => [e.name, e.data.toString('utf8')]));
console.log('mimetype', JSON.stringify(byName['mimetype']), 'len', byName['mimetype'].length);
const content = byName['content.xml'];
console.log('content.xml bytes', Buffer.byteLength(content));
console.log('office:version', /office:version="([^"]+)"/.exec(content)?.[1]);
const headings = [...content.matchAll(/<text:h[^>]*>([^<]*)<\/text:h>/g)].map((m) => m[1]);
const paras = [...content.matchAll(/<text:p[^>]*>([^<]*)<\/text:p>/g)].map((m) => m[1]);
console.log('headings', headings);
console.log('paragraphs', paras);
console.log('text:h count', (content.match(/<text:h[\s>]/g) || []).length);
console.log('text:p count', (content.match(/<text:p[\s>]/g) || []).length);
console.log('tables', [...content.matchAll(/table:name="([^"]+)"/g)].map((m) => m[1]));
console.log('table rows', (content.match(/<table:table-row>/g) || []).length);
console.log('table cells', (content.match(/<table:table-cell>/g) || []).length);
console.log('columns repeated', /table:number-columns-repeated="(\d+)"/.exec(content)?.[1]);
const styles = byName['styles.xml'];
console.log('styles.xml bytes', Buffer.byteLength(styles));
console.log('styles has page-layout props', /page-layout|fo:page-width|style:page/.test(styles + content));
console.log('meta generator', /<meta:generator>([^<]+)</.exec(byName['meta.xml'])?.[1]);
console.log('manifest paths', [...byName['META-INF/manifest.xml'].matchAll(/manifest:full-path="([^"]+)"/g)].map((m) => m[1]));
