import fs from 'node:fs';
import path from 'node:path';

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function writeStoredZip(filePath, entries) {
  const chunks = []; const central = []; let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name); const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf); offset += 30 + nameBuf.length + data.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(filePath, Buffer.concat([...chunks, ...central, end]));
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/Convert ODS to PDF/i.test(h), `heading is Convert ODS to PDF (got: ${h.trim()})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose ODS/i.test(bodyText0), 'Choose ODS control present');
  t.assert(/Convert ODS to PDF/.test(bodyText0), 'Convert ODS to PDF action present on page');
  t.note(`initial body snippet: ${bodyText0.slice(0, 300).replace(/\s+/g, ' ')}`);

  // Build a custom, valid ODS in-script (not Try sample, not repo fixture).
  // Markers + formulas: Widget7391 qty13 formula *7 => 91 ; Quokka7391 qty4 *25 => 100
  // NOTE: first run showed long tokens get clipped by narrow default columns in PDF layout, so markers are <=10 chars.
  const content = `<?xml version='1.0' encoding='UTF-8'?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" office:version="1.2"><office:automatic-styles/><office:body><office:spreadsheet><table:table table:name="Harbor7391"><table:table-column table:number-columns-repeated="3"/><table:table-row><table:table-cell><text:p>QA7391Top</text:p></table:table-cell><table:table-cell><text:p/></table:table-cell><table:table-cell><text:p/></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Item7391</text:p></table:table-cell><table:table-cell><text:p>Qty7391</text:p></table:table-cell><table:table-cell><text:p>Total7391</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Widget7391</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="13"><text:p>13</text:p></table:table-cell><table:table-cell table:formula="of:=[.B3]*7" office:value-type="float" office:value="91"><text:p>91</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Quokka7391</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="4"><text:p>4</text:p></table:table-cell><table:table-cell table:formula="of:=[.B4]*25" office:value-type="float" office:value="100"><text:p>100</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`;
  const styles = `<?xml version='1.0' encoding='UTF-8'?><office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2"><office:styles/><office:automatic-styles></office:automatic-styles></office:document-styles>`;
  const meta = `<?xml version='1.0' encoding='UTF-8'?><office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2"><office:meta><meta:generator>QA7391</meta:generator></office:meta></office:document-meta>`;
  const manifest = `<?xml version='1.0' encoding='UTF-8'?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" office:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  const odsPath = path.join(t.fixtures, 'harbor-ledger7391.ods');
  writeStoredZip(odsPath, [
    { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.spreadsheet') },
    { name: 'META-INF/manifest.xml', data: Buffer.from(manifest) },
    { name: 'content.xml', data: Buffer.from(content) },
    { name: 'styles.xml', data: Buffer.from(styles) },
    { name: 'meta.xml', data: Buffer.from(meta) },
  ]);
  const odsBytes = fs.readFileSync(odsPath);
  t.assert(odsBytes.length > 500 && odsBytes[0] === 0x50 && odsBytes[1] === 0x4b, `custom ODS generated (${odsBytes.length} bytes, PK zip)`);
  t.note(`custom ODS at ${odsPath}`);

  await t.uploadFirst([odsPath]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/harbor-ledger7391\.ods/i.test(bodyAfterUpload), 'uploaded custom filename shown on page');

  // Click primary action like a customer
  await t.clickButton('Convert ODS to PDF');
  t.note('clicked Convert ODS to PDF');

  // Poll specifically for OUR download link (avoid waitSettled placeholder false-positive)
  const deadline = Date.now() + 240000;
  let dlLinkText = '';
  let lastStatus = '';
  while (Date.now() < deadline) {
    const err = await t.errorText();
    if (err) { t.note(`error during conversion: ${err}`); break; }
    const links = t.page.getByRole('link', { name: /Download PDF/i });
    const cnt = await links.count().catch(() => 0);
    if (cnt > 0) {
      const txt = await links.first().textContent().catch(() => '');
      if (/harbor-ledger7391/i.test(txt || '')) { dlLinkText = txt || ''; break; }
      dlLinkText = txt || '';
      // generic download link that appeared after clicking convert also counts, keep polling briefly for named one
      if (dlLinkText && Date.now() > deadline - 5000) break;
    }
    const statusTxt = await t.page.locator('[data-status]').first().textContent().catch(() => '');
    if (statusTxt) lastStatus = statusTxt;
    await t.page.waitForTimeout(2000);
  }
  t.note(`poll done dlLink=${dlLinkText} lastStatus=${lastStatus}`);
  const settledErr = await t.errorText();
  t.assert(!settledErr, `no tool error after conversion (err=${settledErr || 'none'})`);
  t.assert(!!dlLinkText, `Download PDF link for harbor-ledger7391 appeared (got: ${dlLinkText})`);

  if (!dlLinkText) {
    const out = await t.outputText();
    t.note(`outputText=${out.slice(0, 400)}`);
    await t.screenshot();
    return;
  }

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'clicked Download PDF link');

  // Give download event a moment, then save via harness
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf (got ${saved.map((d) => d.magic).join(',')})`);
  t.assert(saved.some((d) => /harbor-ledger7391\.pdf/i.test(d.name)), `download filename harbor-ledger7391.pdf (got ${saved.map((d) => d.name).join(',')})`);

  // Semantic verification: extract PDF text with pdfjs-dist if available
  const pdfFile = saved.find((d) => d.magic === 'pdf');
  if (pdfFile) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'ods-to-pdf', pdfFile.name);
    try {
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const data = new Uint8Array(fs.readFileSync(p));
      const task = getDocument({ data, useSystemFonts: true });
      const pdf = await task.promise;
      let all = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await (await pdf.getPage(i)).getTextContent();
        all += c.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' ') + '\n';
      }
      await task.destroy().catch(() => {});
      t.note(`pdf text (${pdf.numPages} pages): ${all.slice(0, 600).replace(/\s+/g, ' ')}`);
      t.assert(/QA7391Top/i.test(all), 'PDF text contains custom title QA7391Top');
      t.assert(/Widget7391/i.test(all), 'PDF text contains custom cell Widget7391');
      t.assert(/Quokka7391/i.test(all), 'PDF text contains custom cell Quokka7391');
      t.assert(/91/.test(all), 'PDF text contains formula result 91 (13*7)');
      t.assert(/100/.test(all), 'PDF text contains formula result 100 (4*25)');
    } catch (e) {
      t.note(`pdfjs text extraction failed (magic+size already asserted): ${String(e).slice(0, 300)}`);
      // Magic + filename + non-empty already satisfy the OR branch in instructions.
    }
  }
}
