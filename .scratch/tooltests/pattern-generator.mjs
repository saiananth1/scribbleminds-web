import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Pattern Generator/i.test(heading), `heading is Pattern Generator: "${heading.trim()}"`);

  // Verify primary controls are present like a customer would see them
  const counts = {};
  for (const sel of ['select[name="pattern"]', 'input[name="color"]', 'input[name="background"]', 'input[name="scale"]', 'input[name="width"]', 'input[name="height"]']) {
    counts[sel] = await t.page.locator(sel).count();
    t.assert(counts[sel] > 0, `control present: ${sel}`);
  }
  const primaryCount = await t.page.getByRole('button', { name: /Pattern Generator/i }).count();
  t.assert(primaryCount > 0, 'primary Pattern Generator button present');

  // Custom realistic input: checks pattern, rose on cream, 800x600, scale 40
  await t.fill('pattern', 'checks');
  await t.fill('scale', '40');
  await t.fill('width', '800');
  await t.fill('height', '600');

  // Colour inputs: set via evaluate (Playwright fill is unreliable on type=color), dispatch events like a picker change
  await t.page.evaluate(() => {
    const setColor = (name, value) => {
      const el = document.querySelector(`input[name="${name}"]`);
      if (!el) return;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    setColor('color', '#e11d48');
    setColor('background', '#fef3c7');
  });

  // Verify field values reflect custom input before running
  const vals = await t.page.evaluate(() => {
    const v = (n) => document.querySelector(`[name="${n}"]`)?.value || '';
    return { pattern: v('pattern'), color: v('color'), background: v('background'), scale: v('scale'), width: v('width'), height: v('height') };
  });
  t.note(`custom values: ${JSON.stringify(vals)}`);
  t.assert(vals.pattern === 'checks', `pattern=checks (got ${vals.pattern})`);
  t.assert(vals.width === '800' && vals.height === '600', `dimensions 800x600 (got ${vals.width}x${vals.height})`);
  t.assert(vals.scale === '40', `scale=40 (got ${vals.scale})`);
  t.assert(vals.color.toLowerCase() === '#e11d48', `color=#e11d48 (got ${vals.color})`);
  t.assert(vals.background.toLowerCase() === '#fef3c7', `background=#fef3c7 (got ${vals.background})`);

  // Run the tool the way a customer would
  await t.clickButton(/Pattern Generator/i);

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder)
  // Meta text lives in [data-wb-meta] (sibling of [data-wb-output] which holds the preview/download)
  let output = '';
  let meta = '';
  let hasDownload = false;
  for (let i = 0; i < 60; i++) {
    const state = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return {
        output: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
        meta: (document.querySelector('[data-wb-meta]')?.textContent || '').trim(),
        dlName: anchors.map((a) => a.getAttribute('download') || a.textContent || '').join(' | '),
        hasDownload: anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        bodyHas800: (document.body?.textContent || '').includes('800 × 600'),
      };
    }).catch(() => ({ output: '', meta: '', dlName: '', hasDownload: false, bodyHas800: false }));
    output = state.output;
    meta = state.meta;
    hasDownload = state.hasDownload;
    const combined = `${meta} ${output} ${state.dlName}`;
    const err = await t.errorText().catch(() => '');
    if (err && i > 4) { t.note(`error seen: ${err}`); break; }
    if ((meta.includes('800') && meta.includes('600')) || (state.bodyHas800 && hasDownload)) break;
    if (combined.includes('background-800x600')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta after run: ${meta.slice(0, 300)} | output: ${output.slice(0, 200)}`);
  t.assert((meta.includes('800') && meta.includes('600')) || /Generated 800/.test(meta), `output meta reflects custom 800x600: "${meta.slice(0, 200)}"`);

  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no tool error (got "${errFinal}")`);

  // Capture download and verify semantically
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  // wait briefly for download event
  for (let i = 0; i < 20 && t.downloads.length === 0; i++) await t.page.waitForTimeout(400);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  if (saved.length > 0) {
    const d = saved[0];
    t.assert(d.bytes > 500, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'png', `download magic png (got ${d.magic})`);
    t.assert(/background-800x600\.png/i.test(d.name), `filename encodes custom size background-800x600.png (got ${d.name})`);

    // Verify PNG IHDR dimensions from actual file bytes
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'pattern-generator', d.name);
      const buf = fs.readFileSync(filePath);
      const sigOk = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      t.assert(sigOk, 'PNG signature bytes valid');
      // IHDR width/height are big-endian uint32 at offsets 16 and 20
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`PNG IHDR ${w}x${h}, file bytes ${buf.length}`);
      t.assert(w === 800 && h === 600, `PNG IHDR dimensions 800x600 (got ${w}x${h})`);
    } catch (e) {
      t.assert(false, `could not read downloaded PNG for IHDR check: ${String(e).slice(0, 200)}`);
    }
  }
}
