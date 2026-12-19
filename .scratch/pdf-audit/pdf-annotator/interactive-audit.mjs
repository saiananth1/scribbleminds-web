import { readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { launch, newPage, pick, saveAndDownload, here, BASE } from './lib.mjs';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
}

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    let ops1 = { names: [], paints: [], fills: [] };
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const content = await pg.getTextContent();
      pages.push(content.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' '));
      if (i === 1) {
        const ops = await pg.getOperatorList();
        const byCode = new Map(Object.entries(OPS).map(([name, code]) => [code, name]));
        ops1.names = ops.fnArray.map((fn) => byCode.get(fn) ?? String(fn));
        ops1.paints = ops.fnArray.flatMap((fn, index) =>
          byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index]) ? [ops.argsArray[index][0]] : [],
        );
        ops1.fills = ops.fnArray.flatMap((fn, index) => (byCode.get(fn) === 'setFillRGBColor' ? [ops.argsArray[index][0]] : []));
      }
    }
    return { pageCount: doc.numPages, pages, ops1 };
  } finally {
    await task.destroy();
  }
}

const countAnnotations = (page) => page.locator('[data-annotation]').count();

async function placeByEnter(page, timeout = 8000) {
  const before = await countAnnotations(page);
  await page.locator('[data-overlay]').focus();
  await page.keyboard.press('Enter');
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await countAnnotations(page)) === before + 1) return { before, after: before + 1, ok: true };
    await page.waitForTimeout(100);
  }
  return { before, after: await countAnnotations(page), ok: false };
}

async function drawStroke(page, fx = 0.15, fy = 0.45, steps = 10) {
  const before = await countAnnotations(page);
  const box = await page.locator('[data-overlay]').boundingBox();
  const x = box.x + box.width * fx;
  const y = box.y + box.height * fy;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let s = 1; s <= steps; s++) await page.mouse.move(x + s * 9, y + s * 4);
  await page.mouse.up();
  await page.waitForTimeout(250);
  return { before, after: await countAnnotations(page) };
}

async function saveAndRead(page) {
  const dl = await saveAndDownload(page);
  if (!dl.ok) return { ok: false, error: dl.error };
  const bytes = await readFile(dl.path);
  return { ok: true, path: dl.path, bytes, parsed: await readPdf(bytes) };
}

async function waitReady(page) {
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
}

const browser = await launch();
const { context, page, issues } = await newPage(browser);
try {
  // ---------------- DESKTOP 1440x1000 ----------------
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  check('desktop: no horizontal overflow before load', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await pick(page, { name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await waitReady(page);
  check('open PDF: two sheets', (await page.locator('[data-stage] [data-page-index]').count()) === 2);
  check('desktop: no horizontal overflow after load', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // ---- Freehand ink + highlighter ----
  await page.getByLabel('Draw', { exact: true }).check();
  const ink = await drawStroke(page, 0.12, 0.45);
  check('place ink (Draw)', ink.after === ink.before + 1, `count ${ink.before}->${ink.after}`);
  await page.getByLabel('Highlighter', { exact: true }).check();
  const marker = await drawStroke(page, 0.12, 0.6);
  check('place marker (Highlighter)', marker.after === marker.before + 1, `count ${marker.before}->${marker.after}`);
  check('highlighter stroke uses 35% opacity', (await page.locator('[data-ink-of]').last().getAttribute('stroke-opacity')) === '0.35');

  // ---- Click placement: highlight + note ----
  await page.getByLabel('Highlight', { exact: true }).check();
  const beforeHl = await countAnnotations(page);
  const hbox = await page.locator('[data-overlay]').boundingBox();
  await page.locator('[data-overlay]').click({ position: { x: hbox.width * 0.72, y: hbox.height * 0.06 } });
  await page.waitForTimeout(150);
  check('place highlight by click', (await countAnnotations(page)) === beforeHl + 1);
  await page.getByLabel('Note', { exact: true }).check();
  await page.locator('[data-note]').fill('Check this figure');
  const beforeNote = await countAnnotations(page);
  await page.locator('[data-overlay]').click({ position: { x: hbox.width * 0.62, y: hbox.height * 0.72 } });
  await page.waitForTimeout(150);
  check('place note by click', (await countAnnotations(page)) === beforeNote + 1);

  // ---- Remaining kinds via Enter ----
  const enterKinds = [
    ['underline', 'Underline'], ['strikethrough', 'Strikethrough'], ['squiggle', 'Squiggle'],
    ['text', 'Add text'], ['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['line', 'Line'],
    ['arrow', 'Arrow'], ['checkmark', 'Checkmark'], ['cross', 'Cross'],
  ];
  for (const [kind, label] of enterKinds) {
    try {
      if (['Rectangle', 'Ellipse', 'Line', 'Arrow', 'Checkmark', 'Cross'].includes(label)) await page.locator('[data-shapes] summary').click();
      await page.getByLabel(label, { exact: true }).check();
      if (kind === 'text') {
        await page.locator('[data-overlay]').focus();
        await page.keyboard.press('Enter');
        await page.locator('[data-inline-editor]').waitFor({ timeout: 5000 });
        await page.locator('[data-inline-editor]').fill('Review copy');
        await page.locator('[data-inline-editor]').press('Escape');
        check('place text with inline editor', true);
      } else {
        const r = await placeByEnter(page);
        check(`place ${kind}`, r.ok, `count ${r.before}->${r.after}`);
      }
    } catch (e) {
      check(`place ${kind}`, false, String(e).slice(0, 250));
      await page.screenshot({ path: path.join(here, 'shots', `desktop-place-${kind}.png`) }).catch(() => {});
    }
  }

  // ---- Image ----
  try {
    await page.getByLabel('Image', { exact: true }).check();
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 120; c.height = 60;
      const g = c.getContext('2d');
      g.fillStyle = '#3366cc'; g.fillRect(0, 0, 120, 60);
      return c.toDataURL().split(',')[1];
    });
    await page.locator('[data-image]').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForFunction(() => /place the image/i.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const statusText = await page.locator('[data-status]').textContent();
    const r = await placeByEnter(page);
    check('place image', r.ok && /place the image/i.test(statusText || ''), `count ${r.before}->${r.after} status=${JSON.stringify(statusText)}`);
  } catch (e) {
    check('place image', false, String(e).slice(0, 250));
  }
  check('all 15 annotation kinds placed', (await countAnnotations(page)) === 15, String(await countAnnotations(page)));

  // ---- Colour on a selected highlight ----
  await page.getByRole('button', { name: /Select Highlight/ }).first().click();
  await page.locator('[data-color][value="blue"]').check();
  const bgBlue = await page.locator('[data-annotation][data-selected]').evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator('[data-color][value="red"]').check();
  const bgRed = await page.locator('[data-annotation][data-selected]').evaluate((el) => getComputedStyle(el).backgroundColor);
  check('color: highlight switches blue then red', bgBlue === 'rgb(34, 81, 255)' && bgRed === 'rgb(213, 31, 49)', `${bgBlue} / ${bgRed}`);

  // ---- Opacity + rotation controls ----
  await page.locator('[data-style="opacity"]').fill('70');
  await page.locator('[data-style="opacity"]').press('Tab');
  const opacity = await page.locator('[data-annotation][data-selected]').evaluate((el) => el.style.opacity);
  await page.locator('[data-style="angle"]').fill('30');
  await page.locator('[data-style="angle"]').press('Tab');
  const transform = await page.locator('[data-annotation][data-selected]').evaluate((el) => el.style.transform);
  check('style: opacity 70 and rotation 30 applied', opacity === '0.7' && /rotate\(30deg\)/.test(transform), `${opacity} / ${transform}`);
  await page.locator('[data-style="angle"]').fill('0');
  await page.locator('[data-style="angle"]').press('Tab');
  await page.waitForTimeout(200);

  // ---- Note background ----
  await page.getByRole('button', { name: /Select Note/ }).first().click();
  const colorLabel = await page.locator('[data-color-label]').textContent();
  await page.locator('[data-color][value="red"]').check();
  const noteBg = await page.locator('[data-annotation][data-kind="note"][data-selected]').evaluate((el) => getComputedStyle(el).backgroundColor);
  check('note: background label + red background', colorLabel === 'Note background' && noteBg === 'rgb(213, 31, 49)', `${colorLabel} / ${noteBg}`);

  // ---- Filled shape ----
  await page.getByRole('button', { name: /Select Rectangle/ }).first().click();
  await page.locator('[data-filled]').check();
  const filledBg = await page.locator('[data-annotation][data-kind="rect"][data-selected]').evaluate((el) => getComputedStyle(el).backgroundColor);
  check('shape: filled rectangle gets a fill', filledBg !== 'rgba(0, 0, 0, 0)' && filledBg !== 'transparent', filledBg);

  // ---- Undo / Redo ----
  await page.getByLabel('Highlight', { exact: true }).check();
  const fresh = await placeByEnter(page);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.waitForTimeout(400);
  const afterUndo = await countAnnotations(page);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.waitForTimeout(400);
  const afterRedo = await countAnnotations(page);
  check('undo/redo', fresh.ok && afterUndo === fresh.after - 1 && afterRedo === fresh.after, `${fresh.after}->${afterUndo}->${afterRedo}`);

  // ---- Duplicate / Delete ----
  await page.locator('[data-annotations] .annotation-select').first().click();
  const beforeDup = await countAnnotations(page);
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  const afterDup = await countAnnotations(page);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const afterDel = await countAnnotations(page);
  check('duplicate/delete', afterDup === beforeDup + 1 && afterDel === beforeDup, `${beforeDup}->${afterDup}->${afterDel}`);

  // ---- Keyboard move + resize (fresh highlight, away from page edges) ----
  await page.getByLabel('Highlight', { exact: true }).check();
  await placeByEnter(page);
  const node = page.locator('[data-annotation][data-selected]');
  await node.focus();
  const leftBefore = await node.evaluate((el) => el.style.left);
  await page.keyboard.press('ArrowRight');
  const leftAfter = await node.evaluate((el) => el.style.left);
  const widthBefore = await node.evaluate((el) => el.style.width);
  await page.keyboard.press('+');
  const widthAfter = await node.evaluate((el) => el.style.width);
  check('keyboard: arrow moves, + resizes', leftBefore !== leftAfter && widthBefore !== widthAfter, `${leftBefore}->${leftAfter}, ${widthBefore}->${widthAfter}`);

  // ---- Resize handle drag ----
  const resize = page.locator('[data-resize]');
  const resizeVisible = await resize.isVisible();
  const w0 = await page.locator('[data-annotation][data-selected]').evaluate((el) => el.style.width);
  if (resizeVisible) {
    const rb = await resize.boundingBox();
    await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
    await page.mouse.down();
    await page.mouse.move(rb.x + rb.width / 2 + 45, rb.y + rb.height / 2 + 30, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  const w1 = await page.locator('[data-annotation][data-selected]').evaluate((el) => el.style.width);
  check('resize handle drag', resizeVisible && w0 !== w1, `visible=${resizeVisible} ${w0}->${w1}`);

  // ---- Zoom ----
  const zoomLabel = page.locator('[data-zoom]');
  const zoomStart = await zoomLabel.textContent();
  const sheetW0 = (await page.locator('[data-sheet]').first().boundingBox()).width;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(500);
  const zoomIn = await zoomLabel.textContent();
  const sheetW1 = (await page.locator('[data-sheet]').first().boundingBox()).width;
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.waitForTimeout(500);
  const zoomOut = await zoomLabel.textContent();
  await page.getByRole('button', { name: 'Fit width' }).click();
  await page.waitForTimeout(500);
  const zoomFit = await zoomLabel.textContent();
  check('zoom in/out/fit', zoomStart === '100%' && zoomIn === '125%' && zoomOut === '100%' && !!zoomFit && sheetW1 > sheetW0, `${zoomStart}->${zoomIn}->${zoomOut}->fit=${zoomFit}, sheet ${Math.round(sheetW0)}->${Math.round(sheetW1)}`);

  // ---- Pan ----
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(600);
  await page.getByLabel('Hand', { exact: true }).check();
  const stage = page.locator('[data-stage]');
  const scrollBefore = await stage.evaluate((el) => el.scrollLeft);
  const sb = await stage.boundingBox();
  const px = sb.x + sb.width * 0.6;
  const py = Math.min(500, sb.y + 300);
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px - 220, py, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const scrollAfter = await stage.evaluate((el) => el.scrollLeft);
  check('pan: drag scrolls the preview', scrollAfter > scrollBefore, `${scrollBefore}->${scrollAfter}`);

  // ---- Save all (except redact), verify export ----
  await page.getByLabel('Select', { exact: true }).check();
  // clear the rotation on the selected highlight so its box stays simple: not needed for export
  const firstSave = await saveAndRead(page);
  if (!firstSave.ok) {
    check('save all: export succeeds', false, firstSave.error);
  } else {
    check('save all: export succeeds', true, `bytes=${firstSave.bytes.length}`);
    const { pageCount, pages, ops1 } = firstSave.parsed;
    check('save all: page count kept (2)', pageCount === 2, String(pageCount));
    check('save all: note + text present in page 1', pages[0].includes('Check this figure') && pages[0].includes('Review copy'), JSON.stringify(pages[0].slice(0, 120)));
    check('save all: vector fills & strokes present', ops1.paints.includes(OPS.fill) && ops1.paints.includes(OPS.stroke));
    check('save all: image annotation painted', ops1.names.includes('paintImageXObject'));

    // ---- Re-open the download in a fresh session ----
    const savedCopy = path.join(here, 'shots', 'roundtrip-saved.pdf');
    await copyFile(firstSave.path, savedCopy);
    const { context: rc, page: rp, issues: rissues } = await newPage(browser);
    await rp.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
    await pick(rp, savedCopy);
    let reopened = false;
    try {
      await rp.getByText('Page 1 ready.').waitFor({ timeout: 20000 });
      reopened = true;
    } catch {}
    check('re-open download: annotator accepts its own output', reopened && (await rp.locator('[data-stage] [data-page-index]').count()) === 2, `reopened=${reopened} sheets=${await rp.locator('[data-stage] [data-page-index]').count()}`);
    check('console clean: re-open', rissues.consoleErrors.length + rissues.pageErrors.length + rissues.failedRequests.length === 0, JSON.stringify(rissues).slice(0, 300));
    await rc.close();
  }

  // ---- Watermark (before redact, so text stays extractable) ----
  await page.getByText('Adjust annotations').click();
  await page.getByText('Watermark', { exact: true }).click();
  await page.locator('[data-watermark]').fill('DRAFT');
  const wmSave = await saveAndRead(page);
  if (!wmSave.ok) check('watermark: export succeeds', false, wmSave.error);
  else check('watermark: appears on both pages', wmSave.parsed.pages[0].includes('DRAFT') && wmSave.parsed.pages[1].includes('DRAFT'), JSON.stringify(wmSave.parsed.pages.map((p) => p.slice(0, 40))));

  // ---- Redact ----
  await page.getByText('Adjust annotations').click();
  await page.getByLabel('Redact', { exact: true }).check();
  check('redact warning visible', await page.locator('[data-redact-warning]').isVisible());
  const redactPlace = await placeByEnter(page);
  check('place redact', redactPlace.ok, `count ${redactPlace.before}->${redactPlace.after}`);
  const redactSave = await saveAndRead(page);
  if (!redactSave.ok) check('redact: export succeeds', false, redactSave.error);
  else {
    const { pageCount, pages, ops1 } = redactSave.parsed;
    check('redact: export succeeds, page count kept', pageCount === 2, String(pageCount));
    check('redact: page 1 rasterized, original text gone', ops1.names.includes('paintImageXObject') && !pages[0].includes('Original report line one'), `text=${JSON.stringify(pages[0].slice(0, 60))}`);
  }

  // ---- Start over ----
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.waitForTimeout(400);
  check('start over: workspace cleared', (await page.locator('[data-workspace]').evaluate((el) => el.hidden)) && (await countAnnotations(page)) === 0);

  // ---------------- INVALID OPERATIONS + SEARCH + ERASER ----------------
  const { context: context2, page: page2, issues: issues2 } = await newPage(browser);
  await page2.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page2, { name: 'report2.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await waitReady(page2);

  await page2.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await page2.waitForTimeout(400);
  const nothingError = (await page2.locator('[data-error]').textContent())?.trim();
  check('invalid: save with no annotations gives guidance', /Add at least one/.test(nothingError || ''), JSON.stringify(nothingError));

  // Empty note
  await page2.getByLabel('Note', { exact: true }).check();
  const box2 = await page2.locator('[data-overlay]').boundingBox();
  await page2.locator('[data-overlay]').click({ position: { x: box2.width * 0.5, y: box2.height * 0.5 } });
  await page2.locator('[data-inline-editor]').waitFor({ timeout: 5000 });
  check('note: inline editor focused on placement', await page2.evaluate(() => document.activeElement?.hasAttribute('data-inline-editor')));
  await page2.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await page2.waitForTimeout(600);
  const emptyNoteError = (await page2.locator('[data-error]').textContent())?.trim();
  check('invalid: empty note rejected with guidance', !!emptyNoteError && emptyNoteError.includes('has no text') && (await page2.getByRole('link', { name: /Download PDF/ }).count()) === 0, JSON.stringify(emptyNoteError));

  // Over-long note (re-open the inline editor, since Save closed it; bypass maxlength like a paste from another app)
  await page2.locator('[data-annotation][data-kind="note"]').click();
  await page2.locator('[data-inline-editor]').waitFor({ timeout: 5000 });
  await page2.locator('[data-inline-editor]').evaluate((el) => {
    el.value = 'A'.repeat(600);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page2.waitForTimeout(300);
  const longError = (await page2.locator('[data-error]').textContent())?.trim();
  await page2.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await page2.waitForTimeout(800);
  const longSaveError = (await page2.locator('[data-error]').textContent())?.trim();
  check('invalid: >500-char note rejected without crash', !!longError && !!longSaveError && (await page2.getByRole('link', { name: /Download PDF/ }).count()) === 0, `live=${JSON.stringify(longError)} save=${JSON.stringify(longSaveError)}`);

  // Search
  await page2.getByText('Pages & search').click();
  await page2.getByLabel('Find in PDF').fill('appendix');
  await page2.getByText('Find next').click();
  await page2.waitForTimeout(500);
  const searchStatus = (await page2.locator('[data-status]').textContent())?.trim();
  check('search: finds text on page 2', /Found on page 2/.test(searchStatus || ''), JSON.stringify(searchStatus));
  await page2.getByRole('button', { name: 'Go to page 1' }).click();

  // Eraser removes an ink stroke
  await page2.getByLabel('Draw', { exact: true }).check();
  const eraserInk = await drawStroke(page2, 0.2, 0.4);
  await page2.getByLabel('Eraser', { exact: true }).check();
  await page2.locator('[data-annotation][data-kind="ink"]').first().click();
  await page2.waitForTimeout(300);
  check('eraser removes an ink stroke', eraserInk.after === eraserInk.before + 1 && (await page2.locator('[data-annotation][data-kind="ink"]').count()) === 0);

  // ---------------- HUGE STROKE ----------------
  const { context: context3, page: page3, issues: issues3 } = await newPage(browser);
  await page3.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page3, { name: 'report3.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await waitReady(page3);
  await page3.getByLabel('Draw', { exact: true }).check();
  await page3.locator('[data-overlay]').evaluate((overlay) => {
    const rect = overlay.getBoundingClientRect();
    const fire = (type, x, y) =>
      overlay.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, isPrimary: true, button: 0,
        buttons: type === 'pointerup' ? 0 : 1, pointerId: 9,
        clientX: rect.left + x, clientY: rect.top + y,
      }));
    fire('pointerdown', 10, 10);
    for (let i = 0; i < 2600; i++) {
      const t = i / 2600;
      fire('pointermove', 10 + t * (rect.width - 20), 10 + Math.abs(Math.sin(t * 40)) * (rect.height - 20));
    }
    fire('pointerup', rect.width - 10, rect.height - 10);
  });
  await page3.waitForTimeout(600);
  const hugeCount = await countAnnotations(page3);
  const hugeSave = await saveAndDownload(page3);
  check('huge stroke: placed and saved (or clearly rejected)', hugeCount === 1 && (hugeSave.ok || /points|stroke/i.test(hugeSave.error || '')), `count=${hugeCount} save=${JSON.stringify(hugeSave.ok ? 'ok' : hugeSave.error)}`);

  // ---------------- MOBILE 390x844 ----------------
  const { context: context4, page: page4, issues: issues4 } = await newPage(browser, { width: 390, height: 844 });
  await page4.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await page4.waitForTimeout(1000);
  const overflowBefore = await page4.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await pick(page4, { name: 'report4.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await waitReady(page4);
  await page4.waitForTimeout(500);
  const overflowAfter = await page4.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('mobile: no page overflow before/after load', overflowBefore <= 1 && overflowAfter <= 1, `${overflowBefore}px, ${overflowAfter}px`);
  const panelOverflow = await page4.locator('.edit-panel').evaluate((el) => el.scrollWidth - el.clientWidth);
  check('mobile: settings panel fits', panelOverflow <= 1, `${panelOverflow}px`);
  await page4.getByLabel('Note', { exact: true }).check();
  await page4.locator('[data-note]').fill('Mobile note');
  const mobilePlace = await placeByEnter(page4);
  check('mobile: note placed', mobilePlace.ok);
  const mobileSave = await saveAndRead(page4);
  check('mobile: save + export works', !!mobileSave.ok && mobileSave.parsed.pageCount === 2, mobileSave.ok ? `pages=${mobileSave.parsed.pageCount}` : mobileSave.error);
  await page4.screenshot({ path: path.join(here, 'shots', 'mobile-after-save.png') }).catch(() => {});

  // ---------------- LANDING ROUTE ----------------
  const { context: context5, page: page5, issues: issues5 } = await newPage(browser);
  await page5.goto(BASE + '/pdf-tools/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page5, path.join(here, '../../..', '.scratch/pdf-edge-corpus/files/simple-3p.pdf'));
  await waitReady(page5);
  await page5.locator('[data-overlay]').focus();
  await page5.keyboard.press('Enter');
  await page5.waitForTimeout(400);
  const landingCount = await countAnnotations(page5);
  const landingSave = await saveAndRead(page5);
  check('landing route: annotate + export', landingCount === 1 && landingSave.ok && landingSave.parsed.pageCount === 3, landingSave.ok ? `pages=${landingSave.parsed.pageCount}` : landingSave.error);
  await page5.screenshot({ path: path.join(here, 'shots', 'landing-desktop.png') }).catch(() => {});

  // ---------------- Console / page errors / failed requests ----------------
  for (const [label, set] of [['desktop', issues], ['invalid-note', issues2], ['huge-stroke', issues3], ['mobile', issues4], ['landing', issues5]]) {
    check(`console clean: ${label}`, set.consoleErrors.length === 0 && set.pageErrors.length === 0 && set.failedRequests.length === 0, JSON.stringify(set).slice(0, 600));
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
await writeFile(path.join(here, 'interactive-results.json'), JSON.stringify(results, null, 2));
console.log(`\n==== ${results.length - failed.length}/${results.length} checks passed, ${failed.length} failed ====`);
