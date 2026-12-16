import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const HEADING = 'Custom RTF Check 7741';
const MARKER = 'ZebraQuokka7741';
const CITY = 'Lisbon7741';
const FILENAME = 'custom-rtf-qa7741.rtf';
const PDFFILE = 'custom-rtf-qa7741.pdf';

function makeCustomRtf(filePath) {
  const rtf = `{\\rtf1\\ansi\\deff0
{\\fonttbl{\\f0 Times New Roman;}{\\f1 Arial;}}
{\\colortbl;\\red0\\green0\\blue0;}
\\paperw12240\\paperh15840\\margl1440\\margr1440\\margt1440\\margb1440
\\pard\\qc\\fs32\\b ${HEADING}\\b0\\par
\\pard\\fs24 ${MARKER} summary line for the rtf conversion check.\\par
\\pard\\fs24 Second custom paragraph about ${CITY} travel notes with reference 7741.\\par
\\trowd\\trgaph60\\cellx3000\\cellx6000\\cellx9000
\\pard\\intbl\\fs24\\b Name\\b0\\cell\\pard\\intbl\\fs24\\b City\\b0\\cell\\pard\\intbl\\fs24\\b Estimate\\b0\\cell\\row
\\trowd\\trgaph60\\cellx3000\\cellx6000\\cellx9000
\\pard\\intbl\\fs24 ${MARKER}\\cell\\pard\\intbl\\fs24 ${CITY}\\cell\\pard\\intbl\\fs24 77\\cell\\row
\\pard\\fs24 Final line to close the custom rtf memo.\\par
}`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, rtf);
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/RTF to PDF/i.test(h), `heading mentions RTF to PDF: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(/Choose RTF/i.test(body0), 'Choose RTF control present on load');
  t.assert(/Convert RTF to PDF/i.test(body0), 'primary "Convert RTF to PDF" action present on load');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const chooseCount = await t.page.getByRole('button', { name: /Choose RTF/i }).count().catch(() => 0);
  t.assert(chooseCount > 0, 'Choose RTF button found');

  // PRIMARY custom use case: own realistic RTF generated in-script (not Try sample)
  const rtfPath = path.join(process.cwd(), '.scratch', 'fixtures', FILENAME);
  makeCustomRtf(rtfPath);
  const stat = fs.statSync(rtfPath);
  const head = fs.readFileSync(rtfPath).subarray(0, 6).toString();
  t.note(`generated custom rtf: ${rtfPath} bytes=${stat.size} head=${head}`);
  t.assert(stat.size > 200, `custom .rtf generated non-empty (${stat.size} bytes)`);
  t.assert(head.startsWith('{\\rtf1'), 'custom .rtf starts with {\\rtf1 header');
  t.assert(fs.readFileSync(rtfPath, 'utf8').includes(MARKER), `custom .rtf contains marker ${MARKER}`);

  await t.uploadFirst([rtfPath]);

  let bodyAfterUpload = '';
  let convertEnabled = false;
  for (let i = 0; i < 20; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: /Convert RTF to PDF/i }).first();
    convertEnabled = await btn.isEnabled().catch(() => false);
    if (new RegExp(FILENAME.replace(/\./g, '\\.'), 'i').test(bodyAfterUpload) && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 700)} convertEnabled=${convertEnabled}`);
  t.assert(new RegExp(FILENAME, 'i').test(bodyAfterUpload), 'uploaded custom filename appears in workspace');
  t.assert(convertEnabled, 'Convert RTF to PDF button enabled after upload');

  await t.clickButton(/Convert RTF to PDF/i);
  t.note('clicked Convert RTF to PDF; polling up to 240s for custom Download PDF link (LibreOffice WASM)');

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
      if (/custom-rtf-qa7741/i.test(txt) || /custom-rtf-qa7741/i.test(lastBody)) {
        if (/custom-rtf-qa7741\.pdf/i.test(lastBody) || /custom-rtf-qa7741/i.test(txt)) { foundLink = true; break; }
        if ((href || '').startsWith('blob:') && /custom-rtf-qa7741/i.test(lastBody)) { foundLink = true; break; }
      }
    }
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (/Your PDF is ready/i.test(lastBody) && /custom-rtf-qa7741/i.test(lastBody)) { foundLink = true; break; }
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
  t.assert(foundLink, 'Download PDF link for custom-rtf-qa7741.pdf appeared (polled, not placeholder)');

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
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'rtf-to-pdf', d.name);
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
