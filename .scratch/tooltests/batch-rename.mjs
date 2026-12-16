import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(h && /batch rename/i.test(h), `heading mentions Batch Rename: "${h}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const isMultiple = await t.page.locator('input[type="file"]').first().evaluate((el) => el.multiple).catch(() => false);
  t.assert(isMultiple === true, `file input allows multiple files (multiple=${isMultiple})`);

  // Core controls for this tool: mode select + prefix/start/pad + primary button
  for (const name of ['mode', 'prefix', 'start', 'pad']) {
    const c = await t.page.locator(`[name="${name}"]`).count();
    t.assert(c > 0, `control [name="${name}"] present (count=${c})`);
  }
  const modeOptions = await t.page.locator('select[name="mode"] option').evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
  t.note(`mode options: ${JSON.stringify(modeOptions)}`);
  t.assert(modeOptions.includes('numbering') && modeOptions.includes('prefix') && modeOptions.includes('suffix'), `mode select offers numbering/prefix/suffix: ${modeOptions.join(',')}`);

  const btnCount = await t.page.getByRole('button', { name: /Batch Rename/i }).count();
  t.assert(btnCount > 0, `Batch Rename primary button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body contains file chooser text: ${/choose|drop|files/i.test(bodyBefore)}`);

  // ---- Build OUR OWN realistic customer files (not Try sample) ----
  // A team organizing offsite photos/notes: beach photo, dinner photo, itinerary text.
  const marker = 'BATCHRENAME-QA-9182-itinerary-marker';
  const beachPath = path.join(t.fixtures, 'batchrename-qa-beach.png');
  const dinnerPath = path.join(t.fixtures, 'batchrename-qa-dinner.jpg');
  const itineraryPath = path.join(t.fixtures, 'batchrename-qa-itinerary.txt');
  fs.copyFileSync(path.join(t.fixtures, 'sample.png'), beachPath);
  fs.copyFileSync(path.join(t.fixtures, 'photo.jpg'), dinnerPath);
  fs.writeFileSync(itineraryPath, `Team offsite itinerary\nMarker: ${marker}\nDay 1: beach, Day 2: dinner in Lisbon.\n`);
  t.note(`built custom files: ${beachPath}, ${dinnerPath}, ${itineraryPath}`);

  await t.uploadFirst([beachPath, dinnerPath, itineraryPath]);
  await t.page.waitForTimeout(800);

  const fileInfo = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el ? { len: el.files.length, names: Array.from(el.files).map((f) => f.name) } : { len: 0, names: [] };
  }).catch(() => ({ len: 0, names: [] }));
  t.note(`uploaded: ${JSON.stringify(fileInfo)}`);
  t.assert(fileInfo.len === 3, `3 files registered in file input (len=${fileInfo.len})`);
  t.assert(fileInfo.names.some((n) => n.includes('beach')), `beach file registered: ${fileInfo.names.join(',')}`);
  t.assert(fileInfo.names.some((n) => n.includes('dinner')), `dinner file registered: ${fileInfo.names.join(',')}`);
  t.assert(fileInfo.names.some((n) => n.includes('itinerary')), `itinerary file registered: ${fileInfo.names.join(',')}`);

  // ---- PRIMARY scenario: numbering mode with custom prefix/start/pad ----
  await t.fill('mode', 'numbering');
  await t.fill('prefix', 'team-offsite-2026');
  await t.fill('start', '7');
  await t.fill('pad', '3');

  const vals1 = await t.page.evaluate(() => ({
    mode: document.querySelector('[name="mode"]')?.value || '',
    prefix: document.querySelector('[name="prefix"]')?.value || '',
    start: document.querySelector('[name="start"]')?.value || '',
    pad: document.querySelector('[name="pad"]')?.value || '',
  })).catch(() => ({}));
  t.note(`values after fill: ${JSON.stringify(vals1)}`);
  t.assert(vals1.mode === 'numbering', `mode = numbering (${vals1.mode})`);
  t.assert(vals1.prefix === 'team-offsite-2026', `prefix = team-offsite-2026 (${vals1.prefix})`);
  t.assert(vals1.start === '7', `start = 7 (${vals1.start})`);
  t.assert(vals1.pad === '3', `pad = 3 (${vals1.pad})`);

  await t.clickButton(/Batch Rename/i);

  // Poll explicitly for OUR custom output (waitSettled can false-positive on placeholder)
  async function pollFor(needle, metaNeedle) {
    for (let i = 0; i < 60; i++) {
      const probe = await t.page.evaluate(() => {
        const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
        const out = document.querySelector('[data-wb-output]')?.textContent || '';
        const body = document.body.innerText || '';
        return { meta, out, body };
      }).catch(() => ({ meta: '', out: '', body: '' }));
      if (i % 10 === 0) t.note(`poll[${needle}] ${i}: meta="${probe.meta}" outSnippet="${(probe.out || '').slice(0, 200)}"`);
      if (probe.out.includes(needle) && (!metaNeedle || probe.meta.includes(metaNeedle))) return probe;
      if (probe.body.includes(needle) && (!metaNeedle || probe.meta.includes(metaNeedle))) return probe;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`poll error: ${err}`); break; }
      await t.page.waitForTimeout(500);
    }
    return null;
  }

  const probe1 = await pollFor('team-offsite-2026-007', 'Renamed 3');
  t.assert(!!probe1, 'numbering run produced output containing team-offsite-2026-007 with meta Renamed 3 (polled)');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after numbering run${err1 ? ': ' + err1 : ''}`);

  const out1 = (await t.outputText()) || probe1?.out || '';
  const meta1 = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent || '').catch(() => '');
  t.note(`meta1="${meta1}" out1="${out1.slice(0, 500)}"`);
  t.assert(/Renamed 3 file\(s\) \(numbering\)/.test(meta1), `meta says Renamed 3 file(s) (numbering): "${meta1}"`);
  t.assert(out1.includes('batchrename-qa-beach.png'), 'output lists original beach png');
  t.assert(out1.includes('batchrename-qa-dinner.jpg'), 'output lists original dinner jpg');
  t.assert(out1.includes('batchrename-qa-itinerary.txt'), 'output lists original itinerary txt');

  // Note: output textContent concatenates table cells with no separator, so match known extensions explicitly.
  const newNames1 = [...new Set(out1.match(/team-offsite-2026-\d+\.(?:png|jpg|txt)/gi) || [])].sort();
  t.note(`newNames1: ${JSON.stringify(newNames1)}`);
  t.assert(newNames1.length === 3, `output has 3 distinct numbered new names: ${newNames1.join(',')}`);
  t.assert(newNames1.includes('team-offsite-2026-007.png'), 'beach renamed to team-offsite-2026-007.png');
  t.assert(newNames1.includes('team-offsite-2026-008.jpg'), 'dinner renamed to team-offsite-2026-008.jpg');
  t.assert(newNames1.includes('team-offsite-2026-009.txt'), 'itinerary renamed to team-offsite-2026-009.txt');

  // Download the ZIP and verify magic + entry names + payload marker
  const clicked1 = await t.clickDownloadLink(/renamed-files\.zip/i);
  if (!clicked1) await t.clickDownloadLink(/Download/i);
  t.assert(clicked1 || t.downloads.length > 0, `download link clicked for numbering zip (downloads=${t.downloads.length})`);
  await t.page.waitForTimeout(600);
  let saved = await t.saveDownloads();
  t.note(`saved after numbering: ${JSON.stringify(saved)}`);
  const zipDl1 = saved.filter((d) => /renamed-files\.zip/i.test(d.name)).pop() || saved[saved.length - 1];
  t.assert(!!zipDl1 && zipDl1.bytes > 0, `renamed-files.zip download captured non-empty (${JSON.stringify(zipDl1)})`);
  if (zipDl1) {
    t.assert(zipDl1.magic === 'zip', `numbering download magic is zip (magic=${zipDl1.magic})`);
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'batch-rename', zipDl1.name));
      const asStr = buf.toString('latin1');
      t.assert(buf[0] === 0x50 && buf[1] === 0x4b, 'zip bytes start with PK');
      for (const n of newNames1) t.assert(asStr.includes(n), `zip contains entry ${n}`);
      t.assert(asStr.includes(marker), 'zip contains itinerary payload marker (stored bytes intact)');
      t.assert(buf.length > 5000, `zip size plausible for png+jpg+txt (${buf.length} bytes)`);
    } catch (e) {
      t.assert(false, `could not read numbering zip: ${e.message}`);
    }
  }

  // ---- SECOND scenario: prefix mode with same uploaded files ----
  await t.fill('mode', 'prefix');
  await t.fill('prefix', 'approved');
  await t.clickButton(/Batch Rename/i);
  const probe2 = await pollFor('approved-batchrename-qa-beach.png', 'Renamed 3');
  t.assert(!!probe2, 'prefix run produced output containing approved-batchrename-qa-beach.png (polled)');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after prefix run${err2 ? ': ' + err2 : ''}`);
  const out2 = (await t.outputText()) || probe2?.out || '';
  const meta2 = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent || '').catch(() => '');
  t.note(`meta2="${meta2}" out2="${out2.slice(0, 500)}"`);
  t.assert(/Renamed 3 file\(s\) \(prefix\)/.test(meta2), `meta says Renamed 3 file(s) (prefix): "${meta2}"`);
  t.assert(out2.includes('approved-batchrename-qa-beach.png'), 'prefix mode: approved-batchrename-qa-beach.png in output');
  t.assert(out2.includes('approved-batchrename-qa-dinner.jpg'), 'prefix mode: approved-batchrename-qa-dinner.jpg in output');
  t.assert(out2.includes('approved-batchrename-qa-itinerary.txt'), 'prefix mode: approved-batchrename-qa-itinerary.txt in output');

  await t.page.waitForTimeout(500);
  const beforeDl2 = t.downloads.length;
  const clicked2 = await t.clickDownloadLink(/renamed-files\.zip/i);
  if (!clicked2) await t.clickDownloadLink(/Download/i);
  await t.page.waitForTimeout(600);
  saved = await t.saveDownloads();
  t.note(`saved after prefix: ${JSON.stringify(saved)} downloadsCount=${t.downloads.length} before=${beforeDl2}`);
  t.assert(t.downloads.length > beforeDl2, `prefix run produced a new download (${t.downloads.length} vs ${beforeDl2})`);
  const zipDl2 = saved[saved.length - 1];
  t.assert(!!zipDl2 && zipDl2.bytes > 0 && zipDl2.magic === 'zip', `prefix zip non-empty zip magic (${JSON.stringify(zipDl2)})`);
  if (zipDl2 && zipDl2.magic === 'zip') {
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'batch-rename', zipDl2.name));
      const asStr = buf.toString('latin1');
      t.assert(asStr.includes('approved-batchrename-qa-beach.png'), 'prefix zip contains approved beach entry');
      t.assert(asStr.includes('approved-batchrename-qa-itinerary.txt'), 'prefix zip contains approved itinerary entry');
      t.assert(asStr.includes(marker), 'prefix zip contains itinerary marker payload');
    } catch (e) {
      t.assert(false, `could not read prefix zip: ${e.message}`);
    }
  }

  // ---- THIRD scenario: suffix mode (quick, same files) ----
  await t.fill('mode', 'suffix');
  await t.fill('prefix', 'final');
  await t.clickButton(/Batch Rename/i);
  const probe3 = await pollFor('batchrename-qa-beach-final.png', 'Renamed 3');
  t.assert(!!probe3, 'suffix run produced output containing batchrename-qa-beach-final.png (polled)');
  const out3 = (await t.outputText()) || probe3?.out || '';
  const meta3 = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent || '').catch(() => '');
  t.note(`meta3="${meta3}" out3="${out3.slice(0, 500)}"`);
  t.assert(/Renamed 3 file\(s\) \(suffix\)/.test(meta3), `meta says Renamed 3 file(s) (suffix): "${meta3}"`);
  t.assert(out3.includes('batchrename-qa-beach-final.png'), 'suffix mode: beach-final.png in output');
  t.assert(out3.includes('batchrename-qa-dinner-final.jpg'), 'suffix mode: dinner-final.jpg in output');
  t.assert(out3.includes('batchrename-qa-itinerary-final.txt'), 'suffix mode: itinerary-final.txt in output');
  const err3 = await t.errorText().catch(() => '');
  t.assert(!err3, `no tool error after suffix run${err3 ? ': ' + err3 : ''}`);

  await t.page.waitForTimeout(500);
  const beforeDl3 = t.downloads.length;
  await t.clickDownloadLink(/renamed-files\.zip/i);
  await t.page.waitForTimeout(600);
  saved = await t.saveDownloads();
  t.note(`saved after suffix: ${JSON.stringify(saved)} downloadsCount=${t.downloads.length} before=${beforeDl3}`);
  t.assert(t.downloads.length > beforeDl3, `suffix run produced a new download (${t.downloads.length} vs ${beforeDl3})`);
}
