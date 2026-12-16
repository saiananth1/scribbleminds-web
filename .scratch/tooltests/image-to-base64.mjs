import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()).trim();
  t.assert(/image to base64/i.test(heading), `heading is Image to Base64 Data URI: "${heading}"`);
  t.note(`heading=${heading}`);

  // Controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const encodeBtn = t.page.getByRole('button', { name: /encode image/i });
  const btnCount = await encodeBtn.count();
  t.assert(btnCount > 0, `Encode Image button present (count=${btnCount})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/choose image/i.test(bodyText), 'Choose image label visible');

  // Custom realistic input: upload our own fixture photo.jpg (not Try sample)
  const fixturePath = path.join(t.fixtures, 'photo.jpg');
  const buf = fs.readFileSync(fixturePath);
  const expectedB64 = buf.toString('base64');
  const expectedPrefix = 'data:image/jpeg;base64,';
  const probe = expectedB64.slice(0, 120);
  t.note(`fixture photo.jpg bytes=${buf.length} b64len=${expectedB64.length} probe=${probe.slice(0, 40)}`);
  t.assert(buf.length > 1000, `fixture photo.jpg is a real jpeg (>1k, ${buf.length} bytes)`);
  t.assert(buf[0] === 0xff && buf[1] === 0xd8, 'fixture has JPEG magic FF D8');

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  // Run the way a customer would
  await t.clickButton(/Encode Image/);

  // Poll for output (text may be in [data-wb-output], textarea value, or body)
  let combined = '';
  let settledKind = '';
  for (let i = 0; i < 40; i++) {
    const settled = await t.waitSettled(2000).catch(() => ({ kind: 'x' }));
    settledKind = settled.kind || '';
    combined = await t.page.evaluate(() => {
      const parts = [];
      const out = document.querySelector('[data-wb-output]');
      if (out) {
        parts.push(out.textContent || '');
        parts.push(out.value || '');
        parts.push(out.innerText || '');
      }
      document.querySelectorAll('textarea').forEach((el) => parts.push(el.value || '', el.textContent || ''));
      parts.push(document.body.innerText || '');
      return parts.join('\n');
    }).catch(() => '');
    if (combined.includes(probe) || combined.includes(expectedPrefix)) break;
    if (settledKind === 'error') break;
  }
  t.note(`settled=${settledKind} combinedLen=${combined.length} hasPrefix=${combined.includes(expectedPrefix)} hasProbe=${combined.includes(probe)}`);

  const err = await t.errorText().catch(() => '');
  if (err) t.note(`errorText=${err}`);

  t.assert(combined.includes(expectedPrefix), 'output contains data:image/jpeg;base64, prefix');
  t.assert(combined.includes(probe), 'output contains expected base64 payload prefix (first 120 chars of photo.jpg b64)');
  // Stronger: full base64 should be present for this small file, and HTML snippet
  t.assert(combined.includes(expectedB64), 'output contains FULL expected base64 of photo.jpg');
  t.assert(combined.includes('<img src="data:image/jpeg;base64,'), 'output contains ready-to-paste <img> snippet with data URI');
  t.assert((await t.errorText().catch(() => '')) === '' || combined.includes(probe), 'no blocking error when output present');

  // Also try download path if any (text tools may have none) — not required if text verified
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`downloadLinkClicked=${dlClicked}`);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }

  await t.screenshot().catch(() => {});
}
