import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/image filters/i.test(h), `heading is Image Filters (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const presetInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="preset"]');
    if (!sel) return null;
    return {
      value: sel.value,
      options: [...sel.options].map((o) => o.value),
    };
  });
  t.note(`preset before: ${JSON.stringify(presetInfo)}`);
  t.assert(!!presetInfo, 'preset select present by name="preset"');
  t.assert(
    presetInfo && presetInfo.options.includes('warm') && presetInfo.options.includes('noir'),
    `preset options include warm and noir (got ${presetInfo?.options?.join(',')})`,
  );
  t.assert(presetInfo?.value === 'noir', `preset defaults to noir (got ${presetInfo?.value})`);

  const runBtn = await t.page.getByRole('button', { name: 'Image Filters' }).count();
  t.assert(runBtn >= 1, `primary action button "Image Filters" present (count=${runBtn})`);

  // --- PRIMARY custom customer use case (not Try sample): own photo + non-default preset ---
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  const fileStatus = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  });
  t.note(`file status after upload: ${fileStatus}`);
  // Status text should reflect the chosen file; if wording differs, fall back to input files length.
  const chosenFiles = await t.page.evaluate(() => {
    const inp = document.querySelector('input[type="file"]');
    return inp && inp.files ? inp.files.length : 0;
  });
  t.assert(chosenFiles >= 1 || /photo\.jpg/i.test(fileStatus), `photo.jpg accepted by file input (files=${chosenFiles}, status="${fileStatus}")`);

  await t.fill('preset', 'warm');
  const presetAfter = await t.page.evaluate(() => document.querySelector('select[name="preset"]')?.value || '');
  t.note(`preset after fill: ${presetAfter}`);
  t.assert(presetAfter === 'warm', `preset set to warm (got "${presetAfter}")`);

  await t.clickButton('Image Filters');

  // Poll until output reflects OUR custom input (photo + warm), not placeholder/default.
  let downloadLinkText = '';
  let hasPreviewImg = false;
  let lastOutput = '';
  for (let i = 0; i < 60; i++) {
    const info = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const anchors = [...document.querySelectorAll('a')];
      const dl = anchors.find((a) => /download/i.test(a.textContent || ''));
      return {
        outputText: out ? (out.textContent || '').trim().slice(0, 400) : '',
        downloadText: dl ? (dl.textContent || '').trim() : '',
        hasImg: !!(out && out.querySelector('img')),
        placeholder: !!(out && (out.textContent || '').includes('Enter input or click Try sample')),
      };
    }).catch(() => ({ outputText: '', downloadText: '', hasImg: false, placeholder: true }));
    downloadLinkText = info.downloadText || downloadLinkText;
    hasPreviewImg = info.hasImg;
    lastOutput = info.outputText;
    if (/photo-warm\.png/i.test(info.downloadText) && !info.placeholder) break;
    const err = await t.errorText();
    if (err) { t.note(`error while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`download link: ${downloadLinkText}; previewImg=${hasPreviewImg}; output=${lastOutput.slice(0, 200)}`);
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after run (error="${errText}")`);
  t.assert(/photo-warm\.png/i.test(downloadLinkText), `download link is photo-warm.png reflecting photo.jpg + warm preset (got "${downloadLinkText}")`);
  t.assert(hasPreviewImg, 'output stage shows filtered image preview (<img> in [data-wb-output])');
  t.assert(!/Enter input or click Try sample/.test(lastOutput), 'output is no longer the placeholder');

  // --- Download and verify semantically ---
  const clicked = await t.clickDownloadLink(/photo-warm\.png/i);
  t.assert(clicked, 'clicked Download photo-warm.png link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `at least one download captured (count=${saved.length})`);
  const dl = saved.find((d) => /photo.*warm.*\.png/i.test(d.name || '')) || saved[0];
  t.assert(!!dl, 'a saved download entry exists');
  if (dl) {
    t.assert(/photo-warm\.png$/i.test(dl.name), `download filename is photo-warm.png (got "${dl.name}")`);
    t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
    t.assert(dl.magic === 'png', `download magic is png (got "${dl.magic}")`);

    // Stronger semantic check: PNG IHDR dimensions must match source photo.jpg (320x200 fixture).
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'image-filters', dl.name);
      const buf = fs.readFileSync(dest);
      const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const w = isPngSig ? buf.readUInt32BE(16) : 0;
      const ht = isPngSig ? buf.readUInt32BE(20) : 0;
      t.note(`PNG IHDR: ${w}x${ht}, bytes=${buf.length}`);
      t.assert(isPngSig, 'download has PNG signature bytes');
      t.assert(w === 320 && ht === 200, `PNG dimensions preserved from source photo (expected 320x200, got ${w}x${ht})`);
    } catch (e) {
      t.assert(false, `could not inspect downloaded PNG: ${String(e).slice(0, 200)}`);
    }
  } else {
    t.assert(false, 'no download to verify');
  }
}
