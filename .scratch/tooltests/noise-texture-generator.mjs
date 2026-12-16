export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/noise texture/i.test(heading || ''), `page heading is Noise Texture: ${heading}`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Tile size \(px\)/i.test(bodyText), 'Tile size (px) control present');
  t.assert(/Grain intensity/i.test(bodyText), 'Grain intensity control present');
  t.assert(/Base tint/i.test(bodyText), 'Base tint control present');
  const genCount = await t.page.getByRole('button', { name: /Generate Noise/i }).count();
  t.assert(genCount > 0, 'Generate Noise primary button present');

  // Custom realistic use case (not just Try sample): a 256px film-grain tile,
  // stronger grain, on a warm off-white base suitable as a UI background.
  await t.fill('size', '256');
  await t.fill('intensity', '48');
  // color input: fill via the named control (harness fill handles input[name=...])
  try {
    await t.fill('baseColor', '#f2e8d5');
  } catch (e) {
    t.note(`baseColor fill via harness failed, using locator: ${String(e).slice(0, 200)}`);
    await t.page.locator('input[name="baseColor"]').fill('#f2e8d5');
  }

  const sizeVal = await t.page.locator('input[name="size"]').inputValue();
  const intVal = await t.page.locator('input[name="intensity"]').inputValue();
  const colorVal = await t.page.locator('input[name="baseColor"]').inputValue().catch(() => '');
  t.note(`custom values size=${sizeVal} intensity=${intVal} baseColor=${colorVal}`);
  t.assert(sizeVal === '256', 'custom size 256 entered');
  t.assert(intVal === '48', 'custom intensity 48 entered');
  t.assert(/f2e8d5/i.test(colorVal), `custom base tint entered: ${colorVal}`);

  // Discard any downloads an auto/live run may have produced while filling,
  // so the captured download is the one from the explicit customer click.
  t.downloads.length = 0;

  await t.clickButton(/Generate Noise/i);
  // This tool live-runs on mount/fill, so a stale default 400px download link
  // already exists; waitSettled would return instantly on it. Wait specifically
  // for the custom 256px result link/meta before downloading.
  let customReady = false;
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const metaText = meta ? (meta.textContent || '') : '';
      const link = document.querySelector('a[download="noise-256px.png"]');
      return /Generated 256\s*×\s*256/i.test(metaText) && !!link;
    }, null, { timeout: 20000 });
    customReady = true;
  } catch (e) {
    t.note(`waitForFunction 256 result timed out: ${String(e).slice(0, 200)}`);
  }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${JSON.stringify(settled).slice(0, 500)} customReady=${customReady}`);
  t.assert(customReady, 'custom 256px result (meta + noise-256px.png link) appeared after Generate Noise');
  t.assert(settled.kind !== 'error', `no tool error after Generate Noise (kind=${settled.kind})`);
  if (settled.kind === 'error') return;

  const metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  const output = (settled.output || '') + '\n' + (metaText || '') + '\n' + (await t.page.locator('body').innerText());
  t.assert(/Generated 256\s*×\s*256/i.test(output), 'output meta reports Generated 256 × 256');

  const clicked = await t.clickDownloadLink(/Download noise-256px\.png/i);
  t.note(`clickDownloadLink=${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);

  t.assert(saved.length > 0, 'download captured after Generate Noise');
  const match = saved.find((d) => /noise-256px\.png/i.test(d.name || ''));
  t.assert(!!match, `download filename is noise-256px.png (got ${saved.map((d) => d.name).join(', ')})`);
  if (match) {
    t.assert(match.bytes > 0, `download non-empty (${match.bytes} bytes)`);
    t.assert(match.magic === 'png', `download magic is png (got ${match.magic})`);
  }
  t.assert(saved.every((d) => d.bytes > 0), 'all captured downloads non-empty');
}
