import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const customGif = '/Users/sai/Documents/Scribbleminds/.scratch/fixtures/custom-anim.gif'; // 96x64, 3 frames
  await t.goto();

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/Convert GIF to AVIF/i.test(heading || ''), `heading is Convert GIF to AVIF: ${heading}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present');
  const accept = hasFile ? await t.page.locator('input[type="file"]').first().getAttribute('accept') : '';
  t.note(`accept=${accept}`);
  t.assert(!accept || /gif/i.test(accept), `file input accepts gif: ${accept}`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  t.assert(hasWidth > 0, 'width field present');
  t.assert(hasHeight > 0, 'height field present');
  t.assert(hasQuality > 0, 'quality field present');

  const convertBtn = t.page.getByRole('button', { name: /Convert GIF to AVIF/i }).first();
  // Pre-upload the submit button is disabled/inaccessible-name differs in this build;
  // assert presence via DOM text / data-run selector, then use role locator after upload (verified enabled below).
  let btnPresent = false;
  for (let i = 0; i < 30; i++) {
    btnPresent = await t.page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      return btns.some(b => /Convert GIF to AVIF/i.test(b.textContent || '') || b.hasAttribute('data-run'));
    }).catch(() => false);
    if (btnPresent) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`convert button DOM present=${btnPresent}`);
  t.assert(btnPresent, 'Convert GIF to AVIF button present');

  // Primary real use case with OWN input (not Try sample): upload custom animated GIF
  await t.uploadFirst(customGif);
  // Poll until uploaded filename appears (avoid false settle)
  let uploaded = false;
  for (let i = 0; i < 30; i++) {
    const txt = await t.page.evaluate(() => document.body.innerText || '');
    if (/custom-anim\.gif/i.test(txt)) { uploaded = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(uploaded, 'uploaded custom-anim.gif shown on page');

  // Custom parameter change: half size + quality 80 (default would be 96x64)
  await t.fill('width', '48');
  await t.fill('height', '32');
  await t.fill('quality', '80');
  t.note('filled width=48 height=32 quality=80');

  // Wait until Convert enabled, then click like a customer
  let enabled = false;
  for (let i = 0; i < 20; i++) {
    if (await convertBtn.isEnabled().catch(() => false)) { enabled = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(enabled, 'Convert button enabled after upload');

  await t.clickButton(/Convert GIF to AVIF/i);

  // Poll until output reflects OUR custom input (48x32, custom-anim.avif), not placeholder
  let resultText = '';
  let sawDownload = false;
  let lastError = '';
  for (let i = 0; i < 120; i++) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) break;
    const info = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? (out.textContent || '') : '';
      const body = document.body.innerText || '';
      const dl = [...document.querySelectorAll('a')].find(a => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { outText, body, hasDl: !!dl, dlName: dl ? (dl.getAttribute('download') || dl.textContent || '') : '' };
    });
    resultText = info.outText || info.body;
    sawDownload = info.hasDl;
    const norm = resultText.replace(/\s+/g, ' ');
    const hasName = /custom-anim\.avif/i.test(norm) || /custom-anim\.avif/i.test(info.dlName);
    const hasDims = /48\s*[×x]\s*32/i.test(norm);
    if (hasName && hasDims && sawDownload) break;
    if (hasName && sawDownload && i > 20) {
      // dims might be formatted differently; keep polling a bitmore but record
    }
    await t.page.waitForTimeout(750);
  }

  t.note(`resultText=${(resultText || '').replace(/\s+/g, ' ').slice(0, 400)}`);
  t.note(`sawDownload=${sawDownload} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  const normFinal = (resultText || '').replace(/\s+/g, ' ');
  t.assert(/custom-anim\.avif/i.test(normFinal), 'output text contains custom-anim.avif (reflects my input)');
  t.assert(/48\s*[×x]\s*32/i.test(normFinal), 'output text contains custom dimensions 48 x 32');
  t.assert(sawDownload, 'download link present after conversion');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(1000);

  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  t.assert(saved.some(d => d.bytes > 0), 'download non-empty');
  t.assert(saved.some(d => /\.avif$/i.test(d.name)), `download filename ends .avif: ${saved.map(d=>d.name).join(',')}`);

  // Semantic magic check: AVIF is ISO-BMFF ftypavif - harness magicOf returns 'data' for AVIF, so verify bytes directly
  const avifDl = saved.find(d => /\.avif$/i.test(d.name) && d.bytes > 0) || saved[0];
  if (avifDl && avifDl.name && avifDl.name !== 'unknown') {
    const fp = path.join(process.cwd(), '.scratch', 'downloads', 'gif-to-avif', avifDl.name);
    if (fs.existsSync(fp)) {
      const buf = fs.readFileSync(fp);
      const brand = buf.subarray(4, 12).toString('latin1');
      t.note(`avif bytes=${buf.length} brand=${JSON.stringify(brand)}`);
      t.assert(buf.length > 20, 'avif file >20 bytes');
      t.assert(/ftyp/.test(brand) && /avif/.test(brand), `magic is ftypavif (got ${JSON.stringify(brand)})`);
    } else {
      t.assert(false, `downloaded file not found at ${fp}`);
    }
  }
}
