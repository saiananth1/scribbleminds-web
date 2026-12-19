// Edge probes beyond the existing suite: rotated alignment, tiny/one-page selections,
// en-dash ranges, 64-char labels on small pages, whitespace-only labels.
import { CORPUS, launch, newPage, gotoApp, upload, runTool, readPdf, stampsOnPage, normalizeLabel } from './lib.mjs';
import path from 'node:path';

const results = [];
const browser = await launch();

async function flow(fixture, setup) {
  const { context, page } = await newPage(browser);
  try {
    await gotoApp(page);
    const preview = await upload(page, path.join(CORPUS, fixture));
    if (!preview.ok) throw new Error(`refused: ${preview.error}`);
    await setup(page);
    const run = await runTool(page);
    const record = { fixture, meta: run.meta, name: run.name };
    if (run.ok) record.pdf = await readPdf(run.bytes);
    else record.error = run.error;
    record.issues = [];
    return { record, run };
  } finally {
    await context.close();
  }
}

// 1. Rotated pages: right-aligned header and centered footer must be upright and in place.
{
  const { record } = await flow('rotated.pdf', async (page) => {
    await page.getByRole('radiogroup', { name: 'Header alignment' }).getByRole('radio', { name: 'Right' }).check();
    await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Foot center');
    await page.getByRole('radiogroup', { name: 'Footer alignment' }).getByRole('radio', { name: 'Center' }).check();
  });
  for (const [i, p] of record.pdf.pages.entries()) {
    const h = stampsOnPage(p, 'CONFIDENTIAL')[0];
    const f = stampsOnPage(p, 'Foot center')[0];
    if (!h) record.issues.push(`p${i + 1}: header missing`);
    else {
      if (Math.abs(h.vy - 28) > 0.6) record.issues.push(`p${i + 1}: header vy=${h.vy.toFixed(1)} != 28`);
      const wanted = p.width - 48 - h.width;
      if (Math.abs(h.vx - wanted) > 1) record.issues.push(`p${i + 1}: header vx=${h.vx.toFixed(1)} != ${wanted.toFixed(1)}`);
    }
    if (!f) record.issues.push(`p${i + 1}: footer missing`);
    else {
      if (Math.abs(f.vy - (p.height - 28)) > 0.6) record.issues.push(`p${i + 1}: footer vy=${f.vy.toFixed(1)} != ${p.height - 28}`);
      const wanted = (p.width - f.width) / 2;
      if (Math.abs(f.vx - wanted) > 1) record.issues.push(`p${i + 1}: footer vx=${f.vx.toFixed(1)} != ${wanted.toFixed(1)}`);
    }
  }
  results.push({ id: 'rotated-alignment', issues: record.issues });
}

// 2. One-page custom '1'.
{
  const { record } = await flow('one-page.pdf', async (page) => {
    await page.getByLabel('Apply to').selectOption('custom');
    await page.getByLabel('Page numbers', { exact: true }).fill('1');
  });
  const pages = record.pdf.pages.map((p, i) => (stampsOnPage(p, 'CONFIDENTIAL').length ? i + 1 : 0)).filter(Boolean);
  results.push({ id: 'one-page-custom-1', meta: record.meta, pages, issues: JSON.stringify(pages) === '[1]' ? [] : [`pages ${pages}`] });
}

// 3. One-page custom '2' must be refused with the one-page message.
{
  const { record, run } = await flow('one-page.pdf', async (page) => {
    await page.getByLabel('Apply to').selectOption('custom');
    await page.getByLabel('Page numbers', { exact: true }).fill('2');
  });
  const issues = [];
  if (run.ok) issues.push('unexpected download');
  if (!run.error?.includes('Enter page number 1')) issues.push(`error "${run.error}"`);
  results.push({ id: 'one-page-custom-2', error: run.error, issues });
}

// 4. En-dash range.
{
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByLabel('Apply to').selectOption('custom');
    await page.getByLabel('Page numbers', { exact: true }).fill('1–3');
  });
  const pages = record.pdf.pages.map((p, i) => (stampsOnPage(p, 'CONFIDENTIAL').length ? i + 1 : 0)).filter(Boolean);
  results.push({ id: 'custom-en-dash', meta: record.meta, pages, issues: JSON.stringify(pages) === '[1,2,3]' ? [] : [`pages ${pages}`] });
}

// 5. 64-char header on mixed page sizes (smallest 420x595).
{
  const label = 'W'.repeat(64);
  const { record } = await flow('mixed-sizes.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill(label);
  });
  const issues = [];
  record.pdf.pages.forEach((p, i) => {
    const s = stampsOnPage(p, label)[0];
    if (!s) { issues.push(`p${i + 1}: missing`); return; }
    if (s.x < -0.5 || s.x + s.width > p.width + 0.5) issues.push(`p${i + 1}: x ${s.x.toFixed(1)}+${s.width.toFixed(1)} > ${p.width}`);
    if (s.y < -0.5 || s.y + s.height > p.height + 0.5) issues.push(`p${i + 1}: y ${s.y.toFixed(1)} page ${p.height}`);
  });
  results.push({ id: 'mixed-sizes-64-char', issues });
}

// 6. 64-char footer, right aligned.
{
  const label = 'Z'.repeat(64);
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill('');
    await page.getByRole('textbox', { name: 'Footer', exact: true }).fill(label);
    await page.getByRole('radiogroup', { name: 'Footer alignment' }).getByRole('radio', { name: 'Right' }).check();
  });
  const issues = [];
  record.pdf.pages.forEach((p, i) => {
    const s = stampsOnPage(p, label)[0];
    if (!s) { issues.push(`p${i + 1}: missing`); return; }
    if (s.x < -0.5 || s.x + s.width > p.width + 0.5) issues.push(`p${i + 1}: overflow ${s.x.toFixed(1)}+${s.width.toFixed(1)} > ${p.width}`);
  });
  results.push({ id: 'footer-64-char-right', issues });
}

// 7. Whitespace-only header, no footer.
{
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill('   ');
  });
  const page1 = record.pdf.pages[0];
  const visible = page1.items.filter((it) => it.text.trim() === '');
  const doc = stampsOnPage(page1, 'DOC');
  results.push({
    id: 'whitespace-header-only',
    meta: record.meta,
    blankTextItems: visible.map((it) => JSON.stringify(it.text)),
    docFallback: doc.length > 0,
    note: 'informational',
    issues: [],
  });
}

// 8. Whitespace-only header and footer.
{
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill('   ');
    await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('   ');
  });
  const doc = stampsOnPage(record.pdf.pages[0], 'DOC');
  results.push({ id: 'whitespace-both', meta: record.meta, docFallback: doc.length > 0, issues: [] });
}

// 9. Unicode-only label that sanitizes to blanks.
{
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill('日本語');
  });
  const blanks = record.pdf.pages[0].items.filter((it) => normalizeLabel(it.text).trim() === '' && it.text.trim() === '');
  results.push({ id: 'unicode-only-label', meta: record.meta, blanks: blanks.length, issues: [] });
}

// 10. WinAnsi specials round-trip through pdf-lib text encoding.
{
  const label = '% (draft) \\ "quoted"';
  const { record } = await flow('twelve-pages.pdf', async (page) => {
    await page.getByRole('textbox', { name: 'Header', exact: true }).fill(label);
  });
  const pages = record.pdf.pages.map((p, i) => (stampsOnPage(p, label).length ? i + 1 : 0)).filter(Boolean);
  results.push({ id: 'special-chars', pages, issues: pages.length === 12 ? [] : [`stamp text not found on ${JSON.stringify(pages)}`] });
}

await browser.close();
for (const r of results) console.log(JSON.stringify(r));
