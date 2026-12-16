import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Split PDF/i.test(heading), `heading mentions Split PDF: ${heading}`);

  const fileInputs = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputs > 0, `file input present (${fileInputs})`);
  const modeCount = await t.page.locator('select[name="mode"]').count();
  const perCount = await t.page.locator('input[name="per"]').count();
  const rangesCount = await t.page.locator('input[name="ranges"]').count();
  t.assert(modeCount > 0, 'Split by (mode) select present');
  t.assert(perCount > 0, 'Pages per file (per) input present');
  t.assert(rangesCount > 0, 'Page ranges (ranges) input present');
  const runCount = await t.page.locator('[data-run]').count();
  t.assert(runCount > 0, `Split PDF primary button present in DOM before upload (data-run=${runCount}; becomes visible/enabled after upload)`);

  // Primary real use case with OWN input: 3-page fixture ALPHA7741 / BRAVO7741 / CHARLIE7741
  await t.uploadFirst(['custom-organize-qa7741.pdf']);
  await t.page.waitForTimeout(1500);

  // Poll until file is recognised (selection/preview reflects our file, not placeholder)
  let body = '';
  for (let i = 0; i < 30; i++) {
    body = await t.page.locator('body').innerText().catch(() => '');
    if (/custom-organize-qa7741\.pdf/.test(body)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`after upload body snippet: ${body.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(/custom-organize-qa7741\.pdf/.test(body), 'uploaded filename shown after upload');

  // Custom realistic action (not default/Try sample): Custom ranges 1; 3 (skip middle page, two separate files)
  await t.fill('mode', 'ranges');
  await t.page.waitForTimeout(400);
  await t.fill('ranges', '1; 3');
  await t.page.waitForTimeout(400);
  const rangesVal = await t.page.locator('input[name="ranges"]').inputValue().catch(() => '');
  t.note(`mode/ranges set: ranges=${rangesVal}`);
  t.assert(rangesVal === '1; 3', `ranges field holds custom input "1; 3" (got "${rangesVal}")`);

  // Poll split preview until it reflects OUR ranges (2 files), not default Every-page output
  let preview = '';
  for (let i = 0; i < 40; i++) {
    preview = await t.page.locator('[data-split-preview]').first().textContent().catch(() => '');
    preview = (preview || '').trim();
    if (/Outputs:\s*2 files/i.test(preview)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`split preview: ${preview}`);
  t.assert(/Outputs:\s*2 files/i.test(preview), `split preview shows Outputs: 2 files for ranges 1; 3 (got "${preview}")`);

  const runEnabled = await t.page.locator('[data-run]').first().isEnabled().catch(() => false);
  t.assert(runEnabled, 'Split PDF button enabled after upload + custom ranges');

  // Run tool the way a customer would
  await t.clickButton(/^Split PDF$/i);

  // Poll for result rows (2 files) instead of trusting waitSettled placeholder
  let resultText = '';
  let linkNames = [];
  for (let i = 0; i < 60; i++) {
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during split: ${err}`); break; }
    linkNames = await t.page.evaluate(() =>
      [...document.querySelectorAll('[data-result-list] a[download]')].map((a) => a.getAttribute('download') || '')
    ).catch(() => []);
    if (linkNames.length >= 2) break;
    await t.page.waitForTimeout(500);
  }
  resultText = await t.page.locator('[data-result-list]').first().innerText().catch(() => '');
  t.note(`result list: ${resultText.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.note(`download filenames: ${JSON.stringify(linkNames)}`);

  const errAfter = await t.errorText().catch(() => '');
  t.assert(!errAfter, `no tool error after split${errAfter ? ': ' + errAfter : ''}`);
  t.assert(linkNames.length >= 2, `result list has >=2 download links (got ${linkNames.length}: ${JSON.stringify(linkNames)})`);
  t.assert(linkNames.some((n) => /part-1\.pdf$/i.test(n)), 'first output named *-part-1.pdf');
  t.assert(linkNames.some((n) => /part-2\.pdf$/i.test(n)), 'second output named *-part-2.pdf');

  // Download each split PDF via its link and capture files
  for (const name of linkNames) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await t.clickDownloadLink(new RegExp(esc, 'i'));
    await t.page.waitForTimeout(600);
  }
  const dl = await t.saveDownloads();
  t.note(`downloads saved: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 2, `download(s) captured via clickDownloadLink+saveDownloads (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 200), `all downloads non-empty >200b (${dl.map((d) => d.bytes).join(',')})`);
    t.assert(dl.every((d) => d.magic === 'pdf'), `all downloads have pdf magic (${dl.map((d) => d.magic).join(',')})`);
  }

  // Semantic verification: part-1 = page1 (ALPHA) only, part-2 = page3 (CHARLIE) only, BRAVO excluded from both
  const dir = path.join(process.cwd(), '.scratch', 'downloads', 'split-pdf');
  const readDl = (suffix) => {
    const hit = dl.find((d) => d.name.toLowerCase().includes(suffix));
    if (!hit) return null;
    const p = path.join(dir, hit.name);
    return { name: hit.name, text: fs.readFileSync(p).toString('latin1') };
  };
  const p1 = readDl('part-1');
  const p2 = readDl('part-2');
  t.assert(!!p1, 'part-1 download file readable on disk');
  t.assert(!!p2, 'part-2 download file readable on disk');
  if (p1) {
    t.note(`part-1 ${p1.name}: ALPHA=${p1.text.includes('ALPHA7741')} BRAVO=${p1.text.includes('BRAVO7741')} CHARLIE=${p1.text.includes('CHARLIE7741')}`);
    t.assert(p1.text.includes('ALPHA7741'), 'part-1 PDF contains page 1 text ALPHA7741');
    t.assert(!p1.text.includes('BRAVO7741'), 'part-1 PDF excludes page 2 text BRAVO7741');
    t.assert(!p1.text.includes('CHARLIE7741'), 'part-1 PDF excludes page 3 text CHARLIE7741');
  }
  if (p2) {
    t.note(`part-2 ${p2.name}: ALPHA=${p2.text.includes('ALPHA7741')} BRAVO=${p2.text.includes('BRAVO7741')} CHARLIE=${p2.text.includes('CHARLIE7741')}`);
    t.assert(p2.text.includes('CHARLIE7741'), 'part-2 PDF contains page 3 text CHARLIE7741');
    t.assert(!p2.text.includes('BRAVO7741'), 'part-2 PDF excludes page 2 text BRAVO7741');
    t.assert(!p2.text.includes('ALPHA7741'), 'part-2 PDF excludes page 1 text ALPHA7741');
  }
}
