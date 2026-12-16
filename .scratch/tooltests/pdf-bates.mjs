import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(!!heading && /bates/i.test(heading), `heading mentions Bates: ${heading}`);
  t.assert(/PDF Bates Numbering Stamp/i.test(heading || ''), 'heading is PDF Bates Numbering Stamp');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/.test(bodyText), 'Choose PDF control label visible');
  t.assert(/Bates prefix/.test(bodyText), 'Bates prefix label visible');
  t.assert(/Stamp Bates Numbers/.test(bodyText), 'Stamp Bates Numbers action visible');
  t.assert((await t.page.locator('input[type="file"]').count()) >= 1, 'file input present');
  t.assert((await t.page.locator('input[name="text"]').count()) >= 1, 'Bates prefix text input (name=text) present');

  const initialPrefix = await t.page.locator('input[name="text"]').first().inputValue().catch(() => '');
  t.note(`initial prefix=${initialPrefix}`);
  t.assert(initialPrefix === 'DOC', `default Bates prefix is DOC (got ${initialPrefix})`);

  // PRIMARY real use case: custom legal prefix on our own uploaded fixture (2-page sample.pdf)
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(500);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`fileLabel=${fileLabel}`);
  t.assert(/sample\.pdf/.test(fileLabel || ''), `uploaded sample.pdf shown in file label: ${fileLabel}`);

  await t.fill('text', 'CASE');
  const prefixValue = await t.page.locator('input[name="text"]').first().inputValue().catch(() => '');
  t.assert(prefixValue === 'CASE', `custom Bates prefix set to CASE (got ${prefixValue})`);

  await t.clickButton('Stamp Bates Numbers');

  // waitSettled can return on placeholder, so explicitly wait for the download link + meta
  let downloadLinkVisible = false;
  try {
    await t.page.getByRole('link', { name: /Download sample-bates\.pdf/i }).first().waitFor({ timeout: 20000 });
    downloadLinkVisible = true;
  } catch (e) {
    t.note(`download link wait failed: ${String(e).slice(0, 200)}`);
  }
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled=${settled.kind} downloadLinkVisible=${downloadLinkVisible}`);

  const metaText = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-meta]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  const errorText = await t.errorText().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta=${metaText} error=${errorText} output=${(outputText || '').slice(0, 200)}`);

  t.assert(!errorText, `no tool error shown (error=${errorText})`);
  t.assert(downloadLinkVisible, 'Download sample-bates.pdf link appeared after stamping');
  t.assert(/Stamped 2 page\(s\)/.test(metaText), `meta confirms 2 pages stamped: ${metaText}`);

  const clicked = await t.clickDownloadLink(/Download sample-bates\.pdf/i);
  t.assert(clicked, 'clicked Download sample-bates.pdf link');
  await t.page.waitForTimeout(800);

  const downloads = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(downloads)}`);
  t.assert(downloads.length > 0, 'at least one download captured');
  t.assert(downloads.some((d) => d.name === 'sample-bates.pdf'), `download filename is sample-bates.pdf (got ${downloads.map(d=>d.name).join(',')})`);
  t.assert(downloads.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(downloads.some((d) => d.magic === 'pdf'), `download magic is pdf (got ${downloads.map(d=>d.magic).join(',')})`);

  // Semantic check: the stamped PDF should contain CASE-00001 / CASE-00002 (raw or in an inflated stream)
  let semantic = false;
  let semanticDetail = '';
  try {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-bates', 'sample-bates.pdf');
    const buf = fs.readFileSync(dest);
    const raw = buf.toString('latin1');
    const foundRaw1 = raw.includes('CASE-00001');
    const foundRaw2 = raw.includes('CASE-00002');
    let inflatedText = '';
    const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let m;
    while ((m = streamRe.exec(raw)) !== null) {
      try {
        const chunk = Buffer.from(m[1], 'latin1');
        inflatedText += zlib.inflateSync(chunk).toString('latin1') + '\n';
      } catch {}
      try {
        const chunk2 = Buffer.from(m[1], 'latin1');
        inflatedText += zlib.inflateRawSync(chunk2).toString('latin1') + '\n';
      } catch {}
    }
    const hay = raw + '\n' + inflatedText;
    // pdf-lib encodes drawn text as hex Tj strings e.g. <434153452D3030303031> = CASE-00001
    let decodedHex = '';
    for (const hm of hay.matchAll(/<([0-9A-Fa-f]{4,})>\s*Tj/g)) {
      try { decodedHex += Buffer.from(hm[1], 'hex').toString('latin1') + '\n'; } catch {}
    }
    const fullHay = hay + '\n' + decodedHex;
    const has1 = fullHay.includes('CASE-00001');
    const has2 = fullHay.includes('CASE-00002');
    semantic = has1 && has2;
    semanticDetail = `raw1=${foundRaw1} raw2=${foundRaw2} hay1=${has1} hay2=${has2} decodedHex=${JSON.stringify(decodedHex.trim().split('\n'))} inflatedLen=${inflatedText.length} CASEinHay=${hay.includes('CASE')}`;
    // also confirm original text preserved
    if (hay.includes('Scribbleminds')) semanticDetail += ' originalTextPresent=true';
    else semanticDetail += ' originalTextPresent=false';
  } catch (e) {
    semanticDetail = `read/check failed: ${String(e).slice(0, 300)}`;
  }
  t.note(`semantic: ${semanticDetail}`);
  t.assert(semantic, `downloaded PDF contains CASE-00001 and CASE-00002 stamps (${semanticDetail})`);
}
