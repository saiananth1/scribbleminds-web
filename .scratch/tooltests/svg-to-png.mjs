import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // Own realistic custom SVG input (not Try sample): 320x180 purple badge with amber star/circle.
  const svgPath = path.join(process.cwd(), '.scratch', 'fixtures', 'qa-star-badge.svg');
  fs.mkdirSync(path.dirname(svgPath), { recursive: true });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#7c3aed"/><circle cx="160" cy="90" r="52" fill="#f59e0b"/><polygon points="160,52 172,80 202,82 178,100 186,130 160,112 134,130 142,100 118,82 148,80" fill="#ffffff"/><text x="160" y="168" font-family="sans-serif" font-size="16" fill="#ffffff" text-anchor="middle">QA Badge</text></svg>';
  fs.writeFileSync(svgPath, svg);
  t.note(`custom svg written: ${svgPath} (${svg.length} bytes, 320x180)`);

  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/SVG.*PNG/i.test(heading), `heading mentions SVG to PNG: "${heading.trim()}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  await t.uploadFirst([svgPath]);
  await t.page.waitForTimeout(500);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText).catch(() => '');
  t.note(`after-upload snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(/qa-star-badge\.svg/i.test(bodyAfterUpload), 'page shows our custom qa-star-badge.svg staged after upload');

  let convertEnabled = false;
  for (let i = 0; i < 40; i++) {
    const btn = t.page.getByRole('button', { name: /Convert SVG to PNG/i }).first();
    if ((await btn.count()) > 0 && (await btn.isEnabled().catch(() => false))) { convertEnabled = true; break; }
    await t.page.waitForTimeout(300);
  }
  t.assert(convertEnabled, 'Convert SVG to PNG button enabled after uploading custom SVG');

  const errAfterUpload = await t.errorText();
  t.assert(!errAfterUpload, `no error after upload (error="${errAfterUpload}")`);

  await t.clickButton(/Convert SVG to PNG/i);

  // Poll until output reflects OUR custom input (qa-star-badge.png / 320x180), not placeholder/default.
  let output = '';
  let downloadInfo = '';
  let downloadVisible = false;
  for (let i = 0; i < 80; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    const info = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')].filter((a) => /download/i.test(a.textContent || ''));
      return anchors.map((a) => `${a.textContent.trim()}|download=${a.getAttribute('download') || ''}|href=${(a.getAttribute('href') || '').slice(0, 40)}`).join(';;');
    }).catch(() => '');
    downloadInfo = info;
    const link = t.page.getByRole('link', { name: /Download/i }).first();
    downloadVisible = (await link.count()) > 0 && (await link.isVisible().catch(() => false));
    if (downloadVisible && (/qa-star-badge\.png/i.test(output) || /qa-star-badge\.png/i.test(info) || /320\s*[x×]\s*180/.test(output))) break;
    const err = await t.errorText();
    if (err) { t.note(`poll error: ${err}`); break; }
  }
  t.note(`output-snippet: ${output.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.note(`download-info: ${downloadInfo.slice(0, 300)}`);
  t.assert(downloadVisible, 'download link visible after conversion of custom SVG');
  const reflectsCustom = /qa-star-badge\.png/i.test(output) || /qa-star-badge\.png/i.test(downloadInfo) || /320\s*[x×]\s*180/.test(output);
  t.assert(reflectsCustom, 'result reflects custom input (qa-star-badge.png and/or 320x180)');
  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error after conversion (error="${errFinal}")`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via harness (${saved.length} file(s))`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/qa-star-badge\.png$/i.test(d.name), `download filename is qa-star-badge.png (got ${d.name})`);
  }

  // Semantic verification: PNG IHDR must be exactly our custom 320x180.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'svg-to-png', 'qa-star-badge.png');
  let ihdrOk = false;
  let dims = '';
  try {
    const buf = fs.readFileSync(dlPath);
    const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const w = isPng ? buf.readUInt32BE(16) : 0;
    const h = isPng ? buf.readUInt32BE(20) : 0;
    dims = `${w}x${h}`;
    ihdrOk = isPng && w === 320 && h === 180;
    t.note(`PNG IHDR: ${dims} bytes=${buf.length}`);
  } catch (e) {
    t.note(`IHDR read failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(ihdrOk, `downloaded PNG IHDR is custom 320x180 (got ${dims})`);
}
