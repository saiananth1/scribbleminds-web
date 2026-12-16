import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  const CUSTOM = 'QA Approved 4721';
  const page = t.page;

  async function poll(fn, timeoutMs = 30000, step = 500) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeoutMs) {
      try { last = await fn(); if (last) return last; } catch {}
      await page.waitForTimeout(step);
    }
    return last;
  }

  // 1) Page loads with right heading/controls
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Edit PDF/i.test(h), `heading is Edit PDF: ${h.trim()}`);
  const chooseText = await page.locator('[data-choose]').textContent().catch(() => '');
  t.assert(/Choose PDF/i.test(chooseText || ''), `Choose PDF control present: ${chooseText}`);
  const chooseEnabled = await page.locator('[data-choose]').isEnabled().catch(() => false);
  t.assert(chooseEnabled, 'Choose PDF button enabled');

  // 2) PRIMARY real use case with OWN realistic input (not Try sample - this tool has none)
  await t.uploadFirst(['sample.pdf']);

  const opened = await poll(async () => {
    const wsHidden = await page.locator('[data-workspace]').evaluate((el) => el.hidden).catch(() => true);
    const status = (await page.locator('[data-status]').textContent().catch(() => '')) || '';
    return (!wsHidden && /sample\.pdf/.test(status)) ? status : null;
  }, 30000);
  t.note(`opened status: ${opened}`);
  t.assert(!!opened, `workspace opened for sample.pdf with status: ${opened}`);
  t.assert(/2 pages/.test(opened || ''), 'status reports 2 pages');
  const wsVisible = await page.locator('[data-workspace]').isVisible().catch(() => false);
  t.assert(wsVisible, 'workspace visible after upload');
  const canvasCount = await page.locator('[data-sheet] canvas').count().catch(() => 0);
  t.note(`preview canvas count: ${canvasCount}`);
  // canvas may render async; do not hard-fail on count alone if workspace opened, but note it

  // Fill custom text + font/size like a customer
  await page.locator('[data-text]').fill(CUSTOM);
  await page.locator('[data-font]').selectOption('helvetica-bold').catch(() => {});
  await page.locator('[data-text-size]').fill('24').catch(() => {});
  const textVal = await page.locator('[data-text]').inputValue().catch(() => '');
  t.assert(textVal === CUSTOM, `text input holds custom text: ${textVal}`);
  const textKindChecked = await page.locator('input[data-kind][value="text"]').isChecked().catch(() => false);
  t.assert(textKindChecked, 'Text box kind selected (default)');

  // 3) Place item by clicking the preview overlay (as a customer would)
  let placed = false;
  try {
    await page.locator('[data-overlay]').click({ position: { x: 70, y: 70 }, timeout: 8000 });
  } catch (e) {
    t.note(`overlay mouse click error: ${String(e).slice(0, 200)}`);
  }
  placed = !!(await poll(async () => {
    const objs = await page.locator('[data-overlay] .edit-object').allTextContents().catch(() => []);
    return (objs.some((s) => s.includes(CUSTOM)) ? objs.join(' | ') : null);
  }, 6000));
  if (!placed) {
    // Documented keyboard placement fallback: focus overlay, Enter places at centre
    t.note('mouse placement did not register; trying keyboard placement on overlay');
    try {
      await page.locator('[data-overlay]').focus();
      await page.keyboard.press('Enter');
    } catch (e) { t.note(`keyboard placement error: ${String(e).slice(0,200)}`); }
    placed = !!(await poll(async () => {
      const objs = await page.locator('[data-overlay] .edit-object').allTextContents().catch(() => []);
      return (objs.some((s) => s.includes(CUSTOM)) ? objs.join(' | ') : null);
    }, 8000));
  }
  t.assert(placed, `text box with "${CUSTOM}" placed on preview overlay`);
  const listText = (await page.locator('[data-objects]').textContent().catch(() => '')) || '';
  t.note(`placed items list: ${listText.trim()}`);
  t.assert(/Text box 1/.test(listText), 'Placed items list shows Text box 1');
  const posText = (await page.locator('[data-edit-position]').textContent().catch(() => '')) || '';
  t.note(`position: ${posText.trim()}`);
  const errBefore = (await page.locator('[data-error]').textContent().catch(() => '')) || '';
  t.assert(!errBefore.trim(), `no error before save (error="${errBefore.trim()}")`);

  // 4) Save PDF (primary action)
  t.note('clicking Save PDF');
  await t.clickButton(/Save PDF/i);
  const ready = await poll(async () => {
    const hidden = await page.locator('[data-result]').evaluate((el) => el.hidden).catch(() => true);
    const status = (await page.locator('[data-status]').textContent().catch(() => '')) || '';
    const href = await page.locator('[data-download]').getAttribute('href').catch(() => null);
    return (!hidden && href && href.startsWith('blob:')) ? status : null;
  }, 30000);
  t.note(`save status: ${ready}`);
  t.assert(!!ready, `edited PDF ready after Save (status=${ready})`);
  t.assert(/edited PDF is ready with 1 item/i.test(ready || ''), 'status says edited PDF ready with 1 item');
  const summary = (await page.locator('[data-summary]').textContent().catch(() => '')) || '';
  t.note(`summary: ${summary.trim()}`);
  t.assert(/edited\.pdf/i.test(summary), `summary names edited output: ${summary.trim()}`);
  const errAfter = (await page.locator('[data-error]').textContent().catch(() => '')) || '';
  t.assert(!errAfter.trim(), `no error after save (error="${errAfter.trim()}")`);

  // 5) Download and verify semantically
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  // poll downloads captured by harness
  await poll(async () => (t.downloads && t.downloads.length ? t.downloads.length : null), 8000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  t.assert(saved.some((d) => d.magic === 'pdf' && d.bytes > 0), `download is non-empty PDF: ${JSON.stringify(saved)}`);
  const pdfDl = saved.find((d) => d.magic === 'pdf');
  if (pdfDl) {
    const dest = path.join(t.fixtures ? path.dirname(t.fixtures) : '.scratch', 'downloads', 'edit-pdf', pdfDl.name);
    // harness DL_DIR is .scratch/downloads/<slug>/<name>; slug may be edit-pdf
    const candidates = [
      dest,
      path.join(process.cwd(), '.scratch', 'downloads', 'edit-pdf', pdfDl.name),
      path.join(process.cwd(), '.scratch', 'downloads', t.slug || 'edit-pdf', pdfDl.name),
    ];
    let buf = null; let foundPath = null;
    for (const c of candidates) { try { if (fs.existsSync(c)) { buf = fs.readFileSync(c); foundPath = c; break; } } catch {} }
    t.note(`reading downloaded pdf from: ${foundPath} bytes=${buf ? buf.length : 0}`);
    t.assert(!!buf && buf.length > 885, `downloaded PDF larger than 885-byte sample (bytes=${buf ? buf.length : 0})`);
    if (buf) {
      // Raw latin1 search + inflate any streams (pdf-lib may compress)
      let hay = buf.toString('latin1');
      const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let m; let inflated = '';
      while ((m = streamRe.exec(hay)) !== null) {
        try { inflated += zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1') + '\n'; } catch {}
      }
      const combined = hay + '\n' + inflated;
      // pdf-lib drawText emits hex strings like <514120...4721> Tj for WinAnsi text
      let hexDecoded = '';
      const hexRe = /<([0-9A-Fa-f\s]{4,})>\s*Tj/g; let hm;
      while ((hm = hexRe.exec(combined)) !== null) {
        const hex = hm[1].replace(/\s+/g, '');
        for (let i = 0; i + 1 < hex.length; i += 2) hexDecoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        hexDecoded += '\n';
      }
      t.note(`hex-decoded Tj text: ${JSON.stringify(hexDecoded)}`);
      t.assert(combined.includes(CUSTOM) || hexDecoded.includes(CUSTOM), `downloaded PDF content contains custom text "${CUSTOM}" (raw or hex-decoded)`);
      t.assert(combined.includes('Scribbleminds sample page one') || inflated.includes('Scribbleminds'), 'downloaded PDF retains original page-one content');
      t.note(`inflated streams length: ${inflated.length}, raw contains custom: ${hay.includes(CUSTOM)}`);
    }
  }
}
