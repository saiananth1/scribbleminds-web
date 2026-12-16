import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const HEADING = 'Custom Zip PDF Check 7741';
const MARKER = 'ZebraQuokkaZip7741';
const CITY = 'Porto7741';
const RTF_NAME = 'custom-zip-qa7741.rtf';
const PDF_NAME = 'custom-zip-qa7741.pdf';
const ZIP_NAME = 'custom-zip-docs-7741.zip';

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; table[n] = c; }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function writeStoredZip(filePath, entries) {
  const chunks = []; const central = []; let offset = 0;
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

function makeCustomRtf() {
  return `{\\rtf1\\ansi\\deff0
{\\fonttbl{\\f0 Times New Roman;}{\\f1 Arial;}}
{\\colortbl;\\red0\\green0\\blue0;}
\\paperw12240\\paperh15840\\margl1440\\margr1440\\margt1440\\margb1440
\\pard\\qc\\fs32\\b ${HEADING}\\b0\\par
\\pard\\fs24 ${MARKER} summary line for the zip conversion check.\\par
\\pard\\fs24 Second custom paragraph about ${CITY} travel notes with reference 7741.\\par
\\pard\\fs24 Final line to close the custom zip memo.\\par
}`;
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/ZIP/i.test(h) && /PDF/i.test(h), `heading mentions ZIP to PDF: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(/Choose ZIP/i.test(body0), 'Choose ZIP control present on load');
  t.assert(/Convert ZIP to PDFs/i.test(body0), 'primary "Convert ZIP to PDFs" action present on load');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const chooseCount = await t.page.getByRole('button', { name: /Choose ZIP/i }).count().catch(() => 0);
  t.assert(chooseCount > 0, 'Choose ZIP button found');

  // PRIMARY custom use case: own realistic ZIP generated in-script containing a
  // custom RTF document (proven-valid format) plus an unsupported notes.txt that should be skipped.
  const zipPath = path.join(process.cwd(), '.scratch', 'fixtures', ZIP_NAME);
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  const rtf = makeCustomRtf();
  t.assert(rtf.startsWith('{\\rtf1') && rtf.includes(MARKER), 'generated RTF starts with {\\rtf1 and contains marker');
  writeStoredZip(zipPath, [
    { name: RTF_NAME, data: Buffer.from(rtf) },
    { name: 'readme-notes.txt', data: Buffer.from('This text file inside the zip is not a supported document and should be skipped.\n') },
  ]);
  const stat = fs.statSync(zipPath);
  const magic = fs.readFileSync(zipPath).subarray(0, 2).toString();
  t.note(`generated custom zip: ${zipPath} bytes=${stat.size} magic=${magic}`);
  t.assert(stat.size > 300, `custom .zip generated non-empty (${stat.size} bytes)`);
  t.assert(magic === 'PK', 'custom .zip starts with PK header');

  await t.uploadFirst([zipPath]);

  let bodyAfterUpload = '';
  let convertEnabled = false;
  for (let i = 0; i < 30; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: /Convert ZIP to PDFs/i }).first();
    convertEnabled = await btn.isEnabled().catch(() => false);
    if (new RegExp(ZIP_NAME.replace(/\./g, '\\.'), 'i').test(bodyAfterUpload) && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 700)} convertEnabled=${convertEnabled}`);
  t.assert(new RegExp(ZIP_NAME, 'i').test(bodyAfterUpload), 'uploaded custom zip filename appears in workspace');
  t.assert(convertEnabled, 'Convert ZIP to PDFs button enabled after upload');

  await t.clickButton(/Convert ZIP to PDFs/i);
  t.note('clicked Convert ZIP to PDFs; polling up to 240s for custom Download PDF link (LibreOffice WASM first run is large)');

  let foundLink = false;
  let sawSkipped = false;
  let lastErr = '';
  let lastBody = '';
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    lastErr = await t.errorText().catch(() => '');
    // The skipped-unsupported warning is shown (in the alert/error element the
    // harness reads) *during* processing, before conversion finishes — it is
    // expected behaviour for our readme-notes.txt entry, not a fatal error.
    if (lastErr && !/^Skipped \d+ unsupported file/i.test(lastErr)) break;
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (!sawSkipped && /Skipped 1 unsupported file: readme-notes\.txt/i.test(lastBody)) {
      sawSkipped = true;
      t.note('saw expected skipped-unsupported warning for readme-notes.txt; continuing to poll');
      t.assert(true, 'unsupported readme-notes.txt inside zip is skipped and listed by name');
    }
    const link = t.page.getByRole('link', { name: /Download PDF/i }).first();
    const cnt = await link.count().catch(() => 0);
    if (cnt > 0) {
      const txt = await link.first().innerText().catch(() => '');
      const href = await link.first().getAttribute('href').catch(() => '');
      t.note(`download link candidate text="${txt}" hrefPrefix="${(href || '').slice(0, 30)}"`);
      if (/custom-zip-qa7741\.pdf/i.test(lastBody) || /custom-zip-qa7741/i.test(txt)) { foundLink = true; break; }
      if ((href || '').startsWith('blob:') && /custom-zip-qa7741/i.test(lastBody)) { foundLink = true; break; }
      if ((href || '').startsWith('blob:') && /Your PDFs are ready/i.test(lastBody) && /custom-zip-qa7741/i.test(lastBody)) { foundLink = true; break; }
    }
    if (/Your PDFs are ready/i.test(lastBody) && /custom-zip-qa7741/i.test(lastBody)) { foundLink = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`poll done foundLink=${foundLink} err=${lastErr ? lastErr.slice(0, 300) : ''} bodyAroundDownload=${(lastBody.match(/.{0,60}Download PDF.{0,120}/s)?.[0] || '').replace(/\n/g, ' | ')}`);
  t.note(`final body snippet: ${lastBody.replace(/\s+/g, ' ').slice(0, 800)}`);

  const isSkippedWarning = /^Skipped \d+ unsupported file/i.test(lastErr || '');
  if (lastErr && !isSkippedWarning) {
    t.note(`tool error after convert: ${lastErr}`);
    if (/conversion engine failed to load|engine.*failed to load/i.test(lastErr)) {
      t.blocked(`LibreOffice WASM engine failed to load headless: ${lastErr.slice(0, 300)}`);
      return;
    }
  }
  t.assert(!lastErr || isSkippedWarning, `no fatal tool error after Convert${lastErr && !isSkippedWarning ? ': ' + lastErr.slice(0, 300) : (isSkippedWarning ? ' (only expected skipped-unsupported warning)' : '')}`);
  t.assert(foundLink, 'Download PDF link for custom-zip-qa7741.pdf appeared (polled, not placeholder)');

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
  // Find the PDF download (Download all zip, if present, would be separate)
  const pdfDl = saved.find((d) => d.magic === 'pdf') || saved[0];
  t.assert(!!pdfDl, 'a PDF download captured');
  if (pdfDl) {
    t.assert(pdfDl.bytes > 1000, `download non-empty >1000 bytes (${pdfDl.bytes} bytes, name=${pdfDl.name})`);
    t.assert(pdfDl.magic === 'pdf', `download magic is pdf (got ${pdfDl.magic}, name=${pdfDl.name})`);
    t.assert(/\.pdf$/i.test(pdfDl.name), `download filename ends .pdf (got ${pdfDl.name})`);
    t.note(`pdf download name=${pdfDl.name} bytes=${pdfDl.bytes} magic=${pdfDl.magic}`);

    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'zip-to-pdf', pdfDl.name);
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
