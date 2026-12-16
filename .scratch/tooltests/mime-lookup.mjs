export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/mime|file extension/i.test(heading), `heading mentions MIME/file extension: ${heading}`);

  // Controls present
  const inputCount = await t.page.locator('input[name="input"]').count();
  t.assert(inputCount > 0, 'input field name=input present');

  const labelText = await t.page.locator('label[for="wb-mime-lookup-input"]').textContent().catch(() => '');
  t.note(`label: ${labelText}`);
  t.assert(/extension or mime/i.test(labelText || ''), `field label is Extension or MIME keyword: ${labelText}`);

  const btnCount = await t.page.getByRole('button', { name: /Lookup MIME/i }).count();
  t.assert(btnCount > 0, 'Lookup MIME primary button present');

  const initialVal = await t.page.locator('input[name="input"]').inputValue().catch(() => '');
  t.note(`initial input value: ${initialVal}`);

  async function allText() {
    return t.page.evaluate(() => {
      const shell = document.querySelector('.wb-shell');
      return shell ? (shell.textContent || '') : (document.body?.textContent || '');
    }).catch(() => '');
  }

  async function pollFor(needle, timeoutMs = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await allText();
      const out = await t.outputText().catch(() => '');
      if ((out && out.includes(needle)) || last.includes(needle)) {
        // require output stage itself contains it when needle is a MIME string,
        // to avoid matching instructions/sample text
        return { found: true, out, all: last };
      }
      await t.page.waitForTimeout(300);
    }
    return { found: false, out: await t.outputText().catch(() => ''), all: last };
  }

  async function pollUntil(predicate, timeoutMs = 15000) {
    const start = Date.now();
    let lastAll = '';
    let lastOut = '';
    let lastMeta = '';
    while (Date.now() - start < timeoutMs) {
      lastOut = await t.outputText().catch(() => '');
      lastMeta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      lastAll = await allText();
      if (predicate(lastOut, lastMeta, lastAll)) return { out: lastOut, meta: lastMeta, all: lastAll };
      await t.page.waitForTimeout(300);
    }
    return { out: lastOut, meta: lastMeta, all: lastAll, timeout: true };
  }

  // 1) PRIMARY custom use case: developer needs Content-Type for an SVG logo upload.
  // Default/initial is "webp" — this custom "svg" must replace it.
  await t.fill('input', 'svg');
  await t.clickButton(/Lookup MIME/i);
  let r1 = await pollUntil((out, meta) => out.includes('image/svg+xml') && /\.svg/.test(out));
  t.note(`svg output: ${r1.out.slice(0, 300)} | meta: ${r1.meta}`);
  t.assert(!r1.timeout, 'svg lookup produced output (poll did not timeout)');
  t.assert(r1.out.includes('image/svg+xml'), 'custom query "svg" returns image/svg+xml in output');
  t.assert(r1.out.includes('.svg'), 'custom query "svg" returns .svg extension in output');
  t.assert(!r1.out.includes('image/webp'), 'custom query "svg" replaced default webp output (no image/webp)');
  t.assert(/1 MIME type/.test(r1.meta || ''), `svg lookup meta says 1 MIME type: ${r1.meta}`);

  // 2) Second custom query as a different realistic customer: WASM module
  await t.fill('input', 'wasm');
  await t.clickButton(/Lookup MIME/i);
  let r2 = await pollUntil((out) => out.includes('application/wasm'));
  t.note(`wasm output: ${r2.out.slice(0, 300)} | meta: ${r2.meta}`);
  t.assert(!r2.timeout, 'wasm lookup produced output');
  t.assert(r2.out.includes('application/wasm'), 'custom query "wasm" returns application/wasm');
  t.assert(r2.out.includes('.wasm'), 'custom query "wasm" returns .wasm extension');
  t.assert(!r2.out.includes('image/svg+xml'), 'wasm output no longer shows previous svg result');

  // 3) MIME-keyword search (not just extension): search by mime substring "video"
  await t.fill('input', 'video/mp4');
  await t.clickButton(/Lookup MIME/i);
  let r3 = await pollUntil((out) => out.includes('video/mp4'));
  t.note(`video/mp4 output: ${r3.out.slice(0, 300)} | meta: ${r3.meta}`);
  t.assert(!r3.timeout, 'video/mp4 keyword lookup produced output');
  t.assert(r3.out.includes('video/mp4') && r3.out.includes('.mp4'), 'keyword "video/mp4" returns .mp4 / video/mp4');

  // 4) pdf extension - realistic document upload
  await t.fill('input', 'pdf');
  await t.clickButton(/Lookup MIME/i);
  let r4 = await pollUntil((out) => out.includes('application/pdf'));
  t.note(`pdf output: ${r4.out.slice(0, 300)} | meta: ${r4.meta}`);
  t.assert(!r4.timeout, 'pdf lookup produced output');
  t.assert(r4.out.includes('application/pdf'), 'custom query "pdf" returns application/pdf');

  // 5) Blank query should show full table (both pdf and png present)
  await t.fill('input', '');
  await t.clickButton(/Lookup MIME/i);
  let r5 = await pollUntil((out) => out.includes('application/pdf') && out.includes('image/png') && out.includes('application/wasm'));
  t.note(`blank output len=${r5.out.length} meta: ${r5.meta}`);
  t.assert(!r5.timeout, 'blank lookup produced full-table output');
  t.assert(r5.out.includes('image/png'), 'blank query full table includes image/png');
  t.assert(r5.out.includes('application/zip'), 'blank query full table includes application/zip');

  // 6) Unknown query should yield 0 results, proving filtering is real
  await t.fill('input', 'zzzz-not-real-ext');
  await t.clickButton(/Lookup MIME/i);
  let r6 = await pollUntil((out, meta) => /0 MIME type/.test(meta || '') || /0 MIME type/.test(out || ''));
  t.note(`unknown output: ${r6.out.slice(0, 300)} | meta: ${r6.meta}`);
  t.assert(!r6.timeout, 'unknown lookup produced 0-result output (poll did not timeout)');
  t.assert(/0 MIME type/.test(r6.meta || '') || /0 MIME type/.test(r6.out || ''), 'unknown query reports 0 MIME type(s)');
  t.assert(!r6.out.includes('application/pdf'), 'unknown query output does not contain stale application/pdf row');

  const err = await t.errorText().catch(() => '');
  t.note(`final errorText: ${err}`);
  t.assert(!err, 'no tool error shown at end');
}
