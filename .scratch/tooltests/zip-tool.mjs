import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const ARCHIVE = 'holiday-backup-2026';

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/zip/i.test(h), `heading mentions ZIP: ${h.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  const modeCount = await t.page.locator('select[name="mode"]').count();
  const nameCount = await t.page.locator('input[name="archiveName"]').count();
  const runCount = await t.page.getByRole('button', { name: /ZIP Extractor/i }).count();
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(fileCount > 0, `file input present (count ${fileCount})`);
  t.assert(modeCount > 0, `mode select present (count ${modeCount})`);
  t.assert(nameCount > 0, `archiveName input present (count ${nameCount})`);
  t.assert(runCount > 0, `primary ZIP Extractor button present (count ${runCount})`);
  t.assert(sampleCount > 0, `Try sample button present (count ${sampleCount})`);

  // --- PRIMARY CUSTOM SCENARIO: create a ZIP from real fixture files with a custom archive name ---
  await t.fill('mode', 'create');
  await t.fill('archiveName', ARCHIVE);
  const modeVal = await t.page.locator('select[name="mode"]').inputValue().catch(() => '');
  const nameVal = await t.page.locator('input[name="archiveName"]').inputValue().catch(() => '');
  t.assert(modeVal === 'create', `mode set to create (${modeVal})`);
  t.assert(nameVal === ARCHIVE, `archiveName set to ${ARCHIVE} (${nameVal})`);

  await t.uploadFirst(['notes.txt', 'data.csv']);
  await t.page.waitForTimeout(500);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload contains notes.txt: ${bodyAfterUpload.includes('notes.txt')}, data.csv: ${bodyAfterUpload.includes('data.csv')}`);

  await t.clickButton(/ZIP Extractor/i);

  // Poll until output/meta reflects OUR custom archive name (guards against placeholder/default false-positive)
  let meta = '';
  let output = '';
  let links = [];
  let err = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const state = await t.page.evaluate(() => ({
      meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() || '',
      output: document.querySelector('[data-wb-output]')?.textContent?.trim() || '',
      err: document.querySelector('[data-wb-error]')?.textContent?.trim() || '',
      links: [...document.querySelectorAll('a')].filter(a => /download/i.test(a.textContent || '')).map(a => ({ text: (a.textContent || '').trim(), href: a.getAttribute('href') || '', download: a.getAttribute('download') || '' })),
    })).catch(() => ({ meta: '', output: '', err: '', links: [] }));
    meta = state.meta; output = state.output; err = state.err; links = state.links;
    if (err && !meta && !links.length) break;
    if (meta.includes(ARCHIVE) || output.includes(ARCHIVE) || links.some(l => l.text.includes(ARCHIVE) || l.download.includes(ARCHIVE))) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`create meta: ${meta}`);
  t.note(`create output: ${output.slice(0, 300)}`);
  t.note(`create links: ${JSON.stringify(links)}`);
  t.note(`create error: ${err}`);

  t.assert(!err, `no error on create (err: ${err || 'none'})`);
  t.assert(meta.includes(ARCHIVE), `meta/output reflects custom archive name ${ARCHIVE}`);
  t.assert(/Created .*\.zip from 2 file\(s\)/i.test(meta) || /Created .*\.zip from 2 file\(s\)/i.test(output), `meta says Created ${ARCHIVE}.zip from 2 files`);
  t.assert(links.some(l => l.text.includes(`${ARCHIVE}.zip`) || l.download.includes(`${ARCHIVE}.zip`)), 'download link for custom archive present');

  const clicked = await t.clickDownloadLink(new RegExp(ARCHIVE, 'i'));
  t.assert(clicked, 'clicked download link for custom archive');
  const saved1 = await t.saveDownloads();
  t.note(`saved after create: ${JSON.stringify(saved1)}`);
  t.assert(saved1.length > 0, 'download captured for created zip');
  const zipDl = saved1.find(d => d.name === `${ARCHIVE}.zip`) || saved1[0];
  t.assert(!!zipDl, 'a download entry exists');
  if (zipDl) {
    t.assert(zipDl.name === `${ARCHIVE}.zip`, `download filename is ${ARCHIVE}.zip (got ${zipDl.name})`);
    t.assert(zipDl.bytes > 0, `download non-empty (${zipDl.bytes} bytes)`);
    t.assert(zipDl.magic === 'zip', `download magic is zip (got ${zipDl.magic})`);
  }

  // Semantic verification: downloaded ZIP is stored, so entry names + file contents appear verbatim
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'zip-tool', `${ARCHIVE}.zip`);
  t.assert(fs.existsSync(dlPath), `saved zip exists on disk: ${dlPath}`);
  if (fs.existsSync(dlPath)) {
    const buf = fs.readFileSync(dlPath);
    const text = buf.toString('utf8');
    t.assert(buf.length > 200, `zip on disk >200 bytes (${buf.length})`);
    t.assert(buf[0] === 0x50 && buf[1] === 0x4b, 'zip starts with PK magic');
    t.assert(text.includes('notes.txt'), 'zip contains notes.txt entry');
    t.assert(text.includes('data.csv'), 'zip contains data.csv entry');
    t.assert(text.includes('Scribbleminds runs locally in your browser'), 'zip contains notes.txt content verbatim');
    t.assert(text.includes('Carol,Berlin,90,true'), 'zip contains data.csv content verbatim');
  }

  // --- SECONDARY: extract mode round-trip with fixture sample.zip ---
  const downloadsBefore = t.downloads.length;
  await t.fill('mode', 'extract');
  await t.uploadFirst(['sample.zip']);
  await t.page.waitForTimeout(400);
  await t.clickButton(/ZIP Extractor/i);

  let meta2 = ''; let output2 = ''; let links2 = []; let err2 = '';
  const deadline2 = Date.now() + 30000;
  while (Date.now() < deadline2) {
    const state = await t.page.evaluate(() => ({
      meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() || '',
      output: document.querySelector('[data-wb-output]')?.textContent?.trim() || '',
      err: document.querySelector('[data-wb-error]')?.textContent?.trim() || '',
      links: [...document.querySelectorAll('a')].filter(a => /download/i.test(a.textContent || '')).map(a => ({ text: (a.textContent || '').trim(), href: a.getAttribute('href') || '', download: a.getAttribute('download') || '' })),
    })).catch(() => ({ meta: '', output: '', err: '', links: [] }));
    meta2 = state.meta; output2 = state.output; err2 = state.err; links2 = state.links;
    if (err2 && !meta2) break;
    if (meta2.includes('Extracted') && meta2.includes('sample.zip')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`extract meta: ${meta2}`);
  t.note(`extract output: ${output2.slice(0, 400)}`);
  t.note(`extract links: ${JSON.stringify(links2)}`);
  t.assert(!err2, `no error on extract (err: ${err2 || 'none'})`);
  t.assert(/Extracted 2 file\(s\) from sample\.zip/i.test(meta2), 'extract meta reports 2 files from sample.zip');
  t.assert(output2.includes('notes.txt') && output2.includes('data.csv'), 'extract output rows list notes.txt and data.csv');

  const clickedNotes = await t.clickDownloadLink(/notes\.txt/i);
  t.assert(clickedNotes, 'clicked extracted notes.txt download link');
  const savedAll = await t.saveDownloads();
  const newDls = savedAll.slice(downloadsBefore);
  t.note(`extract new downloads: ${JSON.stringify(newDls)}`);
  t.assert(newDls.length > 0, 'extracted file download captured');
  const notesDl = savedAll.find(d => d.name === 'notes.txt');
  if (notesDl) {
    t.assert(notesDl.bytes > 0, `extracted notes.txt non-empty (${notesDl.bytes} bytes)`);
    const notesPath = path.join(process.cwd(), '.scratch', 'downloads', 'zip-tool', 'notes.txt');
    if (fs.existsSync(notesPath)) {
      const content = fs.readFileSync(notesPath, 'utf8');
      t.note(`extracted notes.txt content: ${content}`);
      t.assert(content.includes('Extracted locally in your browser.'), 'extracted notes.txt content matches sample.zip entry verbatim');
    } else {
      t.assert(false, `extracted notes.txt exists on disk at ${notesPath}`);
    }
  } else {
    t.assert(false, 'extracted notes.txt download present in saveDownloads');
  }
}
