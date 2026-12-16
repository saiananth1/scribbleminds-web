import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/svg/i.test(h || ''), `heading mentions SVG: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  const selectCount = await t.page.locator('select').count();
  t.assert(textareaCount > 0, `SVG textarea present (count=${textareaCount})`);
  t.assert(selectCount > 0, `mode select present (count=${selectCount})`);

  // Custom realistic SVG: comment + indentation that optimize should strip/collapse, distinctive colours/text/path.
  const customSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160">
  <!-- Customer logo badge draft -->
  <rect width="240" height="160" fill="#ff6600"/>
  <circle cx="120" cy="80" r="36" fill="#ffffff"/>
  <path d="M60 120 H180 L120 40 Z" fill="#123456"/>
  <text x="120" y="90" text-anchor="middle" fill="#123456">QAICON</text>
</svg>`;

  await t.fill('input', customSvg);
  // Ensure default optimize mode
  try { await t.fill('mode', 'optimize'); } catch (e) { t.note(`mode optimize set failed (may be default): ${e.message}`); }

  await t.clickButton(/SVG Viewer/);

  // Poll until output reflects OUR custom input (avoid placeholder false-positives)
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    if (out && out.includes('QAICON') && out.includes('#ff6600')) break;
    const err = await t.errorText();
    if (err) { t.note(`error during optimize: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`optimize output (first 400): ${(out || '').slice(0, 400)}`);
  t.assert(out.includes('QAICON'), 'optimize output contains custom text QAICON');
  t.assert(out.includes('#ff6600'), 'optimize output contains custom rect fill #ff6600');
  t.assert(out.includes('M60 120'), 'optimize output contains custom path data M60 120');
  t.assert(out.includes('0 0 240 160'), 'optimize output preserves viewBox 0 0 240 160');
  t.assert(!out.includes('Customer logo badge'), 'optimize output stripped HTML comment text');
  t.assert(!out.includes('<!--'), 'optimize output stripped HTML comment markers');
  const metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`optimize meta: ${metaText}`);
  t.assert(/Optimized \d+ → \d+ chars/.test(metaText || ''), 'optimize meta reports char reduction');

  // Download optimized.svg
  let clicked = false;
  try { clicked = await t.clickDownloadLink(/Download optimized\.svg/i); } catch {}
  if (!clicked) clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link for optimized.svg clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => /optimized\.svg/i.test(d.name)), 'download filename is optimized.svg');

  // Semantic check on downloaded file contents
  let fileContent = '';
  try {
    const candidates = [
      path.join(process.cwd(), '.scratch', 'downloads', 'svg-tools', 'optimized.svg'),
      ...(t.fixtures ? [path.join(path.dirname(t.fixtures), 'downloads', 'svg-tools', 'optimized.svg')] : []),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) { fileContent = fs.readFileSync(c, 'utf8'); t.note(`download file: ${c}`); break; }
    }
  } catch (e) { t.note(`read download failed: ${e.message}`); }
  t.assert(fileContent.trimStart().startsWith('<svg'), 'downloaded file starts with <svg');
  t.assert(fileContent.includes('QAICON'), 'downloaded file contains QAICON');
  t.assert(fileContent.includes('#ff6600'), 'downloaded file contains #ff6600');
  t.assert(!fileContent.includes('Customer logo badge') && !fileContent.includes('<!--'), 'downloaded file comment stripped');

  // Secondary real use: inspect mode on same custom SVG
  try {
    await t.fill('mode', 'inspect');
    await t.clickButton(/SVG Viewer/);
    let out2 = '';
    for (let i = 0; i < 40; i++) {
      out2 = await t.outputText();
      if (out2 && out2.includes('Total bytes')) break;
      await t.page.waitForTimeout(500);
    }
    t.note(`inspect output (first 500): ${(out2 || '').slice(0, 500)}`);
    t.assert(out2.includes('Total bytes'), 'inspect output shows Total bytes row');
    t.assert(out2.includes('0 0 240 160'), 'inspect output shows viewBox 0 0 240 160');
    const meta2 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    t.note(`inspect meta: ${meta2}`);
    t.assert(/1 path\(s\), 1 circle\(s\), 1 rect\(s\)/.test(meta2 || ''), 'inspect meta counts 1 path/1 circle/1 rect');
    t.assert(out2.includes('<path>1') && out2.includes('<circle>1') && out2.includes('<rect>1'), 'inspect table counts 1/1/1');
  } catch (e) {
    t.note(`inspect mode check skipped/failed: ${e.message}`);
    t.assert(false, `inspect mode failed: ${e.message}`);
  }
}
