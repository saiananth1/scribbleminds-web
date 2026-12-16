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
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(heading.includes('Extract ZIP'), `heading mentions Extract ZIP: "${heading}"`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Choose a \.zip archive/i.test(bodyBefore), 'page shows Choose a .zip archive control');
  const hasFileInput = await t.page.locator('input[type="file"]').count();
  t.assert(hasFileInput > 0, 'file input present');
  const hasExtractBtn = await t.page.getByRole('button', { name: /Extract ZIP/i }).count();
  t.assert(hasExtractBtn > 0, 'Extract ZIP button present');

  // Build OUR OWN realistic customer zip (not Try sample, not just the fixture):
  // a greeting note with a unique marker, a sales CSV, and a real PNG photo.
  const marker = 'ZIPQA-7391-ExtractMeRight';
  const greeting = `Hello from a real customer zip!\nMarker: ${marker}\nSecond line for verification.\n`;
  const csv = 'name,city,score\nPriya,Oslo,97\nMarco,Lisbon,88\n';
  const pngBytes = fs.readFileSync(path.join(t.fixtures, 'sample.png'));
  const zipPath = path.join(t.fixtures, 'customer-qa.zip');
  writeStoredZip(zipPath, [
    { name: 'greeting.txt', data: Buffer.from(greeting) },
    { name: 'report.csv', data: Buffer.from(csv) },
    { name: 'photo.png', data: pngBytes },
  ]);
  t.note(`built custom zip ${zipPath} (${fs.statSync(zipPath).size} bytes, png source ${pngBytes.length} bytes)`);

  await t.uploadFirst([zipPath]);
  await t.page.waitForTimeout(600);

  // Customer clicks the primary action (liveRun=false, so upload alone does not run it)
  await t.clickButton(/Extract ZIP/i);
  // NOTE: harness waitSettled can return early on the placeholder output text,
  // so poll explicitly for the real result: meta + per-file Download links.
  let ready = false;
  for (let i = 0; i < 60; i++) {
    const probe = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
      const status = document.querySelector('[data-wb-status]')?.textContent || '';
      const links = [...document.querySelectorAll('[data-wb-actions] a')].map((a) => a.textContent || '');
      return { meta, status, links };
    }).catch(() => ({ meta: '', status: '', links: [] }));
    if (i % 10 === 0) t.note(`poll${i}: status="${probe.status}" meta="${probe.meta}" links=${JSON.stringify(probe.links)}`);
    if (/Extracted 3 file\(s\)/.test(probe.meta) && probe.links.some((l) => l.includes('greeting.txt'))) { ready = true; break; }
    const pollErr = await t.errorText().catch(() => '');
    if (pollErr) { t.note(`poll error: ${pollErr}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(ready, 'extract produced meta + Download links for greeting.txt (polled result)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  const outText = await t.outputText();
  const metaText = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent || '').catch(() => '');
  t.note(`meta="${metaText}" outText="${outText.slice(0, 300)}"`);
  t.assert(outText.includes('greeting.txt'), 'output table lists greeting.txt');
  t.assert(outText.includes('report.csv'), 'output table lists report.csv');
  t.assert(outText.includes('photo.png'), 'output table lists photo.png');
  t.assert(/Extracted 3 file\(s\)/.test(metaText), 'meta says Extracted 3 file(s)');
  t.assert(metaText.includes('customer-qa.zip'), 'meta names the uploaded archive customer-qa.zip');

  // Download the extracted greeting and verify its exact content semantically
  const clicked1 = await t.clickDownloadLink(/Download greeting\.txt/i);
  t.assert(clicked1, 'Download greeting.txt link clickable');
  let dl = await t.saveDownloads();
  t.note(`downloads after greeting: ${JSON.stringify(dl)}`);
  const greetingDl = dl.find((d) => d.name.includes('greeting'));
  t.assert(!!greetingDl && greetingDl.bytes > 0, 'greeting.txt download captured and non-empty');
  if (greetingDl) {
    const content = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'zip-extract', greetingDl.name), 'utf8');
    t.assert(content.includes(marker), 'downloaded greeting.txt contains our unique marker');
    t.assert(content.includes('Second line for verification.'), 'downloaded greeting.txt contains second line verbatim');
  }

  // Download the CSV and verify a known row survived intact
  await t.clickDownloadLink(/Download report\.csv/i);
  dl = await t.saveDownloads();
  const csvDl = dl.find((d) => d.name.includes('report'));
  t.assert(!!csvDl && csvDl.bytes > 0, 'report.csv download captured and non-empty');
  if (csvDl) {
    const content = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'zip-extract', csvDl.name), 'utf8');
    t.assert(content.includes('Priya,Oslo,97'), 'downloaded report.csv contains Priya,Oslo,97 row');
    t.assert(content.includes('Marco,Lisbon,88'), 'downloaded report.csv contains Marco,Lisbon,88 row');
  }

  // Download the PNG and verify correct magic + byte size vs source
  await t.clickDownloadLink(/Download photo\.png/i);
  dl = await t.saveDownloads();
  const pngDl = dl.find((d) => d.name.includes('photo'));
  t.assert(!!pngDl && pngDl.bytes > 0, 'photo.png download captured and non-empty');
  if (pngDl) {
    t.assert(pngDl.magic === 'png', `photo.png download has PNG magic (got ${pngDl.magic})`);
    t.assert(pngDl.bytes === pngBytes.length, `photo.png download size matches source (${pngDl.bytes} vs ${pngBytes.length})`);
  }
}
