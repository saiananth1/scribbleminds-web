import fs from 'node:fs';
import path from 'node:path';

// Build a REAL customer PDF embedding the actual fixture JPEG bytes as a
// DCTDecode/DeviceRGB image XObject (the exact format this tool extracts),
// plus a text sentinel so the input is uniquely ours (not Try sample).
function jpegDims(buf) {
  let marker = 2;
  while (marker + 3 < buf.length && buf[marker] === 0xff) {
    while (buf[marker] === 0xff) marker += 1;
    const type = buf[marker++];
    if (marker + 2 > buf.length || type === 0xda || type === 0xd9) break;
    const len = buf.readUInt16BE(marker);
    if (type >= 0xc0 && type <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(type) && len >= 8) {
      return { height: buf.readUInt16BE(marker + 3), width: buf.readUInt16BE(marker + 5) };
    }
    marker += len;
  }
  return { width: 0, height: 0 };
}

function writeCustomPdf(filePath, jpegBuf, w, h) {
  const text = 'Customer Photo Extract QA 7741 - embedded beach photo';
  const content = `BT /F1 20 Tf 56 760 Td (${text}) Tj ET\nq 480 0 0 300 56 400 cm /Im1 Do Q`;
  const chunks = [];
  const offsets = [0];
  let pos = 0;
  const push = (b) => { const buf = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'); chunks.push(buf); pos += buf.length; };
  push('%PDF-1.4\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 6 0 R >> >> >>',
    null, // 5 content
    null, // 6 image
  ];
  objs.forEach((body, i) => {
    offsets.push(pos);
    if (i === 4) {
      push(`${i + 1} 0 obj\n<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream\nendobj\n`);
    } else if (i === 5) {
      push(`${i + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n`);
      push(jpegBuf);
      push(`\nendstream\nendobj\n`);
    } else {
      push(`${i + 1} 0 obj\n${body}\nendobj\n`);
    }
  });
  const xrefPos = pos;
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  push(xref);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, Buffer.concat(chunks));
}

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/Extract Images from PDF/i.test(heading), `heading is Extract Images from PDF (got: ${heading})`);

  const diag = await t.page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { buttons, text: (document.body.innerText || '').slice(0, 600) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`diag=${JSON.stringify(diag).slice(0, 1400)}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary button is present as "Extract JPEGs" in the workbench button list
  // (accessible-name role lookup can miss it before a file is chosen).
  const hasPrimaryText = diag && Array.isArray(diag.buttons) && diag.buttons.some((b) => /Extract JPEGs/i.test(b));
  t.note(`hasPrimaryText=${hasPrimaryText} buttons=${JSON.stringify(diag && diag.buttons)}`);
  t.assert(hasPrimaryText, 'primary Extract JPEGs button present in workbench buttons');

  // OWN realistic input: fixture photo.jpg embedded as DCTDecode image in a PDF.
  const jpegPath = path.join(process.cwd(), '.scratch', 'fixtures', 'photo.jpg');
  const jpegBuf = fs.readFileSync(jpegPath);
  t.assert(jpegBuf[0] === 0xff && jpegBuf[1] === 0xd8, 'fixture photo.jpg is JPEG (FFD8)');
  const { width, height } = jpegDims(jpegBuf);
  t.note(`source jpeg: ${jpegBuf.length} bytes ${width}x${height}`);
  t.assert(width === 320 && height === 200, `source jpeg dimensions parsed 320x200 (got ${width}x${height})`);

  const customPdf = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-extract-pdf-images-qa-7741.pdf');
  writeCustomPdf(customPdf, jpegBuf, width, height);
  const pdfSize = fs.statSync(customPdf).size;
  t.note(`custom pdf: ${customPdf} (${pdfSize} bytes)`);
  t.assert(pdfSize > jpegBuf.length, 'custom PDF created larger than embedded JPEG');

  await t.uploadFirst([customPdf]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${bodyAfterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/custom-extract-pdf-images-qa-7741\.pdf/i.test(bodyAfterUpload), 'uploaded custom PDF filename shown in workbench');

  // Run the way a customer would.
  let clicked = false;
  try { await t.clickButton(/Extract JPEGs/i); clicked = true; } catch (e) { t.note(`click Extract JPEGs failed: ${e.message}`); }
  t.assert(clicked, 'primary Extract JPEGs button clicked');

  // Poll until output reflects OUR custom input (image-1 output / download link), not placeholder.
  let output = '', error = '', bodyText = '', hasDownload = false;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    error = await t.errorText().catch(() => '');
    if (error) break;
    output = await t.outputText().catch(() => '');
    bodyText = await t.page.locator('body').innerText().catch(() => '');
    hasDownload = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (/image-1\.jpg/i.test(bodyText) || /image-1\.jpg/i.test(output)) break;
    if (hasDownload && /extract/i.test(bodyText)) break;
    await t.page.waitForTimeout(600);
  }
  t.note(`poll done: error=${JSON.stringify(error)} hasDownload=${hasDownload} outputHead=${output.slice(0, 500)} bodyHasImage1=${/image-1\.jpg/i.test(bodyText)}`);
  t.assert(!error, `no tool error after extraction (error=${error || 'none'})`);
  t.assert(/image-1\.jpg/i.test(bodyText) || /image-1\.jpg/i.test(output) || hasDownload, 'output reflects our custom PDF (image-1.jpg result / download link)');
  t.assert(hasDownload, 'download link present for extracted JPEG');

  const clickedDl = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clickedDl}`);
  let saved = await t.saveDownloads();
  if (!saved.length) {
    const anchors = t.page.locator('a[download], a[href^="blob:"]');
    const cnt = await anchors.count().catch(() => 0);
    t.note(`fallback anchors=${cnt}`);
    if (cnt > 0) { await anchors.first().click().catch(() => {}); await t.page.waitForTimeout(1000); saved = await t.saveDownloads(); }
  }
  t.note(`saved downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length} file(s))`);
  if (saved.length) {
    const d = saved.find((x) => /image-1\.jpg$/i.test(x.name)) || saved[0];
    t.assert(d.bytes > 0, `download non-empty bytes=${d.bytes} name=${d.name}`);
    t.assert(/\.jpg$/i.test(d.name), `download is .jpg: ${d.name}`);
    t.assert(/image-1\.jpg$/i.test(d.name), `download is image-1 (from custom PDF): ${d.name}`);
    t.assert(/custom-extract-pdf-images-qa-7741-image-1\.jpg$/i.test(d.name), `download named after custom PDF stem: ${d.name}`);
    t.assert(d.magic === 'jpeg', `download magic is jpeg (got ${d.magic})`);

    // Semantic: downloaded bytes are the original embedded JPEG.
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'extract-pdf-images', d.name);
    if (fs.existsSync(dlPath)) {
      const out = fs.readFileSync(dlPath);
      const sameBytes = out.equals(jpegBuf);
      const dims = jpegDims(out);
      t.note(`downloaded jpeg: ${out.length} bytes dims=${dims.width}x${dims.height} identicalToSource=${sameBytes} head=${out.subarray(0, 4).toString('hex')} tail=${out.subarray(out.length - 2).toString('hex')}`);
      t.assert(out[0] === 0xff && out[1] === 0xd8 && out[out.length - 2] === 0xff && out[out.length - 1] === 0xd9, 'downloaded JPEG has SOI FFD8 and EOI FFD9 markers');
      t.assert(dims.width === 320 && dims.height === 200, `downloaded JPEG dimensions 320x200 (got ${dims.width}x${dims.height})`);
      t.assert(out.length === jpegBuf.length, `downloaded JPEG length equals embedded source (${out.length} vs ${jpegBuf.length})`);
      t.assert(sameBytes, 'downloaded JPEG bytes identical to embedded source photo (lossless raw extraction)');
    } else {
      t.assert(false, `downloaded file readable on disk at ${dlPath}`);
    }
  }
}
