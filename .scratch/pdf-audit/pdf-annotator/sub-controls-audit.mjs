import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  launch,
  newPage,
  pick,
  waitReady,
  sheetReady,
  saveAndDownload,
  readPdf,
  overflow,
  shot,
  here,
  BASE,
  MOBILE,
} from './sub-lib.mjs';

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  [' + String(detail).slice(0, 160) + ']' : ''));
}

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}
const fixture = path.join(here, 'sub-two-page.pdf');
await writeFile(fixture, await twoPagePdf());

async function waitCount(page, n, timeout = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await page.locator('[data-annotation]').count()) === n) return true;
    await page.waitForTimeout(50);
  }
  return false;
}

async function place(page, fx = 0.3, fy = 0.3) {
  const before = await page.locator('[data-annotation]').count();
  const box = await page.locator('[data-overlay]').boundingBox();
  await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  return waitCount(page, before + 1);
}

async function drawStroke(page, fx = 0.25, fy = 0.35) {
  const before = await page.locator('[data-annotation]').count();
  const box = await page.locator('[data-overlay]').boundingBox();
  const x = box.x + box.width * fx;
  const y = box.y + box.height * fy;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) await page.mouse.move(x + step * 10, y + step * 5);
  await page.mouse.up();
  return waitCount(page, before + 1);
}

async function waitError(page, pattern, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const text = (await page.locator('[data-error]').textContent().catch(() => '')) ?? '';
    if (pattern.test(text)) return text;
    await page.waitForTimeout(100);
  }
  return (await page.locator('[data-error]').textContent().catch(() => '')) ?? '';
}

async function openFixture(page, route = '/app/pdf-annotator/') {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await pick(page, fixture);
  await waitReady(page);
  return sheetReady(page);
}

const browser = await launch();
const issuesAll = [];
try {
  // ---------- A: core controls, save, roundtrip ----------
  {
    const { context, page, issues } = await newPage(browser);
    issuesAll.push(['core', issues]);
    check('core: fixture opens', await openFixture(page), '');
    check('core: two sheets', (await page.locator('[data-stage] [data-page-index]').count()) === 2, '');

    check('control: highlight placed', await place(page, 0.2, 0.15), '');
    const hl = page.locator('[data-annotation][data-kind="highlight"]').last();
    check(
      'control: default highlight is 45% yellow',
      (await hl.evaluate((el) => getComputedStyle(el).backgroundColor)) === 'rgb(255, 230, 89)' &&
        (await hl.evaluate((el) => getComputedStyle(el).opacity)) === '0.45',
      await hl.evaluate((el) => getComputedStyle(el).backgroundColor + ' / ' + getComputedStyle(el).opacity),
    );

    await page.getByLabel('Blue', { exact: true }).check();
    check('control: blue highlight placed', await place(page, 0.25, 0.62), '');
    const hlBlue = page.locator('[data-annotation][data-kind="highlight"]').last();
    check(
      'control: blue color applied',
      (await hlBlue.evaluate((el) => getComputedStyle(el).backgroundColor)) === 'rgb(34, 81, 255)',
      await hlBlue.evaluate((el) => getComputedStyle(el).backgroundColor),
    );

    await page.getByLabel('Note', { exact: true }).check();
    await page.locator('[data-note]').fill('Control note');
    check('control: note placed', await place(page, 0.6, 0.35), '');
    check(
      'control: note listed',
      (await page.locator('[data-annotations]').textContent()).includes('Note'),
      await page.locator('[data-annotations]').textContent(),
    );

    await page.getByLabel('Draw', { exact: true }).check();
    check('control: freehand stroke placed', await drawStroke(page, 0.1, 0.75), '');
    check('control: ink path rendered', (await page.locator('[data-ink-of]').count()) >= 1, '');

    // Undo / redo
    const countBeforeUndo = await page.locator('[data-annotation]').count();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    check(
      'control: undo removes last',
      (await page.locator('[data-annotation]').count()) === countBeforeUndo - 1,
      `${countBeforeUndo} -> ${await page.locator('[data-annotation]').count()}`,
    );
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    check('control: redo restores', (await page.locator('[data-annotation]').count()) === countBeforeUndo, '');

    // Delete via command
    const noteChip = page.locator('[data-annotation][data-kind="note"]').last();
    await noteChip.click();
    const beforeDelete = await page.locator('[data-annotation]').count();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    check('control: Delete command removes selection', (await page.locator('[data-annotation]').count()) === beforeDelete - 1, '');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();

    // Delete via list icon
    const beforeListDelete = await page.locator('[data-annotation]').count();
    await page.locator('[data-annotations] .annotation-delete').first().click();
    check('control: list delete icon removes annotation', (await page.locator('[data-annotation]').count()) === beforeListDelete - 1, '');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();

    // Zoom
    check('zoom: starts at 100%', (await page.locator('[data-zoom]').textContent()) === '100%', await page.locator('[data-zoom]').textContent());
    const sheetWidth100 = (await page.locator('[data-sheet]').boundingBox()).width;
    await page.getByRole('button', { name: 'Zoom in' }).click();
    check('zoom: + goes to 125%', (await page.locator('[data-zoom]').textContent()) === '125%', await page.locator('[data-zoom]').textContent());
    const sheetWidth125 = (await page.locator('[data-sheet]').boundingBox()).width;
    check('zoom: sheet grows', sheetWidth125 > sheetWidth100, `${sheetWidth100} -> ${sheetWidth125}`);
    await page.getByRole('button', { name: 'Zoom out' }).click();
    check('zoom: - returns to 100%', (await page.locator('[data-zoom]').textContent()) === '100%', '');
    await page.getByRole('button', { name: 'Fit width' }).click();
    const fit = parseInt(await page.locator('[data-zoom]').textContent(), 10);
    check('zoom: Fit width keeps a valid zoom', fit >= 100 && fit <= 500, fit);

    // Pan at 200%
    for (let i = 0; i < 6 && (await page.locator('[data-zoom]').textContent()) !== '200%'; i += 1) {
      await page.getByRole('button', { name: 'Zoom in' }).click();
    }
    const stage = page.locator('[data-stage]');
    const stageBox = await stage.boundingBox();
    const canScroll = await stage.evaluate((el) => el.scrollWidth > el.clientWidth);
    await page.getByLabel('Hand', { exact: true }).check();
    const scrollBefore = await stage.evaluate((el) => el.scrollLeft);
    const yBefore = await page.evaluate(() => window.scrollY);
    const startX = stageBox.x + stageBox.width * 0.7;
    const startY = Math.min(stageBox.y + 400, 700);
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let i = 1; i <= 10; i += 1) await page.mouse.move(startX - i * 20, startY - i * 10);
    await page.mouse.up();
    const scrollAfter = await stage.evaluate((el) => el.scrollLeft);
    const yAfter = await page.evaluate(() => window.scrollY);
    check('pan: stage can overflow at 200%', canScroll, '');
    check(
      'pan: drag scrolls the preview by the drag distance',
      scrollAfter - scrollBefore === 200 && yAfter - yBefore === 100,
      `x ${scrollBefore}->${scrollAfter}, y ${yBefore}->${yAfter}`,
    );
    await page.getByLabel('Select', { exact: true }).check();
    await page.getByRole('button', { name: 'Fit width' }).click();

    // Save and verify output
    const annotationsBeforeSave = await page.locator('[data-annotation]').count();
    const dl = await saveAndDownload(page);
    check('save: export succeeds', dl.ok, dl.error ?? dl.suggested);
    if (dl.ok) {
      const parsed = await readPdf(await readFile(dl.path));
      check('save: page count kept (2)', parsed.pageCount === 2, parsed.pageCount);
      const flat = parsed.pages.join(' ').replace(/\s+/g, ' ');
      check('save: note text present', flat.includes('Control note'), flat.slice(0, 120));
      check(
        'save: vector fill and stroke present',
        parsed.paintOps.includes(OPS.fill) && parsed.paintOps.includes(OPS.stroke),
        Array.from(new Set(parsed.paintOps)).join(','),
      );
      check(
        'save: summary shows annotation count',
        (await page.locator('[data-summary]').textContent()).includes(String(annotationsBeforeSave) + ' annotations'),
        await page.locator('[data-summary]').textContent(),
      );

      await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
      await pick(page, dl.path);
      await waitReady(page);
      check('reopen: exported PDF opens again', (await page.locator('[data-stage] [data-page-index]').count()) === 2, '');
      check('reopen: exported page renders', await sheetReady(page), '');
    }
    await context.close();
  }

  // ---------- B: shapes + text style controls ----------
  {
    const { context, page, issues } = await newPage(browser);
    issuesAll.push(['shapes', issues]);
    check('shapes: fixture opens', await openFixture(page), '');
    await page.locator('[data-shapes] summary').click();
    const slots = [
      ['Rectangle', 0.02, 0.55],
      ['Ellipse', 0.55, 0.62],
      ['Line', 0.02, 0.75],
      ['Arrow', 0.55, 0.75],
      ['Checkmark', 0.02, 0.9],
      ['Cross', 0.55, 0.9],
    ];
    for (const [shape, fx, fy] of slots) {
      if (!(await page.locator('[data-shapes]').evaluate((el) => el.open))) await page.locator('[data-shapes] summary').click();
      await page.getByLabel(shape, { exact: true }).check();
      check(`shape: ${shape} placed`, await place(page, fx, fy), `at ${fx},${fy}`);
    }
    check('shape: all six shape kinds present', (await page.locator('[data-annotation][data-kind="rect"], [data-annotation][data-kind="ellipse"], [data-annotation][data-kind="line"], [data-annotation][data-kind="arrow"], [data-annotation][data-kind="checkmark"], [data-annotation][data-kind="cross"]').count()) === 6, '');

    // Shape style: stroke width, rotation, filled
    const rectChip = page.locator('[data-annotation][data-kind="rect"]').last();
    await rectChip.click();
    const borderBefore = await rectChip.evaluate((el) => getComputedStyle(el).borderTopWidth);
    await page.locator('[data-stroke]').selectOption('8');
    const borderAfter = await rectChip.evaluate((el) => getComputedStyle(el).borderTopWidth);
    check('control: stroke width changes shape border', parseFloat(borderAfter) > parseFloat(borderBefore), `${borderBefore} -> ${borderAfter}`);
    await page.locator('[data-style="angle"]').fill('30');
    await page.locator('[data-style="angle"]').press('Tab');
    check('control: rotation applied', /rotate\(30deg\)|matrix/.test(await rectChip.evaluate((el) => el.style.transform)), await rectChip.evaluate((el) => el.style.transform));
    await page.getByLabel('Filled shape', { exact: true }).check();
    check(
      'control: filled shape gets a background',
      (await rectChip.evaluate((el) => getComputedStyle(el).backgroundColor)) !== 'rgba(0, 0, 0, 0)',
      await rectChip.evaluate((el) => getComputedStyle(el).backgroundColor),
    );

    // Text tool + font controls
    await page.getByLabel('Add text', { exact: true }).check();
    check('control: text placed', await place(page, 0.72, 0.2), '');
    const textEditor = page.locator('[data-inline-editor]');
    check('control: text inline editor focused', await textEditor.evaluate((el) => el === document.activeElement), '');
    await textEditor.fill('Control text');
    await textEditor.press('Escape');
    const textChip = page.locator('[data-annotation][data-kind="text"]').last();
    await textChip.click();
    await page.getByRole('combobox', { name: 'Font', exact: true }).selectOption('times');
    await page.getByLabel('Bold', { exact: true }).check();
    check(
      'control: font family/weight applied',
      /Times/.test(await textChip.evaluate((el) => getComputedStyle(el).fontFamily)) &&
        (await textChip.evaluate((el) => getComputedStyle(el).fontWeight)) === '700',
      await textChip.evaluate((el) => getComputedStyle(el).fontFamily + ' ' + getComputedStyle(el).fontWeight),
    );
    await context.close();
  }

  // ---------- C: highlighter opacity + eraser ----------
  {
    const { context, page, issues } = await newPage(browser);
    issuesAll.push(['highlighter', issues]);
    check('highlighter: fixture opens', await openFixture(page), '');
    await page.getByLabel('Highlighter', { exact: true }).check();
    check('control: highlighter stroke placed', await drawStroke(page, 0.2, 0.3), '');
    const opacity = await page.locator('[data-ink-of]').last().getAttribute('stroke-opacity');
    check('control: highlighter uses 35% opacity', opacity === '0.35', opacity);
    await page.getByLabel('Draw', { exact: true }).check();
    await drawStroke(page, 0.2, 0.6);
    const inkBeforeErase = await page.locator('[data-annotation][data-kind="ink"]').count();
    await page.getByLabel('Eraser', { exact: true }).check();
    await page.locator('[data-annotation][data-kind="ink"]').last().click();
    await waitCount(page, (await page.locator('[data-annotation]').count()) - 1);
    check(
      'control: eraser removes ink',
      (await page.locator('[data-annotation][data-kind="ink"]').count()) === inkBeforeErase - 1,
      `${inkBeforeErase} -> ${await page.locator('[data-annotation][data-kind="ink"]').count()}`,
    );
    await context.close();
  }

  // ---------- D: invalid operations ----------
  {
    const { context, page, issues } = await newPage(browser);
    issuesAll.push(['invalid', issues]);
    check('invalid: fixture opens', await openFixture(page), '');

    await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
    check('invalid: save without annotations gives guidance', /Add at least one/.test(await waitError(page, /Add at least one/)), await page.locator('[data-error]').textContent());

    await page.getByLabel('Note', { exact: true }).check();
    const box = await page.locator('[data-overlay]').boundingBox();
    await page.locator('[data-overlay]').click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
    check('invalid: empty note opens inline editor focused', await page.locator('[data-inline-editor]').evaluate((el) => el === document.activeElement), '');
    await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
    check('invalid: empty note rejected with guidance', /has no text/.test(await waitError(page, /has no text/)), await page.locator('[data-error]').textContent());

    // maxlength=500 caps real typing; push 600 programmatically to exercise the guard.
    await page.locator('[data-note]').evaluate((el) => {
      el.value = 'A'.repeat(600);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    check('invalid: live 500-char warning', /Keep notes to 500/.test(await waitError(page, /Keep notes to 500/)), await page.locator('[data-error]').textContent());
    await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
    check('invalid: over-long note rejected', /too long/i.test(await waitError(page, /too long/i)), await page.locator('[data-error]').textContent());
    check('invalid: no download offered after rejection', (await page.getByRole('link', { name: /Download PDF/ }).count()) === 0, '');
    await shot(page, 'sub-invalid-note-desktop.png');
    await context.close();
  }

  // ---------- E: huge stroke ----------
  {
    const { context, page, issues } = await newPage(browser);
    issuesAll.push(['huge-stroke', issues]);
    check('huge stroke: fixture opens', await openFixture(page), '');
    await page.getByLabel('Draw', { exact: true }).check();
    await page.locator('[data-overlay]').evaluate((overlay) => {
      const rect = overlay.getBoundingClientRect();
      const at = (fx, fy) => ({ clientX: rect.left + rect.width * fx, clientY: rect.top + rect.height * fy });
      const fire = (type, point) =>
        overlay.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            pointerId: 11,
            ...point,
          }),
        );
      fire('pointerdown', at(0.05, 0.1));
      for (let i = 1; i <= 2500; i += 1) {
        fire('pointermove', at(0.05 + 0.9 * (i / 2500), 0.1 + 0.8 * Math.abs(Math.sin(i / 25))));
      }
      fire('pointerup', at(0.95, 0.9));
    });
    check('huge stroke: placed', (await page.locator('[data-annotation][data-kind="ink"]').count()) === 1, '');
    const t0 = Date.now();
    const dl = await saveAndDownload(page, 180000);
    check('huge stroke: export succeeds (capped, no crash)', dl.ok, dl.error ?? `${Date.now() - t0}ms`);
    if (dl.ok) {
      const parsed = await readPdf(await readFile(dl.path));
      check('huge stroke: page count kept', parsed.pageCount === 2, parsed.pageCount);
      check('huge stroke: stroke painted', parsed.paintOps.includes(OPS.stroke), '');
    }
    await context.close();
  }

  // ---------- F: mobile 390x844 ----------
  {
    const { context, page, issues } = await newPage(browser, MOBILE);
    issuesAll.push(['mobile', issues]);
    await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
    const before = await overflow(page);
    check('mobile: no horizontal overflow before load', before.doc <= 0 && before.body <= 0, JSON.stringify(before));
    await pick(page, fixture);
    await waitReady(page);
    await sheetReady(page);
    const after = await overflow(page);
    check('mobile: no horizontal overflow after load', after.doc <= 0 && after.body <= 0, JSON.stringify(after));
    const panel = await page.locator('.edit-panel').evaluate((el) => el.scrollWidth - el.clientWidth);
    check('mobile: settings panel fits', panel <= 1, panel + 'px');
    await page.getByLabel('Note', { exact: true }).check();
    await page.locator('[data-note]').fill('Mobile note');
    check('mobile: note placed', await place(page, 0.35, 0.4), '');
    const dl = await saveAndDownload(page, 120000);
    check('mobile: save + export works', dl.ok, dl.error ?? dl.suggested);
    if (dl.ok) {
      const parsed = await readPdf(await readFile(dl.path));
      check('mobile: page count kept', parsed.pageCount === 2, parsed.pageCount);
      check('mobile: note text present', parsed.pages.join(' ').includes('Mobile note'), '');
    }
    const afterSave = await overflow(page);
    check('mobile: no horizontal overflow after save', afterSave.doc <= 0 && afterSave.body <= 0, JSON.stringify(afterSave));
    await shot(page, 'sub-mobile-controls.png');
    await context.close();
  }
} finally {
  await browser.close();
}

for (const [label, issues] of issuesAll) {
  check(
    `console clean: ${label}`,
    issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0,
    JSON.stringify(issues).slice(0, 400),
  );
}
await writeFile(path.join(here, 'sub-controls-results.json'), JSON.stringify(checks, null, 2));
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) console.log('FAILED:', failed.map((c) => c.name).join(' | '));
