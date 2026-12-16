export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/upside down/i.test(h), `heading is Upside Down Text Flipper (got: ${h.trim()})`);

  // Verify primary controls exist
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea/input control present (count=${textareaCount})`);
  const flipBtn = t.page.getByRole('button', { name: /Flip Upside Down/i });
  t.assert((await flipBtn.count()) > 0, 'Flip Upside Down button present');

  const custom = 'Hello World!';
  const expected = '¡plɹoʍ ollǝɥ';

  // Fill with own realistic custom input (not Try sample)
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), trying fillFirstTextarea`);
    await t.fillFirstTextarea(custom);
  }
  await t.page.waitForTimeout(300);
  const inputVal = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"], textarea') ;
    return el ? el.value : '';
  }).catch(() => '');
  t.assert(inputVal === custom, `custom input filled into textarea (got: ${inputVal})`);

  // Run tool like a customer
  await t.clickButton(/Flip Upside Down/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let combined = '';
  let outputRegion = '';
  for (let i = 0; i < 40; i++) {
    const data = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? ((out.value !== undefined && (out.tagName === 'TEXTAREA' || out.tagName === 'INPUT')) ? out.value : (out.textContent || '')) : '';
      // also collect any readonly textareas / output-like elements values
      const vals = [...document.querySelectorAll('textarea, input[type="text"]')].map(e => e.value || '').join('\n');
      const bodyText = document.body ? document.body.innerText : '';
      return { outText: outText.trim(), vals, bodyText };
    }).catch(() => ({ outText: '', vals: '', bodyText: '' }));
    outputRegion = data.outText;
    combined = `${data.outText}\n${data.vals}\n${data.bodyText}`;
    if (combined.includes(expected)) break;
    await t.page.waitForTimeout(250);
  }
  t.note(`outputRegion=${JSON.stringify(outputRegion)}`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled kind=${settled.kind} output=${JSON.stringify((settled.output || '').slice(0, 200))}`);

  // Semantic verification: exact transformed value must appear in output region / page
  t.assert(combined.includes(expected), `output contains correctly transformed "${expected}"`);
  t.assert(outputRegion.length > 0 || combined.includes(expected), 'output region or page contains transformed result (non-empty)');
  // The transformed output should not be the raw input echoed as result
  t.assert(!outputRegion || outputRegion !== custom, 'output is transformed, not raw input');
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown (err=${err})`);

  // Optional download/copy check - note if present, don't require if tool is copy-to-clipboard only
  const hasDownload = await t.page.evaluate(() => [...document.querySelectorAll('a')].some(a => /download/i.test(a.textContent || ''))).catch(() => false);
  t.note(`hasDownloadLink=${hasDownload}`);
  if (hasDownload) {
    await t.clickDownloadLink();
    await t.page.waitForTimeout(500);
    const dl = await t.saveDownloads();
    t.note(`downloads=${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every(d => d.bytes > 0), 'download(s) non-empty');
  }
}
