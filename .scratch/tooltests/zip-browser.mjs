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
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cenSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(filePath, Buffer.concat([...chunks, ...central, end]));
}

export default async function run(t) {
  const MARKER = 'ZIPBROWSER-QA-8427-ExtractMe';
  const letterText = `Dear Scribbleminds QA,\nMarker: ${MARKER}\nThis custom archive was created by the zip-browser test customer.\nSecond line for verification.\n`;
  const ledgerText = 'name,city,score\nPriya,Oslo,97\nMarco,Lisbon,88\nZara,Nairobi,95\n';
  const memoText = `Nested memo ${MARKER} nested folder entry.\n`;

  // Build a custom ZIP distinct from the built-in sample (notes.txt / Alice).
  const zipPath = path.join(t.fixtures, 'custom-zipbrowser-qa.zip');
  writeStoredZip(zipPath, [
    { name: 'customer-letter.txt', data: Buffer.from(letterText) },
    { name: 'ledger-2026.csv', data: Buffer.from(ledgerText) },
    { name: 'nested/memo-zqa.txt', data: Buffer.from(memoText) },
  ]);
  t.note(`custom zip created at ${zipPath} (${fs.statSync(zipPath).size} bytes)`);

  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/ZIP archive/i.test(h || ''), `heading is ZIP archive (got: ${h})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const runBtnCount = await t.page.getByRole('button', { name: /ZIP archive/i }).count();
  t.assert(runBtnCount >= 1, `primary run button ZIP archive present (count=${runBtnCount})`);

  const bodyBefore = (await t.page.locator('body').innerText()).slice(0, 2000);
  t.assert(/Look inside ZIP|Drop file|Choose/i.test(bodyBefore), 'drop/choose .zip control guidance present before upload');

  // Customer primary flow: upload OWN custom zip, then click primary action.
  await t.uploadFirst([zipPath]);
  await t.page.waitForTimeout(500);

  const labelText = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after upload: ${labelText}`);
  t.assert(/custom-zipbrowser-qa\.zip/.test(labelText || ''), `file label shows uploaded custom zip (got: ${labelText})`);

  await t.clickButton(/ZIP archive/i);

  // Poll until output reflects OUR custom entries (waitSettled can false-positive on placeholder).
  let out = '';
  let meta = '';
  let errText = '';
  let sawCustom = false;
  for (let i = 0; i < 60; i++) {
    out = await t.outputText().catch(() => '');
    meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
    errText = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    if (errText) break;
    if (out.includes('customer-letter.txt') && out.includes('ledger-2026.csv') && out.includes('nested/memo-zqa.txt')) {
      sawCustom = true;
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText: ${out.slice(0, 600)}`);
  t.note(`meta: ${meta}`);
  t.note(`error: ${errText}`);

  t.assert(!errText, `no tool error after run (error: ${errText || 'none'})`);
  t.assert(sawCustom, 'output table lists all three custom entries (customer-letter.txt, ledger-2026.csv, nested/memo-zqa.txt)');
  t.assert(!/Enter input or click Try sample/i.test(out), 'output is not placeholder text');
  t.assert(/3 entries/.test(meta || ''), `meta reports 3 entries (got: ${meta})`);
  t.assert(/Stored/.test(out), 'output shows Stored method for custom entries');

  // Verify downloads: extract letter + ledger + nested memo, check exact contents.
  const clicked1 = await t.clickDownloadLink(/customer-letter\.txt/i);
  t.assert(clicked1, 'Download customer-letter.txt link clicked');
  const clicked2 = await t.clickDownloadLink(/ledger-2026\.csv/i);
  t.assert(clicked2, 'Download ledger-2026.csv link clicked');
  const clicked3 = await t.clickDownloadLink(/memo-zqa\.txt/i);
  t.assert(clicked3, 'Download memo-zqa.txt link clicked');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 3, `3 downloads captured (got ${saved.length})`);
  t.assert(saved.every((d) => d.bytes > 0), 'all downloads non-empty');

  const dlDir = path.join(path.dirname(t.fixtures), 'downloads', 'zip-browser');
  const readDl = (name) => {
    const p = path.join(dlDir, name);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };
  const letterDl = readDl('customer-letter.txt');
  const ledgerDl = readDl('ledger-2026.csv');
  const memoDl = readDl('memo-zqa.txt');
  t.note(`letter download: ${JSON.stringify(letterDl.slice(0, 200))}`);
  t.note(`ledger download: ${JSON.stringify(ledgerDl.slice(0, 200))}`);

  t.assert(letterDl.includes(MARKER), 'downloaded customer-letter.txt contains exact custom marker ZIPBROWSER-QA-8427-ExtractMe');
  t.assert(letterDl === letterText, 'downloaded customer-letter.txt bytes exactly match original custom content');
  t.assert(ledgerDl.includes('Priya,Oslo,97') && ledgerDl.includes('Zara,Nairobi,95'), 'downloaded ledger-2026.csv contains Priya/Oslo and Zara/Nairobi rows');
  t.assert(ledgerDl === ledgerText, 'downloaded ledger-2026.csv exactly matches original custom content');
  t.assert(memoDl === memoText, 'downloaded nested memo-zqa.txt exactly matches original nested content');
}
