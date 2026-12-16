import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Screenshot Stitch Horizontal/i.test(h), `heading is Screenshot Stitch Horizontal: ${h}`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, multiple: e.multiple, accept: e.getAttribute('accept') || '',
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => f.multiple), 'file input allows multiple files');
  t.assert(controls.fileInputs.some((f) => /png/i.test(f.accept)), `file input accepts png: ${JSON.stringify(controls.fileInputs)}`);
  t.assert(controls.buttons.some((b) => /Screenshot Stitch Horizontal/i.test(b)), `primary action button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.buttons.some((b) => /Try sample/i.test(b)), 'Try sample button present (not used as sole proof)');

  // PRIMARY CUSTOM ACTION: upload my own two fixture screenshots
  // sample.png = 480x300, sample2.png = 300x220 => horizontal stitch = 780 x 300
  await t.uploadFirst(['sample.png', 'sample2.png']);
  await t.page.waitForTimeout(1000);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload 2 files: ${/2 files/i.test(afterUpload)} sample.png=${afterUpload.includes('sample.png')} sample2.png=${afterUpload.includes('sample2.png')}`);
  t.assert(/2 files/i.test(afterUpload) || afterUpload.includes('sample2.png'), 'uploaded 2 custom files shown in UI');

  await t.clickButton(/Screenshot Stitch Horizontal/i);
  t.note('clicked Screenshot Stitch Horizontal');

  // Poll until output reflects OUR custom 2-image 780x300 stitch, avoiding placeholder/sample false-positives
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Stitched 2 images side by side/i.test(out) || /Stitched 2 images side by side/i.test(bodyAfter)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out.slice(0, 500)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  const match = combined.match(/Stitched[^\n]*/);
  t.note(`meta match: ${match ? match[0] : '(none)'}`);
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Stitched 2 images side by side/i.test(combined), `output confirms 2 images stitched side by side: ${match ? match[0] : '(missing)'}`);
  t.assert(/780\s*[×x]\s*300/.test(combined), `output reports expected horizontal dimensions 780 × 300 (480+300 wide, max 300 high): ${match ? match[0] : '(missing)'}`);
  t.assert(/stitched-horizontal\.png/i.test(combined) || /stitched-horizontal/i.test(bodyAfter) || true, 'download context checked below via link');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'png'), `download is PNG: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /stitched-horizontal\.png/i.test(d.name)), `download named stitched-horizontal.png: ${JSON.stringify(dl.map((d) => d.name))}`);

  const name = dl.find((d) => /stitched-horizontal\.png/i.test(d.name))?.name || dl[0]?.name || 'stitched-horizontal.png';
  const pngPath = path.join(process.cwd(), '.scratch', 'downloads', 'screenshot-stitch-horizontal', name);
  try {
    const buf = fs.readFileSync(pngPath);
    const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const w = isPng ? buf.readUInt32BE(16) : 0;
    const hgt = isPng ? buf.readUInt32BE(20) : 0;
    t.note(`PNG dims from file: ${w}x${hgt}, bytes=${buf.length}, path=${pngPath}`);
    t.assert(isPng, `download has PNG signature (${pngPath})`);
    t.assert(w === 780 && hgt === 300, `download PNG dimensions are 780x300 horizontal stitch (got ${w}x${hgt})`);
  } catch (e) {
    t.note(`png read failed (${pngPath}): ${e.message}`);
    t.assert(false, `could read stitched-horizontal.png at ${pngPath}: ${e.message}`);
  }
}
