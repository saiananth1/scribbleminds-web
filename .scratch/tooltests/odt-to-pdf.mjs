import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// --- minimal stored-zip writer (same approach as harness fixtures) ---
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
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
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(d.length, 18); local.writeUInt32LE(d.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, d);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(d.length, 20); cen.writeUInt32LE(d.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + d.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(filePath, Buffer.concat([...chunks, ...central, end]));
}

const HEADING = 'Custom ODT Check 739';
const MARKER = 'ZebraQuokka739';
const CITY = 'Lisbon739';

function makeCustomOdt(filePath) {
  const ns = `xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"`;
  const styles = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-styles ${ns} office:version="1.2"><office:styles/><office:automatic-styles></office:automatic-styles></office:document-styles>`;
  const content = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-content ${ns} office:version="1.2"><office:automatic-styles/><office:body><office:text><text:h text:outline-level="1">${HEADING}</text:h><text:p>${MARKER} summary line for the odt conversion check.</text:p><text:p>Second custom paragraph about ${CITY} travel notes.</text:p><table:table table:name="Cities"><table:table-column table:number-columns-repeated="2"/><table:table-row><table:table-cell><text:p>Name</text:p></table:table-cell><table:table-cell><text:p>City</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>${MARKER}</text:p></table:table-cell><table:table-cell><text:p>${CITY}</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>`;
  const meta = `<?xml version='1.0' encoding='UTF-8'?>\n<office:document-meta ${ns} office:version="1.2"><office:meta><meta:generator>QA Generator</meta:generator><meta:title>${HEADING}</meta:title></office:meta></office:document-meta>`;
  const manifest = `<?xml version='1.0' encoding='UTF-8'?>\n<manifest:manifest ${ns}><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  writeStoredZip(filePath, [
    { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.text') },
    { name: 'styles.xml', data: styles },
    { name: 'content.xml', data: content },
    { name: 'meta.xml', data: meta },
    { name: 'META-INF/manifest.xml', data: manifest },
  ]);
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/ODT to PDF/i.test(h), `heading mentions ODT to PDF: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/Choose ODT/i.test(body0), 'Choose ODT control present on load');
  t.assert(/Convert ODT to PDF/i.test(body0), 'primary "Convert ODT to PDF" action present on load');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const chooseCount = await t.page.getByRole('button', { name: /Choose ODT/i }).count().catch(() => 0);
  t.assert(chooseCount > 0, 'Choose ODT button found');

  // PRIMARY custom use case: own realistic ODT generated in-script (not Try sample)
  const odtPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-odt-qa739.odt');
  fs.mkdirSync(path.dirname(odtPath), { recursive: true });
  makeCustomOdt(odtPath);
  const stat = fs.statSync(odtPath);
  t.note(`generated custom odt: ${odtPath} bytes=${stat.size} head=${fs.readFileSync(odtPath).subarray(0, 4).toString('hex')}`);
  t.assert(stat.size > 500, `custom .odt generated non-empty (${stat.size} bytes)`);
  t.assert(fs.readFileSync(odtPath).subarray(0, 2).toString() === 'PK', 'custom .odt is a zip (PK header)');

  await t.uploadFirst([odtPath]);

  let bodyAfterUpload = '';
  let convertEnabled = false;
  for (let i = 0; i < 20; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: /Convert ODT to PDF/i }).first();
    convertEnabled = await btn.isEnabled().catch(() => false);
    if (/custom-odt-qa739\.odt/i.test(bodyAfterUpload) && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 600)} convertEnabled=${convertEnabled}`);
  t.assert(/custom-odt-qa739\.odt/i.test(bodyAfterUpload), 'uploaded custom filename appears in workspace');
  t.assert(convertEnabled, 'Convert ODT to PDF button enabled after upload');

  await t.clickButton(/Convert ODT to PDF/i);
  t.note('clicked Convert ODT to PDF; polling up to 240s for custom Download PDF link (LibreOffice WASM first run is large)');

  let foundLink = false;
  let lastErr = '';
  let lastBody = '';
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    const link = t.page.getByRole('link', { name: /Download PDF/i }).first();
    const cnt = await link.count().catch(() => 0);
    if (cnt > 0) {
      const txt = await link.first().innerText().catch(() => '');
      const href = await link.first().getAttribute('href').catch(() => '');
      lastBody = await t.page.locator('body').innerText().catch(() => '');
      t.note(`download link candidate text="${txt}" hrefPrefix="${(href || '').slice(0, 30)}"`);
      if (/custom-odt-qa739/i.test(txt) || /custom-odt-qa739/i.test(lastBody) || (href || '').startsWith('blob:')) {
        // Ensure body reflects our file (not placeholder): check success area mentions the pdf name
        if (/custom-odt-qa739\.pdf/i.test(lastBody) || /custom-odt-qa739/i.test(txt)) {
          foundLink = true;
          break;
        }
        if ((href || '').startsWith('blob:') && /custom-odt-qa739/i.test(lastBody)) { foundLink = true; break; }
      }
    }
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (/Your PDF is ready/i.test(lastBody) && /custom-odt-qa739/i.test(lastBody)) { foundLink = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`poll done foundLink=${foundLink} err=${lastErr ? lastErr.slice(0, 300) : ''} bodyAroundDownload=${(lastBody.match(/.{0,60}Download PDF.{0,120}/s)?.[0] || '').replace(/\n/g, ' | ')}`);

  if (lastErr) {
    t.note(`tool error after convert: ${lastErr}`);
    if (/conversion engine failed to load|engine.*failed to load/i.test(lastErr)) {
      t.blocked(`LibreOffice WASM engine failed to load headless: ${lastErr.slice(0, 300)}`);
      return;
    }
  }
  t.assert(!lastErr, `no tool error after Convert${lastErr ? ': ' + lastErr.slice(0, 300) : ''}`);
  t.assert(foundLink, 'Download PDF link for custom-odt-qa739.pdf appeared (polled, not placeholder)');

  if (!foundLink) {
    const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
    t.note(`final settled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
    return;
  }

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.note(`clickDownloadLink returned: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty >1000 bytes (${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'pdf', `download magic is pdf (got ${d.magic}, name=${d.name})`);
    t.assert(/custom-odt-qa739\.pdf$/i.test(d.name), `download filename is custom-odt-qa739.pdf (got ${d.name})`);

    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'odt-to-pdf', d.name);
      const buf = fs.readFileSync(filePath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'PDF file starts with %PDF header');

      // Semantic check 1: pdfjs extraction (repo test uses this for LibreOffice PDFs)
      let pdfText = '';
      let pdfjsOk = false;
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const task = pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true });
        const pdf = await task.promise;
        const pages = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const content = await (await pdf.getPage(i)).getTextContent();
          pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
        }
        pdfText = pages.join('\n');
        pdfjsOk = true;
        try { await task.destroy(); } catch {}
        t.note(`pdfjs extracted pages=${pdf.numPages} text="${pdfText.replace(/\s+/g, ' ').slice(0, 600)}"`);
      } catch (e) {
        t.note(`pdfjs extraction failed: ${e.message}`);
      }

      // Semantic check 2 fallback: inflated streams raw/hex search
      let inflated = '';
      let pos = 0;
      while (true) {
        const sIdx = buf.indexOf('stream', pos);
        if (sIdx < 0) break;
        let start = sIdx + 6;
        if (buf[start] === 13) start++;
        if (buf[start] === 10) start++;
        const eIdx = buf.indexOf('endstream', start);
        if (eIdx < 0) break;
        let rawStream = buf.subarray(start, eIdx);
        while (rawStream.length && (rawStream[rawStream.length - 1] === 10 || rawStream[rawStream.length - 1] === 13)) rawStream = rawStream.subarray(0, rawStream.length - 1);
        try { inflated += zlib.inflateSync(rawStream).toString('latin1') + '\n'; } catch {}
        pos = eIdx + 9;
      }
      const combined = pdfText + '\n' + buf.toString('latin1') + '\n' + inflated;
      const hits = [HEADING, MARKER, CITY].filter((s) => combined.includes(s));
      t.note(`pdf text hits: ${JSON.stringify(hits)} pdfjsOk=${pdfjsOk}`);
      if (pdfjsOk) {
        t.assert(pdfText.includes(MARKER), `PDF text contains custom marker ${MARKER}`);
        t.assert(pdfText.includes(HEADING) || pdfText.includes(CITY), `PDF text contains custom heading/city (${HEADING} / ${CITY})`);
      } else if (hits.length) {
        t.assert(true, `PDF content contains custom marker(s): ${hits.join(', ')}`);
      } else {
        t.assert(false, 'PDF text does not contain custom markers via pdfjs or stream search');
      }
    } catch (e) {
      t.note(`semantic PDF read failed: ${e.message}`);
      t.assert(false, `could not read/verify PDF file: ${e.message}`);
    }
  }
}
