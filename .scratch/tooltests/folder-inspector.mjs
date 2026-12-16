import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/Folder Overview/i.test(heading || ''), `page heading is Folder Overview (got: ${heading})`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount >= 1, `file input present (count=${fileInputCount})`);

  const runBtnCount = await t.page.getByRole('button', { name: /Folder Overview/ }).count();
  t.assert(runBtnCount >= 1, `primary Folder Overview button present (count=${runBtnCount})`);

  // --- Build OWN realistic custom file set with known sizes/names ---
  // Base the binary-ish files on real fixture bytes, padded to exact sizes.
  // Folder Overview only uses name/size/extension, so exact sizes let us
  // verify the transformed output semantically.
  const dir = path.join(process.cwd(), '.scratch', 'custom-folder-inspector-qa');
  fs.mkdirSync(dir, { recursive: true });

  function padded(baseBuf, size, padByte) {
    if (baseBuf.length >= size) return Buffer.from(baseBuf.subarray(0, size));
    return Buffer.concat([baseBuf, Buffer.alloc(size - baseBuf.length, padByte)]);
  }

  const jpgBase = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
  const pdfBase = fs.readFileSync(path.join(t.fixtures, 'sample.pdf'));

  const txtText = 'Customer QA meeting notes: folder audit for Q4. Reviewed alpha, beta and gamma batches. All files verified locally.\n'.repeat(6);
  const csvText = 'name,city,score,customer\nZeta,Berlin,77,true\nAlpha,London,88,true\nBeta,Paris,66,false\nGamma,Madrid,99,true\n'.repeat(3);

  const specs = [
    // name, exact size, buffer
    { name: 'zeta-biggest-photo.jpg', size: 9216, buf: padded(jpgBase, 9216, 0x20) },
    { name: 'gamma-report.pdf', size: 2048, buf: padded(pdfBase, 2048, 0x20) },
    { name: 'alpha-notes.txt', size: 512, buf: Buffer.from(txtText).subarray(0, 512) },
    { name: 'beta-data.csv', size: 256, buf: Buffer.from(csvText).subarray(0, 256) },
  ];

  const paths = specs.map((s) => {
    const p = path.join(dir, s.name);
    fs.writeFileSync(p, s.buf);
    const actual = fs.statSync(p).size;
    t.assert(actual === s.size, `custom fixture ${s.name} written at ${s.size} bytes (actual ${actual})`);
    return p;
  });

  const total = specs.reduce((a, s) => a + s.size, 0); // 12032 -> 11.8 KB (9216=9.0 KB)
  t.note(`custom set total=${total} expected format 11.8 KB, largest zeta-biggest-photo.jpg 9.0 KB`);

  // --- Upload custom set (not Try sample) ---
  await t.upload('input[type="file"]', paths);

  // Poll until the file input actually holds our 4 files
  let uploadedNames = [];
  for (let i = 0; i < 30; i++) {
    uploadedNames = await t.page.evaluate(() => {
      const inp = document.querySelector('input[type="file"]');
      return inp && inp.files ? [...inp.files].map((f) => f.name) : [];
    }).catch(() => []);
    if (uploadedNames.length === 4) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`uploadedNames=${JSON.stringify(uploadedNames)}`);
  t.assert(uploadedNames.includes('zeta-biggest-photo.jpg'), 'uploaded set includes zeta-biggest-photo.jpg');
  t.assert(uploadedNames.includes('alpha-notes.txt'), 'uploaded set includes alpha-notes.txt');

  // --- Run the primary action like a customer ---
  await t.clickButton(/Folder Overview/);

  // Poll combined meta+output until it reflects OUR custom input
  // (meta lives in [data-wb-meta], outside [data-wb-output]; placeholder text
  //  inside output must not count as success)
  let combined = '';
  let errText = '';
  for (let i = 0; i < 60; i++) {
    const snapshot = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const out = document.querySelector('[data-wb-output]');
      const err = document.querySelector('[data-wb-error]');
      const txt = (el) => (el ? (el.innerText || el.textContent || '') : '');
      return {
        combined: `${txt(meta)}\n${txt(out)}`,
        err: err && !err.hidden ? txt(err) : '',
      };
    }).catch(() => ({ combined: '', err: '' }));
    combined = snapshot.combined || '';
    errText = snapshot.err || '';
    if (
      combined.includes('4 file(s)') &&
      combined.includes('zeta-biggest-photo.jpg') &&
      combined.includes('*.jpg') &&
      !combined.includes('Enter input or click Try sample')
    ) break;
    if (errText) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`combined output: ${combined.slice(0, 1200).replace(/\s+/g, ' ')}`);
  t.note(`errorText=${await t.errorText()}`);

  // --- Semantic assertions on correctly transformed expected values ---
  t.assert(!errText, `no workbench error (err="${errText}")`);
  t.assert(combined.includes('4 file(s)'), 'output meta reports 4 file(s)');
  t.assert(combined.includes('zeta-biggest-photo.jpg'), 'output meta names largest file zeta-biggest-photo.jpg');
  t.assert(combined.includes('9.0 KB'), 'largest file size shown as 9.0 KB (9216 bytes)');
  t.assert(combined.includes('11.8 KB'), `total size shown as 11.8 KB (12032 bytes)`);
  t.assert(combined.includes('(root / no folder path)'), 'folder breakdown shows root/no-folder-path row');
  t.assert(/Extension breakdown/.test(combined), 'extension breakdown section present');
  for (const ext of ['*.jpg', '*.pdf', '*.txt', '*.csv']) {
    t.assert(combined.includes(ext), `extension breakdown includes ${ext}`);
  }
  // pdf is 2048 bytes = 2.0 KB; ensure that specific size appears
  t.assert(combined.includes('2.0 KB'), 'pdf extension size shown as 2.0 KB (2048 bytes)');
  // placeholder must be gone
  t.assert(!combined.includes('Enter input or click Try sample'), 'placeholder replaced by real output');
}
