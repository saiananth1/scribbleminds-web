import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /zip/i.test(h), `heading mentions ZIP: "${h}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const archCount = await t.page.locator('input[name="archiveName"]').count();
  t.note(`archiveName input count=${archCount}`);
  t.assert(archCount > 0, 'archiveName input present');

  const createBtn = t.page.getByRole('button', { name: /Create ZIP/i });
  const btnCount = await createBtn.count();
  t.assert(btnCount > 0, `Create ZIP button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose files to bundle/i.test(bodyText), 'file chooser label "Choose files to bundle" visible');
  t.assert(/Archive filename/i.test(bodyText), 'archive filename label visible');

  // Custom realistic use case: bundle our own three fixtures under a custom archive name.
  await t.uploadFirst(['notes.txt', 'data.csv', 'photo.jpg']);
  await t.page.waitForTimeout(800);

  const fileLens = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el ? el.files.length : 0;
  }).catch(() => 0);
  const fileNames = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el ? Array.from(el.files).map(f => f.name).join(',') : '';
  }).catch(() => '');
  t.note(`uploaded files in input: ${fileNames}`);
  t.assert(fileLens >= 3, `3 files registered in file input (len=${fileLens})`);
  t.assert(fileNames.includes('notes.txt'), `notes.txt in selected files: ${fileNames}`);
  t.assert(fileNames.includes('data.csv'), `data.csv in selected files: ${fileNames}`);
  t.assert(fileNames.includes('photo.jpg'), `photo.jpg in selected files: ${fileNames}`);

  // Fill custom archive name
  const archiveName = 'project-bundle-2026';
  if (archCount > 0) {
    await t.fill('archiveName', archiveName);
  } else {
    await t.fillFirstInput(archiveName);
  }
  const archValue = await t.page.locator('input[name="archiveName"]').first().inputValue().catch(() => '');
  t.note(`archiveName value: ${archValue}`);
  t.assert(archValue === archiveName, `archiveName filled with custom value: ${archValue}`);

  if (btnCount === 0) {
    t.assert(false, 'Create ZIP button missing, cannot run tool');
    return;
  }
  await t.clickButton(/Create ZIP/i);
  await t.page.waitForTimeout(800);

  const settled = await t.waitSettled(30000);
  t.note(`settled kind=${settled.kind} output=${settled.output || ''}`);
  const out = settled.output || await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-output]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  const fullText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${out}`);
  t.assert(settled.kind === 'output' || out.length > 0 || /Bundled 3/i.test(fullText), `tool produced output (settled=${settled.kind})`);
  t.assert(/Bundled 3/i.test(out) || /Bundled 3/i.test(fullText), `output says Bundled 3 files: "${(out || fullText.slice(0, 300)).slice(0, 300)}"`);

  const err = await t.page.evaluate(() => {
    const el = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  if (err) t.note(`error element text: ${err}`);
  // Not asserting on alert presence directly (could be info), rely on Bundled assertion above.

  // Download link should be named for our custom archive
  const dlLink = t.page.getByRole('link', { name: /Download/i }).first();
  t.assert(await dlLink.count() > 0, 'download link present after Create ZIP');
  const dlText = await dlLink.textContent().catch(() => '');
  t.note(`download link text: ${dlText}`);
  t.assert(/project-bundle-2026\.zip/i.test(dlText || ''), `download link uses custom archive name: "${dlText}"`);

  const clicked = await t.clickDownloadLink(/project-bundle-2026\.zip/i);
  if (!clicked) {
    await t.clickDownloadLink();
  }
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'zip', `download magic is zip (magic=${d.magic})`);
    t.assert(/project-bundle-2026\.zip$/i.test(d.name), `download filename is project-bundle-2026.zip (${d.name})`);

    // Semantic check: zip payload contains our three entry filenames and starts with PK
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'zip-create', d.name);
      const buf = fs.readFileSync(dest);
      t.assert(buf.length > 100 && buf[0] === 0x50 && buf[1] === 0x4b, `zip bytes start with PK and size=${buf.length}`);
      const asStr = buf.toString('latin1');
      t.assert(asStr.includes('notes.txt'), 'zip contains entry notes.txt');
      t.assert(asStr.includes('data.csv'), 'zip contains entry data.csv');
      t.assert(asStr.includes('photo.jpg'), 'zip contains entry photo.jpg');
    } catch (e) {
      t.assert(false, `could not read saved zip for semantic check: ${e.message}`);
    }
  }
}
