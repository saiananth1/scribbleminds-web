export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/gif/i.test(h || ''), `heading mentions GIF: ${h}`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `image file input present count=${fileCount}`);
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.fill('width', '240');
  await t.fill('delayMs', '200');
  await t.clickButton(/GIF/i);
  await t.page.waitForFunction(() => (document.querySelector('[data-wb-meta]')?.textContent || '').includes('Encoded 3-frame'), null, { timeout: 30000 }).catch(() => {});
  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.assert(/Encoded 3-frame GIF89a \(240 ×/.test(meta || ''), `meta reports 3-frame 240px GIF: ${meta}`);
  const clicked = await t.clickDownloadLink(/animated\.gif/i);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.assert(saved.length > 0 && saved[0].bytes > 500, `gif download captured: ${JSON.stringify(saved)}`);
  if (saved.length) t.assert(saved[0].magic === 'gif', `download magic gif: ${saved[0].magic}`);
}
