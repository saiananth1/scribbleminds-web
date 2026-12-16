import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PDF N-Up/i.test(h) || /N-Up/i.test(h), `heading mentions PDF N-Up: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Pages per sheet/i.test(bodyText), 'Pages per sheet control label visible');
  t.assert(/Choose PDF/i.test(bodyText), 'Choose PDF file control visible');
  t.assert(/Create N-Up PDF/i.test(bodyText), 'Create N-Up PDF primary action visible');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary real use case with custom input: upload the 2-page fixture and
  // choose the non-default 4-Up layout (customer saving paper).
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(600);
  t.note('uploaded sample.pdf');

  // Select 4-Up via the named select field (harness handles SELECT)
  let selected = '';
  try {
    await t.fill('perPage', '4');
    selected = await t.page.locator('select[name="perPage"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill perPage failed: ${e.message}`);
    // Fallback via raw page
    await t.page.locator('select[name="perPage"]').first().selectOption('4').catch(() => {});
    selected = await t.page.locator('select[name="perPage"]').first().inputValue().catch(() => '');
  }
  t.note(`perPage selected: ${selected}`);
  t.assert(selected === '4', `custom 4-Up option selected (value=${selected})`);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/sample\.pdf/i.test(afterUpload), 'uploaded filename sample.pdf shown in UI');

  await t.clickButton(/Create N-Up PDF/i);
  // waitSettled() falsely trips on the placeholder output text, so poll for
  // the real result (download link / Imposed meta) instead.
  let settled = { kind: 'timeout', output: '' };
  for (let i = 0; i < 90; i++) {
    const state = await t.page.evaluate(() => {
      const outEl = document.querySelector('[data-wb-output]');
      const metaEl = document.querySelector('[data-wb-meta]');
      const out = [metaEl ? (metaEl.textContent || '') : '', outEl ? (outEl.textContent || '') : ''].join(' ').trim();
      const errEl = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      const err = errEl ? (errEl.textContent || '').trim() : '';
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { out, err, hasDl };
    }).catch(() => ({ out: '', err: '', hasDl: false }));
    if (state.hasDl || /Imposed/i.test(state.out)) { settled = { kind: 'output', output: state.out }; break; }
    if (state.err && !/Enter input/i.test(state.err)) { settled = { kind: 'error', error: state.err, output: state.out }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind}${settled.kind === 'error' ? ' err=' + settled.error : ''})`);

  const out = (await t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const stage = document.querySelector('[data-wb-output]');
    return [meta ? (meta.textContent || '') : '', stage ? (stage.textContent || '') : ''].join(' ').trim();
  }).catch(() => '')) || settled.output || '';
  t.note(`output text: ${out.slice(0, 400)}`);
  // sample.pdf has 2 pages; 4-up imposes both onto a single sheet
  t.assert(/Imposed 2 source page/i.test(out), `output meta says imposed 2 source pages: ${out.slice(0, 200)}`);
  t.assert(/onto 1 sheet/i.test(out), `output meta says onto 1 sheet: ${out.slice(0, 200)}`);

  const hasDownload = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.assert(hasDownload, 'download link present after run');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clickable');

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf (${saved.map((d) => d.magic).join(',')})`);
  t.assert(saved.some((d) => /n-up/i.test(d.name)), `download filename contains n-up (${saved.map((d) => d.name).join(',')})`);
  t.assert(saved.some((d) => d.bytes > 500), `download size plausible >500 bytes (${saved.map((d) => d.bytes).join(',')})`);

  // Semantic check: the imposed PDF embeds BOTH source pages' text.
  try {
    const dl = saved.find((d) => d.magic === 'pdf');
    const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'pdf-n-up', dl.name));
    const text = buf.toString('latin1');
    t.assert(text.includes('Scribbleminds sample page one'), 'output PDF embeds source page one text');
    t.assert(text.includes('Scribbleminds sample page two'), 'output PDF embeds source page two text');
    t.assert(text.startsWith('%PDF'), 'output PDF starts with %PDF header');
  } catch (e) {
    t.assert(false, `could not read downloaded PDF for semantic check: ${e.message}`);
  }
}
