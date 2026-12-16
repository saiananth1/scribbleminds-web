import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/bulk resize/i.test(h || ''), `heading mentions Bulk Resize: ${h}`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present count=${fileCount}`);
  const body0 = (await t.page.locator('body').innerText()).slice(0, 2000);
  t.note(`initial body snippet: ${body0.replace(/\s+/g,' ').slice(0,500)}`);
  t.assert(/Bulk resize images/i.test(body0), 'primary action / title visible on page');

  // Primary real use case: upload 2 real fixtures (sample.png 480x300, sample2.png 300x220)
  await t.uploadFirst(['sample.png', 'sample2.png']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText();
  t.note(`after upload: ${afterUpload.replace(/\s+/g,' ').slice(0,800)}`);
  t.assert(/2 files/i.test(afterUpload), '2 files listed after upload (UI shows count, not filenames)');
  t.assert(/2 files selected/i.test(afterUpload), '2 files selected confirmation after upload');

  // Custom setting: Percentage 50% (distinctive)
  // Use label-based controls as a customer would
  const modeLoc = t.page.getByLabel('Resize method');
  t.assert(await modeLoc.count() > 0, 'Resize method control present');
  await modeLoc.first().selectOption('scale');
  const scaleLoc = t.page.getByLabel('Scale (%)');
  t.assert(await scaleLoc.count() > 0, 'Scale (%) control present');
  await scaleLoc.first().fill('50');
  const scaleVal = await scaleLoc.first().inputValue().catch(()=>'');
  t.note(`scale value set to ${scaleVal}`);
  t.assert(scaleVal === '50', 'Scale field set to custom 50');

  // Run tool
  await t.clickButton('Bulk resize images');

  // Poll until output reflects OUR custom input (240x150 and 150x110), not placeholder
  let settledText = '';
  let found = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    const err = await t.errorText().catch(()=>'');
    if (err) { t.note(`error during poll: ${err}`); break; }
    const txt = await t.page.locator('body').innerText().catch(()=>'');
    settledText = txt;
    const links = await t.page.getByRole('link', { name: /Download image/i }).count().catch(()=>0);
    // Expect dimension strings or download links with resized names
    if (links >= 2 && (/240\s*[x×]\s*150/i.test(txt) || /sample-resize/i.test(txt))) { found = true; t.note(`poll ok links=${links}`); break; }
    if (i % 10 === 0) t.note(`poll ${i} links=${links} snippet=${txt.replace(/\s+/g,' ').slice(0,400)}`);
  }
  t.note(`settled snippet: ${settledText.replace(/\s+/g,' ').slice(0,1200)}`);
  t.assert(found, 'poll found 2+ Download image links reflecting 50% resize (240x150 / sample-resize)');
  const errFinal = await t.errorText().catch(()=>'');
  t.assert(!errFinal, `no tool error displayed (err=${errFinal||'none'})`);

  // Semantic dimension check in page text
  t.assert(/240\s*[x×]\s*150/i.test(settledText), 'output text shows 240x150 for sample.png at 50%');
  t.assert(/150\s*[x×]\s*110/i.test(settledText), 'output text shows 150x110 for sample2.png at 50%');

  // Download both outputs
  const linkCount = await t.page.getByRole('link', { name: /Download image/i }).count();
  t.note(`download link count=${linkCount}`);
  t.assert(linkCount >= 2, 'at least 2 download links');
  for (let i = 0; i < Math.min(linkCount, 2); i++) {
    const link = t.page.getByRole('link', { name: /Download image/i }).nth(i);
    const name = await link.textContent().catch(()=>`link${i}`);
    t.note(`clicking download ${i}: ${name}`);
    await link.click();
    await t.page.waitForTimeout(1000);
  }
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 2, `captured >=2 downloads got ${saved.length}`);
  t.assert(saved.every(d => d.bytes > 0), 'all downloads non-empty');
  t.assert(saved.every(d => d.magic === 'png'), `all downloads are PNG magic got ${saved.map(d=>d.magic).join(',')}`);

  // Parse PNG IHDR dimensions from saved files
  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'bulk-resize-images');
  const dims = [];
  for (const d of saved) {
    const fp = path.join(dlDir, d.name);
    if (!fs.existsSync(fp)) { t.note(`missing file ${fp}`); continue; }
    const buf = fs.readFileSync(fp);
    if (buf.length > 24 && buf[0]===0x89) {
      const w = buf.readUInt32BE(16), hgt = buf.readUInt32BE(20);
      dims.push(`${w}x${hgt}:${d.name}`);
    }
  }
  t.note(`PNG dims: ${dims.join(' | ')}`);
  t.assert(dims.some(s => s.startsWith('240x150')), 'downloaded PNG has 240x150 dimensions (480x300 @50%)');
  t.assert(dims.some(s => s.startsWith('150x110')), 'downloaded PNG has 150x110 dimensions (300x220 @50%)');
}
