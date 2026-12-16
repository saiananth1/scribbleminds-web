import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const TITLE = 'Harbor7741 Quarterly Review';
const POINT1 = 'Alpha Quokka7741 launch plan';
const POINT2 = 'Beta Harbor90210 budget table';
const CUSTOM_NAME = 'qa-harbor-7741.odp';
const EXPECTED_PDF = 'qa-harbor-7741.pdf';

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function writeStoredZip(filePath, entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(filePath, Buffer.concat([...chunks, ...central, end]));
}

function buildCustomOdp(filePath) {
  const NS =
    'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"';
  const content = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-content ${NS} office:version="1.2"><office:automatic-styles/><office:body><office:presentation><draw:page draw:master-page-name="Default"><draw:frame svg:width="15cm" svg:height="2cm" svg:x="2cm" svg:y="1cm"><draw:text-box><text:p>${TITLE}</text:p></draw:text-box></draw:frame><draw:frame svg:width="15cm" svg:height="2cm" svg:x="2cm" svg:y="4cm"><draw:text-box><text:p>${POINT1}</text:p></draw:text-box></draw:frame><draw:frame svg:width="15cm" svg:height="2cm" svg:x="2cm" svg:y="7cm"><draw:text-box><text:p>${POINT2}</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document-content>`;
  const styles = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-styles ${NS} office:version="1.2"><office:styles/><office:automatic-styles></office:automatic-styles></office:document-styles>`;
  const meta = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-meta ${NS} xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.2"><office:meta><meta:generator>QA-Custom/1.0</meta:generator></office:meta></office:document-meta>`;
  const manifest = `<?xml version='1.0' encoding='UTF-8'?>\n<manifest:manifest ${NS} xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  writeStoredZip(filePath, [
    { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.presentation') },
    { name: 'content.xml', data: Buffer.from(content) },
    { name: 'styles.xml', data: Buffer.from(styles) },
    { name: 'meta.xml', data: Buffer.from(meta) },
    { name: 'META-INF/manifest.xml', data: Buffer.from(manifest) },
  ]);
}

async function extractPdfText(filePath, t) {
  // Primary: pdfjs-dist (same extractor the repo office-suite spec uses).
  try {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(fs.readFileSync(filePath)), useSystemFonts: true });
    let done = false;
    try {
      const pdf = await task.promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const content = await (await pdf.getPage(i)).getTextContent();
        pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
      }
      done = true;
      const text = pages.join('\n');
      if (text.trim()) return { text, via: 'pdfjs' };
      t.note('pdfjs returned empty text, falling back');
    } finally {
      if (done) await task.destroy();
    }
  } catch (e) {
    t.note(`pdfjs extract failed: ${String(e).slice(0, 300)}`);
  }
  // Fallback: python pypdf.
  try {
    const code = [
      'import sys',
      'from pypdf import PdfReader',
      'r=PdfReader(sys.argv[1])',
      'print("\\n".join((p.extract_text() or "") for p in r.pages))',
    ].join('\n');
    const text = execFileSync('python3', ['-c', code, filePath], { encoding: 'utf8', timeout: 60000 });
    return { text, via: 'pypdf' };
  } catch (e) {
    t.note(`pypdf extract failed: ${String(e).slice(0, 300)}`);
    return { text: '', via: 'none' };
  }
}

export default async function run(t) {
  const { page } = t;

  async function bodyText() {
    return page.locator('body').innerText().catch(() => '');
  }

  // (1) Load + heading/controls
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/ODP/i.test(heading), `heading mentions ODP: "${heading}"`);
  t.assert(/Convert ODP to PDF/i.test(heading), `heading is "Convert ODP to PDF": "${heading}"`);

  const body0 = await bodyText();
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/Choose ODP/i.test(body0), 'page shows Choose ODP control');
  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  // Note: the Convert action button only appears in the workspace after a file
  // is chosen (verified after upload below), so do not assert it pre-upload.
  t.note('Convert button pre-upload: workspace/action appears after file choice');

  // (2) Build OUR OWN realistic ODP (stored ZIP: mimetype first + content.xml with custom slide text)
  const customPath = path.join(t.fixtures, CUSTOM_NAME);
  buildCustomOdp(customPath);
  const built = fs.readFileSync(customPath);
  t.assert(built.length > 500, `custom ODP plausible size (${built.length} bytes)`);
  t.assert(built[0] === 0x50 && built[1] === 0x4b, 'custom ODP is a real ZIP (PK magic)');
  t.note(`custom ODP: ${customPath} bytes=${built.length} texts="${TITLE}" / "${POINT1}" / "${POINT2}"`);

  // Upload via harness helper; fall back to file-chooser with explicit ODP mime (mirrors repo spec) if needed.
  await t.uploadFirst([customPath]);
  let uploaded = false;
  for (let i = 0; i < 20; i++) {
    const b = await bodyText();
    if (b.includes(CUSTOM_NAME)) { uploaded = true; break; }
    await page.waitForTimeout(400);
  }
  if (!uploaded) {
    t.note('uploadFirst did not show filename; falling back to Choose ODP file-chooser with explicit mime');
    try {
      const picker = page.waitForEvent('filechooser', { timeout: 10000 });
      await page.getByRole('button', { name: /Choose ODP/i }).first().click();
      const chooser = await picker;
      await chooser.setFiles({
        name: CUSTOM_NAME,
        mimeType: 'application/vnd.oasis.opendocument.presentation',
        buffer: built,
      });
      for (let i = 0; i < 20; i++) {
        const b = await bodyText();
        if (b.includes(CUSTOM_NAME)) { uploaded = true; break; }
        await page.waitForTimeout(400);
      }
    } catch (e) {
      t.note(`file-chooser fallback failed: ${String(e).slice(0, 300)}`);
    }
  }
  const bodyAfter = await bodyText();
  t.note(`after upload snippet: ${bodyAfter.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(uploaded, `uploaded filename ${CUSTOM_NAME} shown after upload`);
  t.assert(!/not a supported file type/i.test(bodyAfter), 'no unsupported-type rejection after upload');
  const btnCount = await page.getByRole('button', { name: /Convert ODP to PDF/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Convert ODP to PDF button present after upload (count=${btnCount})`);

  // (3) Run conversion like a customer; wait for button enabled first
  for (let i = 0; i < 30; i++) {
    const enabled = await page.getByRole('button', { name: /Convert ODP to PDF/i }).first().isEnabled().catch(() => false);
    if (enabled) break;
    await page.waitForTimeout(500);
  }
  await t.clickButton(/Convert ODP to PDF/i);
  t.note('clicked Convert ODP to PDF');

  // Poll for the real result (engine ~243MB may take a while on first run).
  let settledKind = 'timeout';
  let pollError = '';
  const deadline = Date.now() + 240000;
  let lastNote = 0;
  while (Date.now() < deadline) {
    const err = await t.errorText().catch(() => '');
    const dlCount = await page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
    if (dlCount > 0) { settledKind = 'output'; break; }
    if (err && !/loading/i.test(err)) { pollError = err; settledKind = 'error'; break; }
    if (Date.now() - lastNote > 20000) {
      lastNote = Date.now();
      const b = await bodyText();
      t.note(`polling: err=${err.slice(0, 120)} body=${b.replace(/\s+/g, ' ').slice(0, 250)}`);
    }
    await page.waitForTimeout(1500);
  }
  t.note(`settled=${settledKind} pollError=${pollError}`);
  t.assert(settledKind === 'output', `conversion settled as output/download-link (kind=${settledKind})`);
  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no tool error after conversion${finalErr ? ': ' + finalErr : ''}`);

  const bodyDone = await bodyText();
  t.assert(/Your PDF is ready|Download PDF/i.test(bodyDone), 'success/download copy visible after conversion');

  // (4) Download + semantic PDF verification
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  await page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  const pdfDl = dl.find((d) => d.name === EXPECTED_PDF) || dl[0];
  if (pdfDl) {
    t.assert(pdfDl.name === EXPECTED_PDF, `download named ${EXPECTED_PDF} (got ${pdfDl.name})`);
    t.assert(pdfDl.bytes > 1000, `PDF non-empty (${pdfDl.bytes} bytes)`);
    t.assert(pdfDl.magic === 'pdf', `PDF magic correct (got ${pdfDl.magic})`);

    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'odp-to-pdf', pdfDl.name);
    t.assert(fs.existsSync(dest) && fs.readFileSync(dest).length > 0, `saved PDF exists at ${dest}`);
    if (fs.existsSync(dest)) {
      const { text, via } = await extractPdfText(dest, t);
      t.note(`extracted via ${via}: ${text.replace(/\s+/g, ' ').slice(0, 500)}`);
      t.assert(text.trim().length > 0, `extracted PDF text non-empty via ${via}`);
      t.assert(text.includes('Harbor7741'), 'PDF text contains custom title token Harbor7741');
      t.assert(text.includes('Quokka7741'), 'PDF text contains custom point token Quokka7741');
      t.assert(text.includes('Harbor90210'), 'PDF text contains custom point token Harbor90210');
      t.assert(/Quarterly Review/i.test(text), 'PDF text contains "Quarterly Review"');
    }
  }
}
