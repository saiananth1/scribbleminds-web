import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  const { page } = t;

  async function bodyText() {
    return page.locator('body').innerText().catch(() => '');
  }

  // (1) Load + heading/controls
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Make PDF Searchable/i.test(heading), `heading is "Make PDF Searchable": "${heading.trim()}"`);

  // Poll briefly for hydration before asserting controls (initial paint
  // can precede the workspace JS that labels the buttons).
  let body0 = '';
  let recogCount = 0;
  for (let i = 0; i < 20; i++) {
    body0 = await bodyText();
    // Action is <button type="submit" data-run>Recognize text</button>;
    // getByRole name lookup is unreliable pre-upload (hidden duplicates),
    // so count the data-run button directly.
    recogCount = await page.locator('button[data-run]').count().catch(() => 0);
    if (/choose pdf/i.test(body0) && recogCount > 0) break;
    await page.waitForTimeout(500);
  }
  t.note(`body0 snippet: ${body0.replace(/\s+/g, ' ').slice(0, 300)} dataRunButtons=${recogCount}`);
  t.assert(/choose pdf/i.test(body0), 'Choose PDF control present (rendered uppercase via CSS)');
  t.assert(/Recognize text/.test(body0), 'Recognize text action present on page');
  t.assert((await page.locator('input[type="file"]').count()) > 0, 'file input present');
  t.assert(recogCount > 0, 'Recognize text (data-run) button present in DOM before upload');

  // (2) Build OUR OWN scanned (image-only, no text layer) PDF in-script.
  // Existing fixtures (sample.pdf) have selectable text, which this tool
  // explicitly keeps as-is / rejects; a real customer use case is a scan.
  // Render distinctive text to a JPEG on a canvas, then embed that JPEG as
  // the sole page image in a minimal valid PDF (DCTDecode image XObject).
  const img = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1200, 800);
    ctx.fillStyle = '#111111';
    ctx.font = '700 84px Arial, sans-serif';
    ctx.fillText('Harbor Invoice 7741', 60, 200);
    ctx.fillText('Quokka Rental 9182', 60, 360);
    ctx.font = '700 64px Arial, sans-serif';
    ctx.fillText('Delivery to Lisbon Office', 60, 520);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.95));
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { b64: btoa(binary), width: 1200, height: 800, bytes: bytes.length };
  });
  t.note(`canvas jpeg: ${img.width}x${img.height} ${img.bytes} bytes`);
  t.assert(img.bytes > 5000, `generated scan JPEG non-empty (${img.bytes} bytes)`);

  const jpeg = Buffer.from(img.b64, 'base64');
  t.assert(jpeg[0] === 0xff && jpeg[1] === 0xd8, 'generated JPEG has FF D8 magic');

  function buildScannedPdf(jpegBuf, w, h) {
    const content = 'q 800 0 0 533 0 0 cm /Im1 Do Q\n';
    const objs = [
      Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
      Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
      Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 533] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>'),
      Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), Buffer.from(content), Buffer.from('endstream')]),
      Buffer.concat([
        Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n`),
        jpegBuf,
        Buffer.from('\nendstream'),
      ]),
    ];
    const chunks = [Buffer.from('%PDF-1.4\n')];
    const offsets = [0];
    let pos = chunks[0].length;
    objs.forEach((body, i) => {
      offsets.push(pos);
      const head = Buffer.from(`${i + 1} 0 obj\n`);
      const tail = Buffer.from('\nendobj\n');
      chunks.push(head, body, tail);
      pos += head.length + body.length + tail.length;
    });
    const xrefPos = pos;
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    chunks.push(Buffer.from(xref));
    return Buffer.concat(chunks);
  }

  const pdfBuf = buildScannedPdf(jpeg, img.width, img.height);
  const fixtureName = 'custom-pdf-ocr-qa7741.pdf';
  const fixturePath = path.join(process.cwd(), '.scratch', 'fixtures', fixtureName);
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  fs.writeFileSync(fixturePath, pdfBuf);
  t.note(`custom scanned pdf: ${fixturePath} ${pdfBuf.length} bytes`);
  t.assert(pdfBuf.length > 5000 && pdfBuf.subarray(0, 4).toString() === '%PDF', 'custom scanned PDF written (%PDF, non-trivial size)');
  t.assert(!pdfBuf.includes(Buffer.from('Harbor')), 'custom PDF has NO text layer (phrase exists only as pixels)');

  // (3) Upload our scanned PDF and run the primary customer action
  await t.uploadFirst([fixturePath]);
  let listText = '';
  for (let i = 0; i < 30; i++) {
    listText = await page.locator('[data-list]').first().innerText().catch(() => '');
    if (!listText) listText = await bodyText();
    if (new RegExp(fixtureName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(listText)) break;
    await page.waitForTimeout(500);
  }
  t.note(`after upload list/body snippet: ${listText.replace(/\s+/g, ' ').slice(0, 250)}`);
  t.assert(listText.includes(fixtureName), `uploaded file ${fixtureName} shown after upload`);

  const recogBtn = page.getByRole('button', { name: /Recognize text/i }).first();
  const recogDisabled = await recogBtn.isDisabled().catch(() => null);
  t.note(`Recognize text disabled after upload: ${recogDisabled}`);
  t.assert(recogDisabled === false, 'Recognize text button enabled after upload');

  await t.clickButton(/Recognize text/i);

  // Poll specifically for OUR result (blob download link), not the
  // placeholder output. OCR worker load + recognition can take a while;
  // the processor itself caps at 120s, so poll up to 170s.
  let hasDownload = false;
  let errText = '';
  const deadline = Date.now() + 170000;
  while (Date.now() < deadline) {
    errText = await t.errorText().catch(() => '');
    if (errText) break;
    const links = page.getByRole('link', { name: /Download PDF/i });
    const c = await links.count().catch(() => 0);
    if (c > 0) {
      const href = await links.first().getAttribute('href').catch(() => '');
      if (href && href.startsWith('blob:')) { hasDownload = true; break; }
    }
    await page.waitForTimeout(1000);
  }
  const bodyAfter = await bodyText();
  t.note(`poll done: hasDownload=${hasDownload} err=${errText} bodyHasReady=${/Your PDF is ready/i.test(bodyAfter)}`);
  t.assert(hasDownload, 'Download PDF blob link appeared after Recognize text (poll for custom input)');
  t.assert(!errText, `no tool error after Recognize text${errText ? ': ' + errText : ''}`);
  if (!hasDownload) {
    // Genuine failure evidence; record and stop asserting success below.
    t.assert(false, `OCR produced no download; error/body: ${errText} | ${bodyAfter.replace(/\s+/g, ' ').slice(0, 400)}`);
    return;
  }

  // (4) Download and verify semantically: magic, name, and the invisible
  // OCR text layer inside the output PDF must contain OUR distinctive words.
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  const out = dl[0];
  t.assert(out.name === 'custom-pdf-ocr-qa7741-searchable.pdf', `download named custom-pdf-ocr-qa7741-searchable.pdf (got ${out.name})`);
  t.assert(out.bytes > 1000, `download non-empty >1000 bytes (${out.bytes}b)`);
  t.assert(out.magic === 'pdf', `download magic is pdf (${out.magic})`);

  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-ocr', out.name);
  const buf = fs.readFileSync(dest);
  t.assert(buf.subarray(0, 4).toString() === '%PDF', 'output PDF header %PDF- present');
  t.assert(buf.length > pdfBuf.length, `output (${buf.length}b) larger than image-only input (${pdfBuf.length}b) — text layer added`);

  // Collect searchable text: raw bytes + every inflated stream.
  let allText = buf.toString('latin1');
  const streamTexts = [];
  for (const m of buf.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    try {
      const inflated = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
      streamTexts.push(inflated);
      allText += '\n' + inflated;
    } catch {}
  }
  t.note(`inflated streams: ${streamTexts.length}; snippet: ${streamTexts.join('\n').replace(/\s+/g, ' ').slice(0, 400)}`);
  // pdf-lib writes shown text as hex strings (<486172626F72...> Tj), so
  // also decode every <hex> Tj string back to ASCII before asserting.
  const hexDecoded = [...allText.matchAll(/<([0-9A-Fa-f\s]{4,})>\s*Tj/g)]
    .map((m) => { try { return Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('latin1'); } catch { return ''; } })
    .join('\n');
  t.note(`hex-decoded OCR lines: ${hexDecoded.replace(/\n/g, ' | ')}`);
  if (hexDecoded) allText += '\n' + hexDecoded;
  t.assert(/Harbor/.test(allText), 'output text layer contains "Harbor" (custom line 1)');
  t.assert(/Invoice/.test(allText), 'output text layer contains "Invoice" (custom line 1)');
  t.assert(/Quokka/.test(allText), 'output text layer contains "Quokka" (custom line 2, distinctive)');
  t.assert(/Lisbon/.test(allText), 'output text layer contains "Lisbon" (custom line 3)');
  t.assert(!/Scribbleminds sample page/.test(allText), 'output text does not contain sample-fixture text (result is from OUR input)');
}
