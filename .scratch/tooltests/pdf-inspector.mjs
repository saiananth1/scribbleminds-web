export default async function run(t) {
  async function waitForInspectorResult(mustContain, timeoutMs = 45000) {
    const start = Date.now();
    let lastText = '';
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err) return { kind: 'error', error: err, text: lastText };
      const body = await t.page.locator('body').innerText().catch(() => '');
      lastText = body;
      const processing = /Processing locally/i.test(body);
      const hasResult = mustContain.test(body);
      // Result rows only appear after processing finishes; placeholder says "Enter input..."
      if (!processing && hasResult) return { kind: 'output', text: body };
      await t.page.waitForTimeout(700);
    }
    return { kind: 'timeout', text: lastText };
  }
  async function fullText() {
    let outText = '';
    try { outText = await t.page.locator('[data-wb-output]').first().innerText(); } catch {}
    const body = await t.page.locator('body').innerText().catch(() => '');
    return `${outText}\n${body}`;
  }

  // (1) Load page, verify heading / controls
  await t.goto();
  await t.page.waitForTimeout(1200);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF.*Inspector/i.test(h || ''), `heading mentions PDF Inspector: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF|Drop any PDF|Inspect PDF/i.test(body0), 'page shows Choose PDF / Inspect PDF control copy');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const inspectBtn = t.page.getByRole('button', { name: /Inspect PDF/i });
  t.assert((await inspectBtn.count()) >= 1, 'Inspect PDF primary button present');

  // (2)+(3) PRIMARY custom use case: upload our own fixture sample.pdf (2 pages, 595x842)
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(600);
  await t.clickButton(/Inspect PDF/i).catch(async () => {
    await t.page.getByText(/Inspect PDF/i).first().click();
  });

  let settled = await waitForInspectorResult(/Catalog keys|595|2 page\(s\)/, 45000);
  t.note(`first settled: ${settled.kind} err=${settled.error || ''}`);

  if (settled.kind === 'error') { t.assert(false, `tool error on sample.pdf: ${settled.error}`); return; }
  t.assert(settled.kind === 'output', `produced inspector output for sample.pdf (kind=${settled.kind})`);

  const allText = await fullText();
  t.note(`allText excerpt: ${allText.slice(0, 1800)}`);
  t.assert(/sample\.pdf/i.test(allText), 'output names uploaded file sample.pdf');
  t.assert(/2 page\(s\)/.test(allText), 'output reports 2 page(s) for sample.pdf');
  t.assert(/Pages/.test(allText), 'output table shows Pages row');
  t.assert(/595/.test(allText) && /842/.test(allText), 'output shows page size 595x842 pt');
  t.assert(/Title/.test(allText) && /Author/.test(allText), 'output shows Title/Author metadata rows');
  t.assert(/\(unset\)/.test(allText), 'output shows unset Title/Author for minimal fixture PDF');
  t.assert(/Catalog keys/i.test(allText), 'output shows Catalog keys row');
  t.assert(/Creator \/ Producer/i.test(allText), 'output shows Creator/Producer row');
  t.assert(/Encrypted flag/i.test(allText), 'output shows Encrypted flag row');

  // Second custom file proves differentiation: sample2.pdf is 1 page
  await t.goto();
  await t.page.waitForTimeout(1200);
  const h2 = await t.heading();
  t.assert(/PDF.*Inspector/i.test(h2 || ''), `heading still present on reload: ${h2}`);
  await t.uploadFirst(['sample2.pdf']);
  await t.page.waitForTimeout(600);
  await t.clickButton(/Inspect PDF/i).catch(async () => {
    await t.page.getByText(/Inspect PDF/i).first().click();
  });
  settled = await waitForInspectorResult(/Catalog keys|595|1 page\(s\)/, 45000);
  t.note(`second settled: ${settled.kind} err=${settled.error || ''}`);
  if (settled.kind === 'error') { t.assert(false, `tool error on sample2.pdf: ${settled.error}`); return; }
  t.assert(settled.kind === 'output', `produced inspector output for sample2.pdf (kind=${settled.kind})`);

  const allText2 = await fullText();
  t.note(`allText2 excerpt: ${allText2.slice(0, 1800)}`);
  t.assert(/sample2\.pdf/i.test(allText2), 'second output names uploaded file sample2.pdf');
  t.assert(/1 page\(s\)/.test(allText2), 'second output reports 1 page(s) for sample2.pdf (differentiates from first)');
  t.assert(/595/.test(allText2) && /842/.test(allText2), 'second output shows 595x842 pt');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error at end (err=${err})`);
}
