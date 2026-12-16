export default async function run(t) {
  async function fullText() {
    let outText = '';
    try { outText = await t.page.locator('[data-wb-output]').first().innerText(); } catch {}
    const body = await t.page.locator('body').innerText().catch(() => '');
    return `${outText}\n${body}`;
  }

  async function waitForStructure(mustContain, timeoutMs = 45000) {
    const start = Date.now();
    let lastText = '';
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err) return { kind: 'error', error: err, text: lastText };
      const body = await t.page.locator('body').innerText().catch(() => '');
      lastText = body;
      const processing = /Processing locally/i.test(body);
      if (!processing && mustContain.test(body)) return { kind: 'output', text: body };
      await t.page.waitForTimeout(700);
    }
    return { kind: 'timeout', text: lastText };
  }

  async function runStructure(fixture, mustContain) {
    await t.uploadFirst([fixture]);
    await t.page.waitForTimeout(600);
    // Primary action button (registry action: "PDF Structure"); fall back to text click / auto-run on upload
    try {
      await t.clickButton(/PDF Structure/i);
    } catch {
      try { await t.page.getByText(/PDF Structure/i).first().click({ timeout: 3000 }); } catch {}
    }
    return waitForStructure(mustContain, 45000);
  }

  // (1) Load page, verify heading / controls
  await t.goto();
  await t.page.waitForTimeout(1200);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Structure/i.test(h || ''), `heading mentions PDF Structure: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF|Drop any PDF|Choose file|PDF Structure/i.test(body0), 'page shows file-picker / PDF Structure control copy');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  // Primary button may be labelled exactly "PDF Structure"
  const btnCount = await t.page.getByRole('button', { name: /PDF Structure/i }).count().catch(() => 0);
  t.note(`PDF Structure button count=${btnCount}`);
  t.assert(btnCount >= 1, 'PDF Structure primary button present');

  // (2)+(3) PRIMARY custom use case: upload our own fixture sample.pdf (2 pages, Helvetica, unencrypted)
  let settled = await runStructure('sample.pdf', /sample\.pdf[\s\S]*?2 page\(s\)|Catalog keys/);
  t.note(`first settled: ${settled.kind} err=${settled.error || ''}`);
  if (settled.kind === 'error') { t.assert(false, `tool error on sample.pdf: ${settled.error}`); return; }
  t.assert(settled.kind === 'output', `produced structure output for sample.pdf (kind=${settled.kind})`);

  const allText = await fullText();
  t.note(`allText excerpt: ${allText.slice(0, 2200)}`);
  t.assert(/sample\.pdf/i.test(allText), 'output names uploaded file sample.pdf');
  t.assert(/2 page\(s\)/.test(allText), 'output reports 2 page(s) for sample.pdf');
  t.assert(/Pages/.test(allText), 'output shows Pages row');
  t.assert(/Encrypted/.test(allText), 'output shows Encrypted row');
  t.assert(/Catalog keys/i.test(allText), 'output shows Catalog keys row');
  t.assert(/Pages/.test(allText) && /(Type|Pages)/.test(allText), 'catalog keys include Pages/Type');
  t.assert(/Fonts found/i.test(allText), 'output shows Fonts found row');
  t.assert(/Helvetica/i.test(allText), 'output detects Helvetica font from sample.pdf');
  t.assert(/Object subtypes seen/i.test(allText), 'output shows Object subtypes seen row');
  t.assert(/Attachments/i.test(allText), 'output shows Attachments row');
  t.assert(/Metadata title/i.test(allText), 'output shows Metadata title row');
  t.assert(/Creator \/ Producer/i.test(allText), 'output shows Creator / Producer row');

  // Second custom file proves differentiation: sample2.pdf is 1 page
  await t.goto();
  await t.page.waitForTimeout(1200);
  const h2 = await t.heading();
  t.assert(/PDF Structure/i.test(h2 || ''), `heading still present on reload: ${h2}`);
  settled = await runStructure('sample2.pdf', /sample2\.pdf[\s\S]*?1 page\(s\)|Catalog keys/);
  t.note(`second settled: ${settled.kind} err=${settled.error || ''}`);
  if (settled.kind === 'error') { t.assert(false, `tool error on sample2.pdf: ${settled.error}`); return; }
  t.assert(settled.kind === 'output', `produced structure output for sample2.pdf (kind=${settled.kind})`);

  const allText2 = await fullText();
  t.note(`allText2 excerpt: ${allText2.slice(0, 2200)}`);
  t.assert(/sample2\.pdf/i.test(allText2), 'second output names uploaded file sample2.pdf');
  t.assert(/1 page\(s\)/.test(allText2), 'second output reports 1 page(s) for sample2.pdf (differentiates from first)');
  t.assert(/Helvetica/i.test(allText2), 'second output detects Helvetica font from sample2.pdf');
  t.assert(/Catalog keys/i.test(allText2), 'second output shows Catalog keys row');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error at end (err=${err})`);
}
