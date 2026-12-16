import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const TITLE = 'Harbor7741 Quarterly Review';
const POINT1 = 'Alpha Quokka7741 launch plan';
const POINT2 = 'Beta Harbor90210 budget table';
const ROADMAP = 'Roadmap7741 Plan';
const CUSTOM_NAME = 'custom-powerpoint-qa7741.pptx';
const EXPECTED_PDF = 'custom-powerpoint-qa7741.pdf';
const SOURCE_PPTX = path.join(process.cwd(), 'tests', 'fixtures', 'office', 'deck.pptx');

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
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
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const crc = crc32(d);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(d.length, 18);
    local.writeUInt32LE(d.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, d);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(d.length, 20);
    cen.writeUInt32LE(d.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + d.length;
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

function readZipEntries(zipPath) {
  const buf = fs.readFileSync(zipPath);
  // Find End Of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 66000; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('EOCD not found in source pptx');
  const total = buf.readUInt16LE(eocd + 10);
  const cenOffset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  let p = cenOffset;
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error(`bad central header at ${i} offset ${p}`);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    // local header
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 8) data = zlib.inflateRawSync(comp);
    else if (method === 0) data = Buffer.from(comp);
    else throw new Error(`unsupported zip method ${method} for ${name}`);
    entries.push({ name, data });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function buildCustomPptx(filePath) {
  const entries = readZipEntries(SOURCE_PPTX);
  let replaced = [];
  const out = entries.map((e) => {
    if (e.name === 'ppt/slides/slide1.xml') {
      let s = e.data.toString('utf8');
      const before = s;
      s = s.replace('Scribbleminds Launch Deck', TITLE)
           .replace('First bullet', POINT1)
           .replace('Second bullet', POINT2);
      if (s !== before) replaced.push(e.name);
      return { name: e.name, data: Buffer.from(s) };
    }
    if (e.name === 'ppt/slides/slide2.xml') {
      let s = e.data.toString('utf8');
      const before = s;
      s = s.replace('Roadmap', ROADMAP);
      if (s !== before) replaced.push(e.name);
      return { name: e.name, data: Buffer.from(s) };
    }
    return e;
  });
  // sanity: custom markers present in the packed slides
  const s1 = out.find((e) => e.name === 'ppt/slides/slide1.xml').data.toString('utf8');
  if (!s1.includes(TITLE) || !s1.includes('Quokka7741') || !s1.includes('Harbor90210')) {
    throw new Error(`custom markers not injected into slide1 (replaced=${replaced.join(',')})`);
  }
  writeStoredZip(filePath, out);
  return { count: out.length, replaced };
}

async function extractPdfText(filePath, t) {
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
      if (text.trim()) return { text, via: 'pdfjs', pages: pdf.numPages };
      t.note('pdfjs returned empty text, falling back');
    } finally {
      if (done) await task.destroy();
    }
  } catch (e) {
    t.note(`pdfjs extract failed: ${String(e).slice(0, 300)}`);
  }
  try {
    const code = [
      'import sys',
      'from pypdf import PdfReader',
      'r=PdfReader(sys.argv[1])',
      'print("\\n".join((p.extract_text() or "") for p in r.pages))',
    ].join('\n');
    const text = execFileSync('python3', ['-c', code, filePath], { encoding: 'utf8', timeout: 60000 });
    return { text, via: 'pypdf', pages: -1 };
  } catch (e) {
    t.note(`pypdf extract failed: ${String(e).slice(0, 300)}`);
    return { text: '', via: 'none', pages: -1 };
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
  t.assert(/PowerPoint to PDF/i.test(heading), `heading mentions PowerPoint to PDF: "${heading}"`);
  t.assert(heading === 'Convert PowerPoint to PDF', `heading is "Convert PowerPoint to PDF": "${heading}"`);

  const body0 = await bodyText();
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/Choose PowerPoint/i.test(body0), 'page shows Choose PowerPoint control');
  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // (2) Build OUR OWN realistic PPTX in-script: clone real deck.pptx OOXML parts, inject custom slide text, repack as stored zip (not Try sample)
  t.assert(fs.existsSync(SOURCE_PPTX), `source deck fixture exists: ${SOURCE_PPTX}`);
  const customPath = path.join(t.fixtures, CUSTOM_NAME);
  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  const builtInfo = buildCustomPptx(customPath);
  const built = fs.readFileSync(customPath);
  t.note(`custom pptx: ${customPath} bytes=${built.length} entries=${builtInfo.count} replaced=${builtInfo.replaced.join(',')} texts="${TITLE}" / "${POINT1}" / "${POINT2}"`);
  t.assert(built.length > 5000, `custom PPTX plausible size (${built.length} bytes)`);
  t.assert(built[0] === 0x50 && built[1] === 0x4b, 'custom PPTX is a real ZIP (PK magic)');

  // Upload like a customer
  await t.uploadFirst([customPath]);
  let uploaded = false;
  for (let i = 0; i < 20; i++) {
    const b = await bodyText();
    if (b.includes(CUSTOM_NAME)) { uploaded = true; break; }
    await page.waitForTimeout(400);
  }
  if (!uploaded) {
    t.note('uploadFirst did not show filename; falling back to Choose PowerPoint file-chooser with explicit mime');
    try {
      const picker = page.waitForEvent('filechooser', { timeout: 10000 });
      await page.getByRole('button', { name: /Choose PowerPoint/i }).first().click();
      const chooser = await picker;
      await chooser.setFiles({
        name: CUSTOM_NAME,
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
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
  const btnCount = await page.getByRole('button', { name: /Convert PowerPoint to PDF/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Convert PowerPoint to PDF button present after upload (count=${btnCount})`);

  // (3) Run conversion like a customer; wait for button enabled first
  for (let i = 0; i < 30; i++) {
    const enabled = await page.getByRole('button', { name: /Convert PowerPoint to PDF/i }).first().isEnabled().catch(() => false);
    if (enabled) break;
    await page.waitForTimeout(500);
  }
  await t.clickButton(/Convert PowerPoint to PDF/i);
  t.note('clicked Convert PowerPoint to PDF');

  // Poll for the REAL result tied to our file (engine ~243MB may take a while; avoid waitSettled false-positive on placeholder)
  let foundLink = false;
  let pollError = '';
  let lastBody = '';
  const deadline = Date.now() + 300000;
  let lastNote = 0;
  while (Date.now() < deadline) {
    const err = await t.errorText().catch(() => '');
    lastBody = await bodyText();
    if (err && !/loading/i.test(err)) { pollError = err; break; }
    const dlCount = await page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
    if (dlCount > 0) {
      // confirm link is for our custom pdf (text or body near it), not a placeholder
      const link = page.getByRole('link', { name: /Download PDF/i }).first();
      const txt = await link.innerText().catch(() => '');
      const href = await link.getAttribute('href').catch(() => '');
      t.note(`download link candidate text="${txt.replace(/\s+/g,' ').slice(0,200)}" hrefPrefix="${(href||'').slice(0,30)}"`);
      if (/custom-powerpoint-qa7741/i.test(txt) || /custom-powerpoint-qa7741/i.test(lastBody) || (href || '').startsWith('blob:')) {
        foundLink = true;
        break;
      }
    }
    if (/Your PDF is ready/i.test(lastBody) && /custom-powerpoint-qa7741/i.test(lastBody)) { foundLink = true; break; }
    if (Date.now() - lastNote > 20000) {
      lastNote = Date.now();
      t.note(`polling: err=${err.slice(0,120)} body=${lastBody.replace(/\s+/g,' ').slice(0,300)}`);
    }
    await page.waitForTimeout(1500);
  }
  t.note(`poll done foundLink=${foundLink} pollError=${pollError.slice(0,300)} bodyAroundDownload=${(lastBody.match(/.{0,60}Download PDF.{0,120}/s)?.[0] || '').replace(/\n/g,' | ')}`);
  t.assert(!pollError, `no tool error after Convert${pollError ? ': ' + pollError.slice(0,300) : ''}`);
  t.assert(foundLink, 'Download PDF link for custom-powerpoint-qa7741.pdf appeared (polled, not placeholder)');

  if (!foundLink) {
    const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
    t.note(`final settled kind=${settled.kind} output=${(settled.output||'').slice(0,300)}`);
    const errNow = pollError || (await t.errorText().catch(() => ''));
    if (/conversion engine failed|engine.*failed to load/i.test(errNow || '')) {
      t.blocked(`LibreOffice WASM engine failed to load headless: ${errNow.slice(0,200)}`);
    }
    return;
  }

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no tool error visible after conversion${finalErr ? ': ' + finalErr : ''}`);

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

    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'powerpoint-to-pdf', pdfDl.name);
    t.assert(fs.existsSync(dest) && fs.readFileSync(dest).length > 0, `saved PDF exists at ${dest}`);
    if (fs.existsSync(dest)) {
      t.assert(fs.readFileSync(dest).subarray(0,4).toString() === '%PDF', 'PDF file starts with %PDF header');
      const { text, via, pages } = await extractPdfText(dest, t);
      t.note(`extracted via ${via} pages=${pages}: ${text.replace(/\s+/g,' ').slice(0,600)}`);
      t.assert(text.trim().length > 0, `extracted PDF text non-empty via ${via}`);
      t.assert(text.includes('Harbor7741'), 'PDF text contains custom title token Harbor7741');
      t.assert(text.includes('Quokka7741'), 'PDF text contains custom point token Quokka7741');
      t.assert(text.includes('Harbor90210'), 'PDF text contains custom point token Harbor90210');
      t.assert(/Quarterly Review/i.test(text), 'PDF text contains "Quarterly Review"');
      t.assert(/Roadmap7741/i.test(text), 'PDF text contains slide2 token Roadmap7741');
    }
  }
}
