import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/csv chart/i.test(h || ''), `heading is CSV Chart (got: ${h})`);

  // Controls: textarea input, type select, valueColumn number, title text
  const taCount = await t.page.locator('textarea[name="input"]').count();
  const selCount = await t.page.locator('select[name="type"]').count();
  const numCount = await t.page.locator('input[name="valueColumn"]').count();
  const titleCount = await t.page.locator('input[name="title"]').count();
  t.assert(taCount > 0, 'input textarea present');
  t.assert(selCount > 0, 'type select present');
  t.assert(numCount > 0, 'valueColumn number input present');
  t.assert(titleCount > 0, 'title text input present');

  // Custom realistic data (distinct from sample Alice/Bob/Carol)
  const csv = [
    'product,units_sold',
    'ZephyrKite,42',
    'BorealLamp,73',
    'MangoChair,58',
    'PinnacleDesk,91',
  ].join('\n');
  const customTitle = 'Zephyr Units Q3 2026';

  await t.fill('input', csv);
  await t.fill('type', 'bar');
  await t.fill('valueColumn', '1');
  await t.fill('title', customTitle);

  // Run the primary action like a customer
  await t.clickButton('CSV Chart');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let combined = '';
  let output = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText();
    const body = await t.page.locator('body').innerText().catch(() => '');
    combined = `${output}\n${body}`;
    if (combined.includes('ZephyrKite') && combined.includes('Zephyr Units')) break;
    // Also surface errors early
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(600);
  }
  t.note(`output preview: ${(output || combined).slice(0, 400)}`);
  const settled = await t.waitSettled(5000).catch(() => null);
  t.note(`waitSettled: ${settled ? settled.kind : 'null'}`);

  t.assert(combined.includes('<svg') || output.includes('<svg'), 'output contains SVG markup');
  t.assert(combined.includes(customTitle), 'output contains custom title Zephyr Units Q3 2026');
  t.assert(combined.includes('ZephyrKite'), 'output contains custom label ZephyrKite');
  t.assert(combined.includes('PinnacleDesk'), 'output contains custom label PinnacleDesk');
  t.assert(combined.includes('units_sold') || combined.includes('4 points'), 'output/meta mentions units_sold or 4 points');

  // Download the SVG and verify file contents/semantics
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download is non-empty');
  t.assert(saved.some((d) => /csv-chart\.svg$/i.test(d.name || '')), 'download filename is csv-chart.svg');

  // Read the downloaded SVG from disk and verify semantics (harness magic reports svg as data)
  try {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'csv-chart', 'csv-chart.svg');
    if (fs.existsSync(dest)) {
      const content = fs.readFileSync(dest, 'utf8');
      t.assert(content.trim().startsWith('<svg'), 'downloaded file starts with <svg');
      t.assert(content.includes(customTitle), 'downloaded SVG contains custom title');
      t.assert(content.includes('ZephyrKite'), 'downloaded SVG contains ZephyrKite label');
      t.assert(content.includes('PinnacleDesk'), 'downloaded SVG contains PinnacleDesk label');
      t.assert(content.includes('<rect'), 'downloaded SVG contains bar rect elements');
      t.assert(content.length > 200, `downloaded SVG substantial (${content.length} chars)`);
    } else {
      t.assert(false, 'downloaded csv-chart.svg file exists on disk to verify');
    }
  } catch (e) {
    t.assert(false, `reading downloaded SVG: ${String(e).slice(0, 200)}`);
  }

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error displayed (got: ${errFinal || 'none'})`);
}
