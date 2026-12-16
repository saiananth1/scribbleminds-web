export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(h && /ICO.*WebP/i.test(h), `heading is Convert ICO to WebP: ${h}`);
  t.note(`heading=${h}`);

  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept=${accept}`);
  t.assert(/ico/i.test(accept || ''), `file input accepts ICO: ${accept}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert ICO to WebP/i.test(body0), 'primary action / instructions mention Convert ICO to WebP');

  // Custom realistic input: repo's real 48x24 red-and-transparent ICO fixture (not sample, not faked bytes)
  const ico = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/red-and-transparent.ico';
  await t.uploadFirst(ico);
  await t.page.waitForTimeout(900);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload: ${afterUpload.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/red-and-transparent/i.test(afterUpload), 'uploaded custom ICO filename/preview shown');

  // Custom parameter change: resize to 24x12 and set WebP quality 80
  for (const [name, val] of [['width', '24'], ['height', '12'], ['quality', '80']]) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.note(`field ${name} count=${count}`);
    t.assert(count > 0, `field ${name} present`);
    if (count) await t.fill(name, val);
  }
  await t.page.waitForTimeout(300);

  // Run the way a customer would: click primary action
  let clickedConvert = false;
  try {
    await t.clickButton(/Convert ICO to WebP/i);
    clickedConvert = true;
    t.note('clicked Convert ICO to WebP button');
  } catch (e) {
    t.note(`click Convert failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(clickedConvert, 'primary Convert ICO to WebP button clickable');

  // Poll until output reflects OUR custom input (download link / ready text), not placeholder
  let pollInfo = '';
  let hasDownload = false;
  for (let i = 0; i < 60; i++) {
    const err = await t.errorText().catch(() => '');
    if (err) { pollInfo = `error:${err}`; break; }
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { download: a.getAttribute('download') || '', hrefPrefix: (a.getAttribute('href') || '').slice(0, 20), text: (document.querySelector('[data-wb-output]')?.textContent || '').trim().slice(0, 500), bodyHasReady: /ready to download|Download image/i.test(document.body.innerText || '') } : null;
    }).catch(() => null);
    if (info) {
      pollInfo = JSON.stringify(info);
      const out = await t.outputText().catch(() => '');
      if (info.bodyHasReady || out) { hasDownload = true; break; }
      // download link present even if wording differs
      hasDownload = true;
      break;
    }
    const out = await t.outputText().catch(() => '');
    if (out && /ready|webp|download/i.test(out)) { pollInfo = `output:${out.slice(0, 500)}`; hasDownload = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`poll result: ${pollInfo}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error${err2 ? ': ' + err2 : ''}`);

  const outText = await t.outputText().catch(() => '');
  t.note(`outputText=${outText.slice(0, 500)}`);
  t.assert(hasDownload || /ready|download/i.test(outText), 'conversion produced ready/download output for custom input');

  // Semantic dimension check via the blob behind the download link
  let dims = null;
  try {
    dims = await t.page.evaluate(async () => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      if (!a) return null;
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('blob:')) return { href: href.slice(0, 60), download: a.getAttribute('download') || '' };
      const img = new Image();
      img.src = href;
      await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight, download: a.getAttribute('download') || '' };
    });
  } catch (e) {
    t.note(`dims eval error ${String(e).slice(0, 300)}`);
  }
  t.note(`dims=${JSON.stringify(dims)}`);
  t.assert(dims && dims.w === 24 && dims.h === 12, `output image dimensions are custom 24x12 (got ${JSON.stringify(dims)})`);

  const clickedDl = await t.clickDownloadLink();
  t.assert(clickedDl, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  if (dl.length) {
    t.assert(dl[0].bytes > 0, `download non-empty bytes=${dl[0].bytes}`);
    t.assert(dl[0].magic === 'webp', `download magic is webp (RIFF/WEBP) got ${dl[0].magic}`);
    t.assert(/\.webp$/i.test(dl[0].name), `download filename ends .webp: ${dl[0].name}`);
    t.assert(/red-and-transparent/i.test(dl[0].name), `download filename derived from custom ICO: ${dl[0].name}`);
  }
}
