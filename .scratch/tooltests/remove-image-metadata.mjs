import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/strip image metadata/i.test(heading), `heading is Strip Image Metadata (EXIF): ${heading}`);

  const hasFile = (await t.page.locator('input[type="file"]').count()) > 0;
  const hasFormat = (await t.page.locator('select[name="format"]').count()) > 0;
  const hasRun = (await t.page.getByRole('button', { name: /strip metadata/i }).count()) > 0;
  const hasSample = (await t.page.getByRole('button', { name: 'Try sample' }).count()) > 0;
  t.assert(hasFile, 'file upload control present');
  t.assert(hasFormat, 'output format select present');
  t.assert(hasRun, 'Strip Metadata primary button present');
  t.assert(hasSample, 'Try sample button present');
  const instructions = await t.page.locator('body').innerText();
  t.assert(/EXIF|GPS/i.test(instructions), 'page explains EXIF/GPS stripping');

  // Custom realistic input: take the photo.jpg fixture and inject an APP1
  // EXIF segment + COM segment with recognisable GPS/camera secrets,
  // as a real camera photo would carry.
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is JPEG (SOI)');
  const secret = 'CUSTOM-GPS-SECRET-51.5074N-0.1278W-X100';
  const commentSecret = 'CUSTOM-COMMENT-SECRET-home-street-221B';
  const exifPayload = Buffer.concat([
    Buffer.from('Exif\0\0II*\0', 'latin1'),
    Buffer.from(secret, 'utf8'),
  ]);
  const app1 = Buffer.alloc(4 + exifPayload.length);
  app1[0] = 0xff; app1[1] = 0xe1;
  app1.writeUInt16BE(exifPayload.length + 2, 2);
  exifPayload.copy(app1, 4);
  const comPayload = Buffer.from(commentSecret, 'utf8');
  const com = Buffer.alloc(4 + comPayload.length);
  com[0] = 0xff; com[1] = 0xfe;
  com.writeUInt16BE(comPayload.length + 2, 2);
  comPayload.copy(com, 4);
  const custom = Buffer.concat([src.subarray(0, 2), app1, com, src.subarray(2)]);
  const customPath = path.join(t.fixtures, 'custom-exif-photo.jpg');
  fs.writeFileSync(customPath, custom);
  t.assert(custom.includes(Buffer.from(secret)), 'custom input JPEG contains injected EXIF/GPS secret (precondition)');
  t.assert(custom.includes(Buffer.from(commentSecret)), 'custom input JPEG contains injected COM secret (precondition)');
  t.note(`custom file: ${customPath} (${custom.length} bytes, source photo.jpg ${src.length} bytes, 320x200)`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(400);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel}`);
  t.assert(/custom-exif-photo\.jpg/.test(fileLabel || ''), 'upload registered custom-exif-photo.jpg in file label');

  // Customer choice beyond defaults: export as PNG.
  await t.fill('format', 'png');
  const fmtValue = await t.page.locator('select[name="format"]').first().inputValue().catch(() => '');
  t.assert(fmtValue === 'png', `output format set to png (value=${fmtValue})`);

  try {
    await t.clickButton(/strip metadata/i);
  } catch (e) {
    t.note(`normal Strip click blocked (${String(e).slice(0, 120)}), retrying with force click`);
    await t.page.locator('[data-wb-run]').click({ force: true, timeout: 10000 });
  }
  const settled = await t.waitSettled(30000);
  t.note(`settled kind=${settled.kind}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'tool produced output/download after Strip Metadata');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText();
  t.note(`meta: ${meta} | outputText: ${outputText.slice(0, 200)}`);
  t.assert(/stripped metadata/i.test(meta || ''), `meta reports stripped metadata: ${meta}`);
  t.assert(/320\s*×\s*200|320x200/.test(meta || ''), `meta reports preserved 320x200 dimensions: ${meta}`);

  // Tool live-runs on upload/format-change, so an auto-format (jpg) render
  // may appear before the explicit png run replaces it. Wait for the png link.
  await t.page.getByRole('link', { name: /custom-exif-photo-clean\.png/i }).waitFor({ timeout: 15000 }).catch(() => {});
  await t.page.waitForTimeout(300);

  const previewCount = await t.page.locator('[data-wb-output] img.wb-img-preview').count();
  t.assert(previewCount > 0, 'clean image preview rendered in output');

  const downloadLinkText = await t.page.getByRole('link', { name: /download/i }).first().textContent().catch(() => '');
  t.note(`download link: ${downloadLinkText}`);
  t.assert(/Download .*custom-exif-photo-clean\.png/i.test(downloadLinkText || ''), `download link is custom-exif-photo-clean.png: ${downloadLinkText}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clickable');
  await t.page.waitForTimeout(600);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  const dl = saved[0] || {};
  t.assert(dl.bytes > 0, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/custom-exif-photo-clean\.png$/i.test(dl.name || ''), `download filename custom-exif-photo-clean.png (got ${dl.name})`);

  if (dl.name && dl.bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'remove-image-metadata', dl.name);
    const buf = fs.readFileSync(dlPath);
    t.assert(!buf.includes(Buffer.from(secret)), 'clean output does NOT contain injected GPS/EXIF secret');
    t.assert(!buf.includes(Buffer.from('CUSTOM-GPS-SECRET')), 'clean output does NOT contain GPS secret marker');
    t.assert(!buf.includes(Buffer.from(commentSecret)), 'clean output does NOT contain injected COM/home-address secret');
    t.assert(!buf.includes(Buffer.from('Exif')), 'clean output does NOT contain Exif header');
    const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
    const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
    t.assert(w === 320 && h === 200, `PNG IHDR dimensions preserved 320x200 (got ${w}x${h})`);
    t.note(`verified clean PNG ${dl.name}: ${buf.length} bytes, ${w}x${h}, secrets absent`);
  }
}
