export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/solarize/i.test(h), `heading mentions Solarize: ${h.trim()}`);

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const thr = document.querySelector('input[name="threshold"]');
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    return {
      hasFile: !!file,
      accept: file ? file.getAttribute('accept') || '' : '',
      hasThreshold: !!thr,
      thresholdType: thr ? thr.getAttribute('type') : '',
      thresholdValue: thr ? thr.value : '',
      btns,
    };
  });
  t.note(JSON.stringify(controls));
  t.assert(controls.hasFile, 'file input present');
  t.assert(/\.png/.test(controls.accept), `file input accepts png: ${controls.accept}`);
  t.assert(controls.hasThreshold, 'threshold number input present (name=threshold)');
  t.assert(controls.btns.some((b) => /solarize image/i.test(b)), 'primary Solarize Image button present');

  // PRIMARY real use case: upload own fixture and use a CUSTOM threshold (180, not default 128)
  await t.uploadFirst(['sample.png']);
  await t.fill('threshold', '180');
  const thrVal = await t.page.evaluate(() => document.querySelector('input[name="threshold"]')?.value || '');
  t.assert(thrVal === '180', `custom threshold 180 set (got ${thrVal})`);

  // File label should reflect sample.png
  await t.page.waitForTimeout(300);
  const fileLabel = await t.page.evaluate(() => (document.querySelector('[data-wb-file-label]')?.textContent || '').trim());
  t.note(`fileLabel=${fileLabel}`);
  t.assert(/sample\.png/.test(fileLabel), `file label shows sample.png: ${fileLabel}`);

  await t.clickButton('Solarize Image');

  // Poll until output reflects OUR custom input — do not trust waitSettled() placeholder text.
  let settledInfo = null;
  const started = Date.now();
  while (Date.now() - started < 30000) {
    const info = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      const err = document.querySelector('[data-wb-error]');
      const links = [...document.querySelectorAll('a')].filter((a) => /download/i.test(a.textContent || ''));
      const img = out ? out.querySelector('img') : null;
      return {
        meta: meta ? (meta.textContent || '').trim() : '',
        metaHidden: meta ? meta.hidden : true,
        error: err && !err.hidden ? (err.textContent || '').trim() : '',
        outText: out ? (out.textContent || '').trim().slice(0, 200) : '',
        hasImg: !!img,
        imgNatural: img ? `${img.naturalWidth}x${img.naturalHeight}` : '',
        linkTexts: links.map((a) => (a.textContent || '').trim()),
      };
    }).catch(() => null);
    if (info) {
      settledInfo = info;
      if (info.error) break;
      if (info.hasImg && /sample-solarized\.png/.test(info.meta) && info.linkTexts.some((x) => /sample-solarized\.png/.test(x))) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${JSON.stringify(settledInfo)}`);
  t.assert(settledInfo && !settledInfo.error, `no tool error after run (got: ${settledInfo?.error || ''})`);
  t.assert(settledInfo && /sample-solarized\.png/.test(settledInfo.meta || ''), `output meta names sample-solarized.png: ${settledInfo?.meta || ''}`);
  t.assert(settledInfo && /480\s*[×x]\s*300/.test(settledInfo.meta || ''), `output meta reports 480x300: ${settledInfo?.meta || ''}`);
  t.assert(settledInfo && settledInfo.hasImg, 'preview image rendered in output');
  t.assert(settledInfo && settledInfo.imgNatural === '480x300', `preview natural size 480x300 (got ${settledInfo?.imgNatural})`);
  // Ensure placeholder is gone (not a false-positive settle)
  t.assert(settledInfo && !/Enter input or click Try sample/.test(settledInfo.outText || ''), 'placeholder replaced by real output');

  // Semantic pixel check inside the page: draw preview to canvas and sample corners.
  // Source sample.png: gradient (34,81,255) at TL -> (0,169,244) at BR.
  // Solarize threshold=180: channels >=180 become 255-v, others unchanged.
  // Expected TL: (34,81,0)   BR: (0,169,11)
  // Default 128 would give BR G=86, so BR G~169 proves custom threshold 180 was used.
  const pixels = await t.page.evaluate(async () => {
    const img = document.querySelector('[data-wb-output] img');
    if (!img) return null;
    await img.decode().catch(() => {});
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const tl = ctx.getImageData(0, 0, 1, 1).data;
    const br = ctx.getImageData(img.naturalWidth - 1, img.naturalHeight - 1, 1, 1).data;
    // count near-black pixels (white text 255,255,255 -> 0,0,0 after solarize) as extra evidence
    const all = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight).data;
    let black = 0;
    for (let i = 0; i < all.length; i += 4) {
      if (all[i] < 10 && all[i+1] < 10 && all[i+2] < 10) black++;
    }
    return { tl: [tl[0], tl[1], tl[2]], br: [br[0], br[1], br[2]], blackPixels: black, w: img.naturalWidth, h: img.naturalHeight };
  }).catch((e) => { t.note(`pixel eval error ${e}`); return null; });
  t.note(`pixels=${JSON.stringify(pixels)}`);
  t.assert(!!pixels, 'pixel sampling succeeded');
  if (pixels) {
    const close = (a, b, tol) => Math.abs(a - b) <= tol;
    t.assert(close(pixels.tl[0], 34, 4) && close(pixels.tl[1], 81, 4) && pixels.tl[2] <= 4,
      `TL solarized to ~(34,81,0) got ${pixels.tl.join(',')}`);
    t.assert(pixels.br[0] <= 4 && close(pixels.br[1], 169, 6) && close(pixels.br[2], 11, 6),
      `BR solarized with threshold180 to ~(0,169,11) got ${pixels.br.join(',')} (G~169 proves custom 180, not default 128->86)`);
    t.assert(pixels.blackPixels > 100, `white text inverted to black pixels present (count=${pixels.blackPixels})`);
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  // give download event time
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured');
  if (dl.length) {
    t.assert(dl[0].name === 'sample-solarized.png', `download filename sample-solarized.png (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 1000, `download non-empty bytes=${dl[0].bytes}`);
    t.assert(dl[0].magic === 'png', `download magic is png (got ${dl[0].magic})`);
  }
}
