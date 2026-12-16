export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/GitHub URL Parser/i.test(h), `heading is GitHub URL Parser (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body preview: ${body0.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/Owner, repo, branch/i.test(body0) || /GitHub URL Parser/i.test(body0), 'page describes GitHub URL parsing');

  const textareaCount = await t.page.locator('textarea[name="input"], textarea').count();
  t.note(`textarea count: ${textareaCount}`);
  t.assert(textareaCount >= 1, 'has input textarea');

  const btnTexts = await t.page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).slice(0, 30));
  t.note(`buttons: ${btnTexts.join(' | ')}`);
  t.assert(btnTexts.some((b) => /GitHub URL Parser/i.test(b)), 'primary GitHub URL Parser button present');

  async function getCombined() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    return { out, body, meta, combined: `${out}\n${body}\n${meta}` };
  }

  async function pollFor(needle, timeoutMs = 20000) {
    const started = Date.now();
    let last = { out: '', body: '', meta: '', combined: '' };
    while (Date.now() - started < timeoutMs) {
      last = await getCombined();
      if (last.combined.includes(needle)) break;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // PRIMARY custom use case: realistic blob (file) URL on develop branch with nested path
  const customUrl = 'https://github.com/scribble-labs/clever-tools/blob/develop/src/parser.ts';
  const expectedRaw = 'https://raw.githubusercontent.com/scribble-labs/clever-tools/develop/src/parser.ts';
  const expectedCloneHttps = 'https://github.com/scribble-labs/clever-tools.git';
  const expectedCloneSsh = 'git@github.com:scribble-labs/clever-tools.git';
  const expectedZip = 'https://github.com/scribble-labs/clever-tools/archive/refs/heads/develop.zip';
  t.note(`customUrl: ${customUrl}`);

  try {
    await t.fill('input', customUrl);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), falling back to fillFirstTextarea`);
    await t.fillFirstTextarea(customUrl);
  }
  await t.page.waitForTimeout(300);
  let fieldVal = '';
  try {
    fieldVal = await t.page.locator('textarea[name="input"], textarea').first().inputValue();
  } catch { fieldVal = ''; }
  t.note(`field value: ${fieldVal}`);
  t.assert(fieldVal === customUrl, 'input textarea holds custom realistic GitHub blob URL');

  await t.clickButton(/GitHub URL Parser/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  const first = await pollFor(expectedRaw, 25000);
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled kind=${settled.kind}`);
  const combined = first.combined;
  const outOnly = first.out;
  const errTxt = await t.errorText().catch(() => '');
  t.note(`meta: ${first.meta}`);
  t.note(`outputText preview: ${(outOnly || '').slice(0, 1000).replace(/\s+/g, ' ')}`);
  t.note(`combined preview: ${combined.slice(0, 1200).replace(/\s+/g, ' ')}`);
  t.note(`errorText: ${errTxt}`);

  t.assert(!errTxt, `no tool error after GitHub URL Parser${errTxt ? ': ' + errTxt : ''}`);
  t.assert(outOnly.length > 0 || combined.length > 0, 'output/body non-empty after parse');
  t.assert(combined.includes('scribble-labs'), 'output contains Owner scribble-labs');
  t.assert(combined.includes('clever-tools'), 'output contains Repository clever-tools');
  t.assert(/file \(blob\)/i.test(combined), 'output Kind is file (blob)');
  t.assert(combined.includes('develop'), 'output contains Branch/ref develop');
  t.assert(combined.includes('src/parser.ts'), 'output contains Path src/parser.ts');
  t.assert(combined.includes(expectedCloneHttps), `output contains Clone HTTPS ${expectedCloneHttps}`);
  t.assert(combined.includes(expectedCloneSsh), `output contains Clone SSH ${expectedCloneSsh}`);
  t.assert(combined.includes(expectedZip), `output contains ZIP archive ${expectedZip}`);
  t.assert(combined.includes(expectedRaw), `output contains Raw file ${expectedRaw}`);
  t.assert(/scribble-labs\/clever-tools/.test(combined), 'meta/output contains scribble-labs/clever-tools');

  // SECOND custom case: tree URL (different kind/branch/path, main branch)
  const treeUrl = 'https://github.com/facebook/react/tree/main/packages/react-dom';
  const treeRaw = 'https://raw.githubusercontent.com/facebook/react/main/packages/react-dom';
  const treeZip = 'https://github.com/facebook/react/archive/refs/heads/main.zip';
  try { await t.fill('input', treeUrl); } catch { await t.fillFirstTextarea(treeUrl); }
  const fieldVal2 = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
  t.note(`second field value: ${fieldVal2}`);
  t.assert(fieldVal2 === treeUrl, 'second input holds custom tree URL');
  await t.clickButton(/GitHub URL Parser/i);
  await t.page.waitForTimeout(500);
  const second = await pollFor(treeRaw, 25000);
  const err2 = await t.errorText().catch(() => '');
  t.note(`second output preview: ${(second.out || '').slice(0, 1000).replace(/\s+/g, ' ')}`);
  t.note(`second errorText: ${err2}`);
  t.assert(!err2, `no error after second parse${err2 ? ': ' + err2 : ''}`);
  t.assert(second.combined.includes('facebook'), 'second output contains Owner facebook');
  t.assert(second.combined.includes('react'), 'second output contains Repository react');
  t.assert(/\btree\b/i.test(second.combined), 'second output Kind is tree');
  t.assert(second.combined.includes('packages/react-dom'), 'second output contains Path packages/react-dom');
  t.assert(second.combined.includes(treeRaw), `second output contains Raw file ${treeRaw}`);
  t.assert(second.combined.includes(treeZip), `second output contains ZIP ${treeZip}`);
  t.assert(second.combined.includes('https://github.com/facebook/react.git'), 'second output contains Clone HTTPS for facebook/react');

  // Optional download if workbench offers one — text verification above is primary
  const clickedDl = await t.clickDownloadLink().catch(() => false);
  if (clickedDl) {
    const saved = await t.saveDownloads();
    t.note(`downloads after click: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.some((d) => d.bytes > 0), 'download captured and non-empty when link present');
  } else {
    t.note('no download link offered — verified via output text');
  }
}
