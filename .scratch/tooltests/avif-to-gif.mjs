import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TOOL_TEST_BASE || 'http://127.0.0.1:4361';

function gifDimensions(buf) {
  if (!buf || buf.length < 10) return null;
  const sig = buf.subarray(0, 6).toString('ascii');
  if (!sig.startsWith('GIF8')) return null;
  return { sig, w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
}

function isAvif(buf) {
  if (!buf || buf.length < 12) return false;
  const box = buf.subarray(4, 8).toString('ascii');
  const brand = buf.subarray(8, 12).toString('ascii');
  return box === 'ftyp' && ['avif', 'avis', 'mif1', 'msf1'].includes(brand);
}

async function pollForDownload(t, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err };
    const hasDl = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { text: (a.textContent || '').trim(), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    if (hasDl) return { kind: 'output', hasDl };
    const out = await t.outputText().catch(() => '');
    if (/ready to download/i.test(out || '')) return { kind: 'output', hasDl, out };
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout' };
}

export default async function run(t) {
  // ---- Phase 1: generate a REAL AVIF input via the png-to-avif tool (no fixture, no faking) ----
  await t.page.goto(`${BASE}/image-tools/png-to-avif/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await t.page.waitForTimeout(800);
  const h1 = (await t.heading()) || '';
  t.note(`png-to-avif heading: ${h1.trim()}`);
  t.assert(/convert png to avif/i.test(h1), `setup: png-to-avif heading present (got: ${h1.trim()})`);

  await t.uploadFirst(['sample2.png']); // 300x220 fixture, distinct from sample.png
  await t.page.waitForTimeout(800);
  // Custom setup resize for the AVIF source: 180x132 (proportional to 300x220)
  try {
    await t.fill('width', '180');
    await t.fill('height', '132');
    await t.fill('quality', '80');
    const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
    t.assert(wVal === '180', `setup: custom AVIF width 180 entered (got ${wVal})`);
  } catch (e) {
    t.note(`setup fill failed: ${String(e).slice(0, 200)}`);
  }

  await t.clickButton(/convert png to avif/i);
  const settled1 = await pollForDownload(t, 60000);
  t.note(`setup settled: ${JSON.stringify(settled1)}`);
  if (settled1.kind === 'error') {
    t.assert(false, `setup png-to-avif error: ${settled1.error}`);
    t.blocked('png-to-avif setup failed to produce AVIF input (browser codec/encoder unavailable)');
    return;
  }
  t.assert(settled1.kind === 'output', 'setup: png-to-avif produced output/download');

  const clicked1 = await t.clickDownloadLink();
  t.assert(clicked1, 'setup: AVIF download link clicked');
  const dl1 = await t.saveDownloads();
  t.note(`setup downloads: ${JSON.stringify(dl1)}`);
  const avifDl = dl1.find((d) => /\.avif$/i.test(d.name || '')) || dl1[0];
  t.assert(!!avifDl && avifDl.bytes > 500, `setup: AVIF download non-empty (${avifDl ? avifDl.bytes : 0} bytes, name=${avifDl ? avifDl.name : 'none'})`);
  if (!avifDl) return;

  const avifPath = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-gif', avifDl.name);
  let avifBuf;
  try {
    avifBuf = fs.readFileSync(avifPath);
  } catch (e) {
    t.assert(false, `setup: saved AVIF readable (${String(e).slice(0, 150)})`);
    return;
  }
  const brand = avifBuf.subarray(8, 12).toString('ascii');
  t.note(`AVIF input: ${avifPath} bytes=${avifBuf.length} ftyp brand=${brand}`);
  t.assert(isAvif(avifBuf), `setup: generated input is real AVIF (ftyp brand=${brand})`);

  // ---- Phase 2: the actual avif-to-gif tool as a customer ----
  await t.goto();
  await t.page.waitForTimeout(800);
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert avif to gif/i.test(h), `heading is "Convert AVIF to GIF" (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'AVIF file picker present');
  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert avif to gif/i.test(convertText || ''), `primary "Convert AVIF to GIF" button present (got: ${(convertText || '').trim()})`);
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);

  // PRIMARY real use case with OWN input: upload the AVIF we just generated ourselves
  await t.uploadFirst([avifPath]);
  await t.page.waitForTimeout(1000);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload body snippet: ${bodyAfterUpload.slice(0, 500)}`);
  t.assert(/avif/i.test(bodyAfterUpload), 'uploaded AVIF file recognised on page (mentions AVIF)');

  // Custom resize: 90x66 (exact half of the 180x132 source AVIF)
  await t.fill('width', '90');
  await t.fill('height', '66');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '90' && hVal === '66', `custom resize entered 90x66 (got ${wVal}x${hVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/convert avif to gif/i);
  const settled = await pollForDownload(t, 60000);
  t.note(`settled: ${JSON.stringify(settled)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'conversion produced output/download (polled for download link, reflecting our input)');

  const outText = await t.outputText().catch(() => '');
  t.note(`outputText: ${(outText || '').slice(0, 300)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'GIF download link clicked');
  const dl = await t.saveDownloads();
  t.note(`all downloads: ${JSON.stringify(dl)}`);
  const gifDl = [...dl].reverse().find((d) => d.magic === 'gif' || /\.gif$/i.test(d.name || ''));
  t.assert(!!gifDl, `GIF download captured via clickDownloadLink+saveDownloads (got ${dl.map((d) => `${d.name}:${d.magic}:${d.bytes}`).join(', ')})`);
  if (!gifDl) return;

  t.assert(gifDl.bytes > 100, `GIF download non-empty (${gifDl.bytes} bytes)`);
  t.assert(gifDl.magic === 'gif', `download magic is gif (got ${gifDl.magic}, name=${gifDl.name})`);
  t.assert(/\.gif$/i.test(gifDl.name || ''), `download filename ends .gif (got ${gifDl.name})`);

  // Semantic check: GIF logical screen dimensions honour our custom 90x66 resize
  const gifPath = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-gif', gifDl.name);
  try {
    const buf = fs.readFileSync(gifPath);
    const dims = gifDimensions(buf);
    t.note(`GIF header: ${JSON.stringify(dims)} bytes=${buf.length}`);
    t.assert(!!dims, 'GIF header parseable (GIF8)');
    if (dims) t.assert(dims.w === 90 && dims.h === 66, `output resized to custom 90x66 (got ${dims.w}x${dims.h})`);
  } catch (e) {
    t.assert(false, `GIF dimension read failed: ${String(e).slice(0, 150)}`);
  }
}
