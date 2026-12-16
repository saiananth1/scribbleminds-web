export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/film grain/i.test(heading || ''), `page heading is Film Grain: ${heading}`);

  const bodyText0 = await t.page.locator('body').innerText();
  t.assert(/amount/i.test(bodyText0), 'Amount control present on page');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file upload input present');
  const btnCount = await t.page.getByRole('button', { name: /film grain/i }).count();
  t.assert(btnCount > 0, 'Film Grain primary button present');

  // Custom realistic use case (not just Try sample): upload our own JPEG photo
  // (320x200 fixture) and apply a strong analog grain amount of 42
  // (default is 18), suitable for a vintage-scanned photo look.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  await t.fill('amount', '42');
  const amountVal = await t.page.locator('input[name="amount"]').inputValue().catch(() => '');
  t.note(`custom amount value: ${amountVal}`);
  t.assert(amountVal === '42', `custom amount 42 entered (got ${amountVal})`);

  // Discard any downloads from upload/auto behaviour so captured download
  // is the one from the explicit customer click.
  t.downloads.length = 0;

  await t.clickButton(/Film Grain/i);

  // Poll until output reflects OUR custom input (photo.jpg -> photo-grain.png
  // at 320x200), not any placeholder/default output.
  let customReady = false;
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const metaText = meta ? (meta.textContent || '') : '';
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? (out.textContent || '') : '';
      const body = document.body ? (document.body.textContent || '') : '';
      const hasLink = [...document.querySelectorAll('a')].some(
        (a) => /photo-grain\.png/i.test(a.textContent || '') || /photo-grain\.png/i.test(a.getAttribute('download') || '')
      );
      return (
        hasLink &&
        (/photo-grain\.png/.test(metaText) || /photo-grain\.png/.test(outText) || /photo-grain\.png/.test(body)) &&
        /320\s*[×x]\s*200/.test(metaText + outText + body)
      );
    }, null, { timeout: 20000 });
    customReady = true;
  } catch (e) {
    t.note(`waitForFunction custom result timed out: ${String(e).slice(0, 300)}`);
  }

  const settled = await t.waitSettled(5000);
  t.note(`settled: ${JSON.stringify(settled).slice(0, 600)} customReady=${customReady}`);
  t.assert(customReady, 'custom photo-grain.png (320 x 200) result appeared after Film Grain click');
  t.assert(settled.kind !== 'error', `no tool error after Film Grain (kind=${settled.kind})`);
  if (settled.kind === 'error') return;

  const metaText = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  const output = (settled.output || '') + '\n' + (metaText || '') + '\n' + (await t.page.locator('body').innerText());
  t.assert(/photo-grain\.png/i.test(output), 'output references photo-grain.png');
  t.assert(/320\s*[×x]\s*200/.test(output), 'output meta reports 320 x 200 dimensions');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.note(`clickDownloadLink=${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);

  t.assert(saved.length > 0, 'download captured after Film Grain');
  const match = saved.find((d) => /photo-grain\.png/i.test(d.name || ''));
  t.assert(!!match, `download filename is photo-grain.png (got ${saved.map((d) => d.name).join(', ')})`);
  if (match) {
    t.assert(match.bytes > 0, `download non-empty (${match.bytes} bytes)`);
    t.assert(match.magic === 'png', `download magic is png (got ${match.magic})`);
    // Grainy PNG of a 320x200 photo should be non-trivial in size.
    t.assert(match.bytes > 1000, `download has substantive grainy PNG content (${match.bytes} bytes)`);
  }
  t.assert(saved.every((d) => d.bytes > 0), 'all captured downloads non-empty');
}
