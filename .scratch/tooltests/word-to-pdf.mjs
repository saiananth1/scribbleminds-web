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

const HEADING = 'Custom Word Check 7741';
const MARKER = 'ZebraQuokka7741';
const CITY = 'Lisbon7741';
const FILENAME = 'custom-word-qa7741.docx';
const PDFFILE = 'custom-word-qa7741.pdf';

function makeCustomDocx(filePath) {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`;
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${HEADING}</w:t></w:r></w:p><w:p><w:r><w:t>${MARKER} summary line for the word conversion check.</w:t></w:r></w:p><w:p><w:r><w:t>Second custom paragraph about ${CITY} travel notes with reference 7741.</w:t></w:r></w:p><w:tbl><w:tblPr><w:tblW w:type="auto" w:w="0"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="4320"/><w:gridCol w:w="4320"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="4320"/></w:tcPr><w:p><w:r><w:t>Name</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="4320"/></w:tcPr><w:p><w:r><w:t>City</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="4320"/></w:tcPr><w:p><w:r><w:t>${MARKER}</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="4320"/></w:tcPr><w:p><w:r><w:t>${CITY}</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>Final line to close the custom word memo.</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style></w:styles>`;
  const fontTable = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="Calibri"><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>`;
  const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"><dc:title>${HEADING}</dc:title><dc:creator>QA Customer</dc:creator></cp:coreProperties>`;
  const app = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>QA Generator</Application></Properties>`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  writeStoredZip(filePath, [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/fontTable.xml', data: fontTable },
    { name: 'word/settings.xml', data: settings },
    { name: 'docProps/core.xml', data: core },
    { name: 'docProps/app.xml', data: app },
  ]);
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Word to PDF/i.test(h), `heading mentions Word to PDF: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(/Choose Word/i.test(body0), 'Choose Word control present on load');
  t.assert(/Convert Word to PDF/i.test(body0), 'primary "Convert Word to PDF" action present on load');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const chooseCount = await t.page.getByRole('button', { name: /Choose Word/i }).count().catch(() => 0);
  t.assert(chooseCount > 0, 'Choose Word button found');

  // PRIMARY custom use case: own realistic DOCX generated in-script (not Try sample)
  const docxPath = path.join(process.cwd(), '.scratch', 'fixtures', FILENAME);
  makeCustomDocx(docxPath);
  const stat = fs.statSync(docxPath);
  const raw = fs.readFileSync(docxPath);
  t.note(`generated custom docx: ${docxPath} bytes=${stat.size} head=${raw.subarray(0, 4).toString('hex')}`);
  t.assert(stat.size > 500, `custom .docx generated non-empty (${stat.size} bytes)`);
  t.assert(raw.subarray(0, 2).toString() === 'PK', 'custom .docx is a zip (PK header)');
  t.assert(raw.toString('latin1').includes(MARKER), `custom .docx contains marker ${MARKER}`);
  t.assert(raw.toString('latin1').includes(HEADING), `custom .docx contains heading ${HEADING}`);

  await t.uploadFirst([docxPath]);

  let bodyAfterUpload = '';
  let convertEnabled = false;
  for (let i = 0; i < 20; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: /Convert Word to PDF/i }).first();
    convertEnabled = await btn.isEnabled().catch(() => false);
    if (new RegExp(FILENAME.replace(/\./g, '\\.'), 'i').test(bodyAfterUpload) && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 700)} convertEnabled=${convertEnabled}`);
  t.assert(new RegExp(FILENAME, 'i').test(bodyAfterUpload), 'uploaded custom filename appears in workspace');
  t.assert(convertEnabled, 'Convert Word to PDF button enabled after upload');

  await t.clickButton(/Convert Word to PDF/i);
  t.note('clicked Convert Word to PDF; polling up to 240s for custom Download PDF link (LibreOffice WASM first run is large)');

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
      if (/custom-word-qa7741/i.test(txt) || /custom-word-qa7741/i.test(lastBody)) {
        if (/custom-word-qa7741\.pdf/i.test(lastBody) || /custom-word-qa7741/i.test(txt)) { foundLink = true; break; }
        if ((href || '').startsWith('blob:') && /custom-word-qa7741/i.test(lastBody)) { foundLink = true; break; }
      }
    }
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (/Your PDF is ready/i.test(lastBody) && /custom-word-qa7741/i.test(lastBody)) { foundLink = true; break; }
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
  t.assert(foundLink, 'Download PDF link for custom-word-qa7741.pdf appeared (polled, not placeholder)');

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
    t.assert(new RegExp(PDFFILE + '$', 'i').test(d.name), `download filename is ${PDFFILE} (got ${d.name})`);

    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'word-to-pdf', d.name);
      const buf = fs.readFileSync(filePath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'PDF file starts with %PDF header');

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
        t.note(`pdfjs extracted pages=${pdf.numPages} text="${pdfText.replace(/\s+/g, ' ').slice(0, 800)}"`);
      } catch (e) {
        t.note(`pdfjs extraction failed: ${e.message}`);
      }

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
