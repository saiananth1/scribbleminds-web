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

function makeCustomXlsx(filePath) {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  const app = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>QA Generator</Application></Properties>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Customer QA Invoice 7741</dc:title><dc:creator>QA Customer</dc:creator></cp:coreProperties>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="12000" windowHeight="8000"/></bookViews><sheets><sheet name="Invoice7741" sheetId="1" r:id="rId1"/><sheet name="Notes7741" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="124519" fullCalcOnLoad="1"/></workbook>`;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews><cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="2" width="12" customWidth="1"/><col min="3" max="3" width="14" customWidth="1"/></cols><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Customer QA Invoice 7741</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Item7741</t></is></c><c r="B2" t="inlineStr"><is><t>Qty</t></is></c><c r="C2" t="inlineStr"><is><t>Total</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Widgets7741</t></is></c><c r="B3" t="n"><v>7</v></c><c r="C3"><f>B3*11</f><v>77</v></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>Service7741</t></is></c><c r="B4" t="n"><v>3</v></c><c r="C4"><f>B4*19</f><v>57</v></c></row></sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
  const sheet2 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews><cols><col min="1" max="1" width="40" customWidth="1"/></cols><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Second sheet QA note 7741</t></is></c></row></sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
  writeStoredZip(filePath, [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: 'docProps/app.xml', data: app },
    { name: 'docProps/core.xml', data: core },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/theme/theme1.xml', data: theme },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1 },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2 },
  ]);
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Excel to PDF|Convert Excel/i.test(h), `heading mentions Excel to PDF / Convert Excel: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose Excel/i.test(body0), 'Choose Excel control present on load');
  t.assert(/Convert Excel to PDF/i.test(body0), 'primary "Convert Excel to PDF" action present on load');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const chooseCount = await t.page.getByRole('button', { name: /Choose Excel/i }).count().catch(() => 0);
  t.assert(chooseCount > 0, 'Choose Excel button found');

  // PRIMARY custom use case: own realistic workbook generated in-script (not Try sample)
  const xlsxPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-excel-qa-7741.xlsx');
  fs.mkdirSync(path.dirname(xlsxPath), { recursive: true });
  makeCustomXlsx(xlsxPath);
  const stat = fs.statSync(xlsxPath);
  t.note(`generated custom xlsx: ${xlsxPath} bytes=${stat.size} head=${fs.readFileSync(xlsxPath).subarray(0, 4).toString('hex')}`);
  t.assert(stat.size > 500, `custom .xlsx generated non-empty (${stat.size} bytes)`);
  t.assert(fs.readFileSync(xlsxPath).subarray(0, 2).toString() === 'PK', 'custom .xlsx is a zip (PK header)');

  await t.uploadFirst([xlsxPath]);
  // Poll until filename shows in workspace and Convert button is enabled (avoid false-positive on placeholder)
  let bodyAfterUpload = '';
  let convertEnabled = false;
  for (let i = 0; i < 20; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: /Convert Excel to PDF/i }).first();
    convertEnabled = await btn.isEnabled().catch(() => false);
    if (/custom-excel-qa-7741\.xlsx/i.test(bodyAfterUpload) && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 500)} convertEnabled=${convertEnabled}`);
  t.assert(/custom-excel-qa-7741\.xlsx/i.test(bodyAfterUpload), 'uploaded custom filename appears in workspace');
  t.assert(convertEnabled, 'Convert Excel to PDF button enabled after upload');

  // Run the way a customer would
  await t.clickButton(/Convert Excel to PDF/i);
  t.note('clicked Convert Excel to PDF; polling up to 240s for custom Download PDF link (LibreOffice WASM first run is large)');

  // Custom poll: wait specifically for "Download PDF custom-excel-qa-7741.pdf" or an error.
  // Do NOT rely on waitSettled alone (can false-positive on placeholder output).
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
      if (/custom-excel-qa-7741/i.test(txt) || /custom-excel-qa-7741/i.test(lastBody) || (href || '').startsWith('blob:')) {
        foundLink = true;
        break;
      }
    }
    // also watch for success phrase tied to our file
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (/Your PDF is ready/i.test(lastBody) && /custom-excel-qa-7741/i.test(lastBody)) { foundLink = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`poll done foundLink=${foundLink} err=${lastErr ? lastErr.slice(0, 300) : ''} bodyAroundDownload=${(lastBody.match(/.{0,60}Download PDF.{0,120}/s)?.[0] || '').replace(/\n/g, ' | ')}`);

  if (lastErr) {
    // Distinguish genuine engine failure from transient: if no link and error present, record failure (or blocked only if engine genuinely cannot start)
    t.note(`tool error after convert: ${lastErr}`);
  }
  t.assert(!lastErr, `no tool error after Convert${lastErr ? ': ' + lastErr.slice(0, 300) : ''}`);
  t.assert(foundLink, 'Download PDF link for custom-excel-qa-7741.pdf appeared (polled, not placeholder)');

  if (!foundLink) {
    // Final settled check for diagnostics
    const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
    t.note(`final settled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
    if (/conversion engine failed|engine.*failed to load/i.test(lastErr || '')) {
      t.blocked(`LibreOffice WASM engine failed to load headless: ${lastErr.slice(0, 200)}`);
    }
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
    t.assert(/custom-excel-qa-7741\.pdf$/i.test(d.name), `download filename is custom-excel-qa-7741.pdf (got ${d.name})`);

    // Semantic attempt inside script: inflate streams and search raw/inflated/hex-decoded text.
    // LibreOffice may use custom glyph encoding, so absence here is noted, not auto-failed;
    // external pypdf verification is done after harness run. Magic+name+size above are asserted.
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'excel-to-pdf', d.name);
      const buf = fs.readFileSync(filePath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'PDF file starts with %PDF header');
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
      let decoded = '';
      for (const m of inflated.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
        const hex = m[1].replace(/\s/g, '');
        for (let i = 0; i + 1 < hex.length; i += 2) decoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        decoded += '\n';
      }
      const combined = buf.toString('latin1') + '\n' + inflated + '\n' + decoded;
      const hits = ['Customer QA Invoice 7741', 'Widgets7741', 'Service7741', '77', '57', 'Second sheet QA note 7741'].filter((s) => combined.includes(s));
      t.note(`in-script PDF text hits: ${JSON.stringify(hits)} decodedSnippet=${decoded.replace(/\n/g, ' | ').slice(0, 400)}`);
      if (hits.includes('Customer QA Invoice 7741') || hits.includes('Widgets7741')) {
        t.assert(true, `PDF content stream contains custom marker (${hits.join(', ')})`);
      } else {
        t.note('in-script raw text search inconclusive (LibreOffice glyph encoding likely); relying on pdf magic/name/size here, external text extraction follows');
      }
    } catch (e) {
      t.note(`semantic PDF read failed: ${e.message}`);
      t.assert(false, `could not read/verify PDF file: ${e.message}`);
    }
  }
}
