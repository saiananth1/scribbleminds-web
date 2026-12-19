// sign-pdf controls pass: every control, invalid inputs, drawn signatures, multi/remove/move.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import {
  CORPUS, OUT, ROUTES, DESKTOP,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, clickOverlay,
  currentSheetInfo, saveDownload, readPdfInfo, tryReadPdf, findText, contentStream, fontBaseNames, screenshot,
} from './helpers.mjs';

const results = [];
const browser = await launch('chromium');
const { context, page, problems } = await newPage(browser, DESKTOP);
let caseMarks;

function startCase(name) {
  caseMarks = marker(problems);
  return { name, checks: {}, notes: [] };
}

function check(record, key, value, expected = true) {
  record.checks[key] = { value, expected, pass: JSON.stringify(value) === JSON.stringify(expected) };
}

function finishCase(record) {
  record.telemetry = since(problems, caseMarks);
  record.pass = record.checks ? Object.values(record.checks).every((entry) => entry.pass !== false) : false;
  results.push(record);
  console.log(`${record.pass ? 'PASS' : 'FAIL'} ${record.name}`, JSON.stringify(record.checks).slice(0, 500));
}

async function fresh(fixture = 'simple-3p.pdf') {
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, fixture));
  const outcome = await waitOpenOutcome(page);
  if (outcome.kind !== 'open') throw new Error(`fixture did not open: ${JSON.stringify(outcome)}`);
  return outcome;
}

async function waitSheets(count, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const sheets = await page.locator('[data-stage] [data-page-index]').count();
    if (sheets === count) return true;
    await page.waitForTimeout(150);
  }
  return false;
}

async function signAndDownload(label) {
  await page.locator('[data-sign]').click();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
  return saveDownload(page, page.locator('[data-download]'), label);
}

async function positionAnnouncement() {
  return page.locator('[data-sig-position]').innerText().catch(() => '');
}

try {
  // 1. Empty name is blocked with a message.
  {
    const record = startCase('empty-name');
    await fresh();
    await page.locator('[data-add-signature]').click();
    check(record, 'addError', (await page.locator('[data-error]').innerText()).trim(), 'Enter the name you want to sign with.');
    await page.locator('[data-sign]').click();
    check(record, 'signError', (await page.locator('[data-error]').innerText()).trim(), 'Enter the name you want to sign with.');
    check(record, 'pinnedCount', await page.locator('[data-placed-signatures] li').count(), 0);
    check(record, 'resultHidden', await page.locator('[data-result]').isHidden());
    finishCase(record);
  }

  // 2. Unicode rejected; accented Latin accepted and round-trips.
  {
    const record = startCase('name-validation');
    await fresh();
    await page.getByLabel('Full name', { exact: true }).fill('Ana 😀');
    const unicodeError = (await page.locator('[data-error]').innerText()).trim();
    check(record, 'unicodeErrorMentionsLatin', /Latin/.test(unicodeError), true);
    await page.locator('[data-add-signature]').click();
    check(record, 'unicodeNotPinned', await page.locator('[data-placed-signatures] li').count(), 0);
    await page.getByLabel('Full name', { exact: true }).fill('José Ñúñez');
    check(record, 'counter', await page.locator('[data-name-count]').innerText(), `${'José Ñúñez'.length}/80`);
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('name-validation');
    const info = await readPdfInfo(await readFile(dl.path));
    check(record, 'accentedTextExtracted', findText(info, 'José Ñúñez').length > 0);
    check(record, 'pagesKept', info.numPages, 3);
    finishCase(record);
  }

  // 3. Huge name: chip stays inside the sheet; worst-case 80 W's; 80 narrow letters sign.
  {
    const record = startCase('huge-name');
    await fresh();
    const name = 'W'.repeat(80);
    await page.getByLabel('Full name', { exact: true }).fill(name);
    check(record, 'counter', await page.locator('[data-name-count]').innerText(), '80/80');
    const sheet = await page.locator('[data-stage] [data-sheet]').boundingBox();
    const chip = await page.locator('[data-sig-chip]').boundingBox();
    check(record, 'chipInsideSheet', chip.x >= sheet.x - 1 && chip.y >= sheet.y - 1
      && chip.x + chip.width <= sheet.x + sheet.width + 1 && chip.y + chip.height <= sheet.y + sheet.height + 1);
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    await page.locator('[data-sign]').click();
    await page.waitForTimeout(1500);
    const wError = (await page.locator('[data-error]').innerText()).trim();
    record.notes.push(`80 W outcome: ${wError || 'signed'}`);
    if (!wError) {
      await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
      const dl = await saveDownload(page, page.locator('[data-download]'), 'huge-name-w');
      const info = await readPdfInfo(await readFile(dl.path));
      check(record, 'wNameExtracted', findText(info, name.slice(0, 20)).length > 0);
      check(record, 'wPagesKept', info.numPages, 3);
    } else {
      check(record, 'wErrorIsClear', /Name too long|Enter your name/.test(wError), true);
    }
    // Narrow 80-char name should fit and sign.
    await page.goto('about:blank');
    await fresh();
    const narrow = 'A'.repeat(80);
    await page.getByLabel('Full name', { exact: true }).fill(narrow);
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    await page.locator('[data-sign]').click();
    await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
    const dl = await saveDownload(page, page.locator('[data-download]'), 'huge-name-a');
    const info = await readPdfInfo(await readFile(dl.path));
    const hit = findText(info, narrow)[0];
    check(record, 'narrowHugeExtracted', Boolean(hit));
    check(record, 'narrowHugeInsidePage', hit ? hit.nx >= 0 && hit.nx <= 1 && hit.ny >= 0 && hit.ny <= 1 : false);
    finishCase(record);
  }

  // 4. Styles and colours all applied in the exported PDF.
  {
    const record = startCase('styles-colors');
    await fresh();
    const entries = [
      { name: 'Classic Style', style: 'classic', color: 'black', fx: 0.15, fy: 0.15 },
      { name: 'Hand Style', style: 'handwritten', color: 'black', fx: 0.35, fy: 0.25 },
      { name: 'Bold Style', style: 'bold', color: 'black', fx: 0.55, fy: 0.35 },
      { name: 'Blue Ink', style: 'classic', color: 'blue', fx: 0.25, fy: 0.5 },
      { name: 'Red Ink', style: 'classic', color: 'red', fx: 0.65, fy: 0.62 },
    ];
    for (const entry of entries) {
      await page.getByLabel('Full name', { exact: true }).fill(entry.name);
      await page.locator(`input[data-style][value="${entry.style}"]`).check();
      await page.locator(`input[data-color][value="${entry.color}"]`).check();
      await clickOverlay(page, entry.fx, entry.fy);
      await page.locator('[data-add-signature]').click();
    }
    const dl = await signAndDownload('styles-colors');
    const bytes = await readFile(dl.path);
    const info = await readPdfInfo(bytes);
    const fonts = await fontBaseNames(bytes, 2);
    check(record, 'classicFont', fonts.some((f) => f.includes('Helvetica-Oblique')), true);
    check(record, 'handFont', fonts.some((f) => f.includes('Times-Italic')), true);
    check(record, 'boldFont', fonts.some((f) => f.includes('Courier-Oblique')), true);
    const stream = await contentStream(bytes, 2);
    const rg = [...stream.matchAll(/([-\d.]+) ([-\d.]+) ([-\d.]+) rg/g)].map((m) => m.slice(1, 4).map(Number));
    const near = (target) => rg.some(([r, g, b]) => Math.abs(r - target[0]) < 0.03 && Math.abs(g - target[1]) < 0.03 && Math.abs(b - target[2]) < 0.03);
    check(record, 'blackInk', near([0, 0, 0]), true);
    check(record, 'blueInk', near([0x22 / 255, 0x51 / 255, 1]), true);
    check(record, 'redInk', near([0xd5 / 255, 0x1f / 255, 0x31 / 255]), true);
    check(record, 'allNames', entries.every((e) => findText(info, e.name).length > 0), true);
    check(record, 'pagesKept', info.numPages, 3);
    finishCase(record);
  }

  // 5. Size range changes the rendered size.
  {
    const record = startCase('size-range');
    await fresh();
    const setRange = async (value) => page.locator('[data-size]').evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await page.getByLabel('Full name', { exact: true }).fill('Ali');
    await setRange(50);
    check(record, 'label50', await page.locator('[data-size-value]').innerText(), '50%');
    await clickOverlay(page, 0.3, 0.3);
    await page.locator('[data-add-signature]').click();
    await page.getByLabel('Full name', { exact: true }).fill('Bob');
    await setRange(150);
    check(record, 'label150', await page.locator('[data-size-value]').innerText(), '150%');
    await clickOverlay(page, 0.6, 0.6);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('size-range');
    const info = await readPdfInfo(await readFile(dl.path));
    const small = findText(info, 'Ali')[0];
    const large = findText(info, 'Bob')[0];
    check(record, 'bothPresent', Boolean(small && large));
    check(record, 'largeIsBigger', Boolean(small && large && large.height > small.height * 1.5), true);
    finishCase(record);
  }

  // 6. Date line toggle.
  {
    const record = startCase('date-toggle');
    await fresh();
    await page.locator('[data-include-date]').uncheck();
    await page.getByLabel('Full name', { exact: true }).fill('No Date');
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('date-toggle');
    const info = await readPdfInfo(await readFile(dl.path));
    check(record, 'namePresent', findText(info, 'No Date').length > 0);
    check(record, 'noDateLabel', info.pages[2].items.every((item) => !/Signed (by|on)/.test(item.str)));
    finishCase(record);
  }

  // 7. Multiple signatures, remove the middle one, sign the rest.
  {
    const record = startCase('multiple-remove');
    await fresh();
    const plans = [
      { name: 'Keep One', sheet: 0 },
      { name: 'Drop Two', sheet: 1 },
      { name: 'Keep Three', sheet: 2 },
    ];
    for (const plan of plans) {
      await page.getByLabel('Full name', { exact: true }).fill(plan.name);
      await clickOverlay(page, 0.5, 0.5, plan.sheet);
      await page.locator('[data-add-signature]').click();
    }
    check(record, 'threeListed', await page.locator('[data-placed-signatures] li').count(), 3);
    check(record, 'totalPinnedMarks', await page.locator('[data-stage] .sign-pinned').count(), 3);
    await page.getByLabel('Remove signature 2 on page 2').click();
    check(record, 'twoListed', await page.locator('[data-placed-signatures] li').count(), 2);
    check(record, 'twoPinnedMarks', await page.locator('[data-stage] .sign-pinned').count(), 2);
    const listText = (await page.locator('[data-placed-signatures]').innerText()).replace(/\s+/g, ' ');
    check(record, 'dropGoneFromList', !listText.includes('Drop Two'));
    const dl = await signAndDownload('multiple-remove');
    const info = await readPdfInfo(await readFile(dl.path));
    check(record, 'keptOne', findText(info, 'Keep One').length > 0);
    check(record, 'droppedTwo', findText(info, 'Drop Two').length, 0);
    check(record, 'keptThree', findText(info, 'Keep Three').length > 0);
    check(record, 'pagesKept', info.numPages, 3);
    finishCase(record);
  }

  // 8. Move the stamp by drag and keyboard, then export at the moved spot.
  {
    const record = startCase('move-chip');
    await fresh();
    await page.getByLabel('Full name', { exact: true }).fill('Move Me');
    await clickOverlay(page, 0.5, 0.5);
    const before = await positionAnnouncement();
    const chip = page.locator('[data-sig-chip]');
    const chipBox = await chip.boundingBox();
    const overlayBox = (await currentSheetInfo(page)).overlayBox;
    await page.mouse.move(chipBox.x + chipBox.width / 2, chipBox.y + chipBox.height / 2);
    await page.mouse.down();
    for (let step = 1; step <= 8; step += 1) {
      await page.mouse.move(chipBox.x + chipBox.width / 2 - overlayBox.width * 0.25 * step / 8,
        chipBox.y + chipBox.height / 2 - overlayBox.height * 0.15 * step / 8);
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
    const afterDrag = await positionAnnouncement();
    check(record, 'dragChangedPosition', afterDrag !== before);
    await chip.focus();
    const fractionBeforeKeys = await chip.evaluate((el) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }));
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+ArrowLeft');
    const fractionAfterKeys = await chip.evaluate((el) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }));
    check(record, 'keyboardChangedPosition', fractionAfterKeys.x !== fractionBeforeKeys.x || fractionAfterKeys.y !== fractionBeforeKeys.y);
    const chipFraction = await chip.evaluate((el) => ({ x: parseFloat(el.style.left) / 100, y: parseFloat(el.style.top) / 100 }));
    const sheetBox = (await currentSheetInfo(page)).sheetBox;
    const movedBox = await chip.boundingBox();
    check(record, 'chipInsideSheet', movedBox.x >= sheetBox.x - 1 && movedBox.y >= sheetBox.y - 1
      && movedBox.x + movedBox.width <= sheetBox.x + sheetBox.width + 1 && movedBox.y + movedBox.height <= sheetBox.y + sheetBox.height + 1);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('move-chip');
    const info = await readPdfInfo(await readFile(dl.path));
    const hit = findText(info, 'Move Me').filter((h) => h.page === 3)[0];
    check(record, 'exportedAtMovedSpot', Boolean(hit)
      && Math.abs(hit.nx - chipFraction.x) < 0.15 && Math.abs(hit.ny - chipFraction.y) < 0.2);
    finishCase(record);
  }

  // 9. Zoom controls and page selection.
  {
    const record = startCase('zoom-pages');
    await fresh();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    check(record, 'zoomIn', await page.locator('[data-zoom]').innerText(), '125%');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    check(record, 'zoomOut', await page.locator('[data-zoom]').innerText(), '100%');
    await page.getByRole('button', { name: 'Fit width' }).click();
    const fit = await page.locator('[data-zoom]').innerText();
    check(record, 'fitChanged', fit !== '100%');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await clickOverlay(page, 0.5, 0.5, 0);
    check(record, 'selectedPage1', (await currentSheetInfo(page)).index, 0);
    await clickOverlay(page, 0.5, 0.5, 1);
    check(record, 'selectedPage2', (await currentSheetInfo(page)).index, 1);
    check(record, 'announcePage2', /page 2 of 3/.test(await positionAnnouncement()), true);
    finishCase(record);
  }

  // 10. Upload again replaces the document.
  {
    const record = startCase('replace-upload');
    await fresh();
    const chooser = page.waitForEvent('filechooser');
    await page.locator('[data-replace]').click();
    await (await chooser).setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
    check(record, 'twelveSheets', await waitSheets(12), true);
    check(record, 'announceLastPage', /page 12 of 12/.test(await positionAnnouncement()), true);
    finishCase(record);
  }

  // 11. Drag-and-drop a PDF, then drop a non-PDF.
  {
    const record = startCase('drop-zone');
    await openTool(page, ROUTES.app);
    const makeTransfer = async (filePath, fileName, mime) => page.evaluateHandle(async ({ b64, fileName, mime }) => {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], fileName, { type: mime }));
      return transfer;
    }, { b64: (await readFile(filePath)).toString('base64'), fileName, mime });
    const pdfTransfer = await makeTransfer(path.join(CORPUS, 'simple-3p.pdf'), 'simple-3p.pdf', 'application/pdf');
    await page.dispatchEvent('[data-drop]', 'dragover', { dataTransfer: pdfTransfer });
    await page.dispatchEvent('[data-drop]', 'drop', { dataTransfer: pdfTransfer });
    const opened = await waitOpenOutcome(page);
    check(record, 'droppedPdfOpens', opened.kind, 'open');
    check(record, 'droppedPdfSheets', opened.sheets, 3);
    await page.goto('about:blank');
    await openTool(page, ROUTES.app);
    const txt = path.join(OUT, 'not-a-pdf.txt');
    await mkdir(path.dirname(txt), { recursive: true });
    await writeFile(txt, 'hello');
    const txtTransfer = await makeTransfer(txt, 'notes.txt', 'text/plain');
    await page.dispatchEvent('[data-drop]', 'drop', { dataTransfer: txtTransfer });
    const rejected = await waitOpenOutcome(page);
    check(record, 'nonPdfRejected', rejected.kind, 'error');
    check(record, 'nonPdfMessage', Boolean(rejected.pickError), true);
    finishCase(record);
  }

  // 12. Oversize file is rejected before parsing.
  {
    const record = startCase('oversize-file');
    await openTool(page, ROUTES.app);
    const big = path.join(OUT, 'oversize.pdf');
    const base = await readFile(path.join(CORPUS, 'simple-3p.pdf'));
    await writeFile(big, Buffer.concat([base, Buffer.alloc(11 * 1024 * 1024, 0x20)]));
    await pickPdf(page, big);
    const outcome = await waitOpenOutcome(page);
    check(record, 'rejected', outcome.kind, 'error');
    check(record, 'message', outcome.pickError, 'Choose a PDF no larger than 10 MB.');
    check(record, 'workspaceHidden', await page.locator('[data-workspace]').isHidden());
    finishCase(record);
  }

  // 13. Page limit.
  {
    const record = startCase('too-many-pages');
    await openTool(page, ROUTES.app);
    const doc = await PDFDocument.create();
    for (let i = 0; i < 101; i += 1) doc.addPage([300, 400]);
    const tooMany = path.join(OUT, '101-pages.pdf');
    await writeFile(tooMany, await doc.save());
    await pickPdf(page, tooMany);
    const outcome = await waitOpenOutcome(page);
    check(record, 'rejected', outcome.kind, 'error');
    check(record, 'message', outcome.pickError, 'Use a PDF or selection with no more than 100 pages.');
    finishCase(record);
  }

  // 14. Drawn signature: empty, clear, draw, export as image.
  {
    const record = startCase('drawn-signature');
    await fresh();
    await page.locator('input[data-mode][value="drawn"]').check();
    check(record, 'typedHidden', await page.locator('[data-typed-block]').isHidden());
    check(record, 'styleHidden', await page.locator('[data-style-block]').isHidden());
    check(record, 'padVisible', await page.locator('[data-draw-pad]').isVisible());
    await page.locator('[data-add-signature]').click();
    check(record, 'emptyDrawError', (await page.locator('[data-error]').innerText()).trim(), 'Draw your signature in the pad before signing.');
    const pad = await page.locator('[data-draw-pad]').boundingBox();
    const draw = async () => {
      await page.mouse.move(pad.x + pad.width * 0.15, pad.y + pad.height * 0.6);
      await page.mouse.down();
      for (let step = 1; step <= 20; step += 1) {
        await page.mouse.move(pad.x + pad.width * (0.15 + 0.65 * step / 20), pad.y + pad.height * (0.6 - 0.35 * Math.sin(step / 3)));
      }
      await page.mouse.up();
      await page.waitForTimeout(100);
    };
    await draw();
    check(record, 'chipShowsDrawing', await page.locator('[data-sig-chip] img').count(), 1);
    await page.locator('[data-clear-drawing]').click();
    check(record, 'clearedDrawing', await page.locator('[data-sig-chip] img').count(), 0);
    await page.locator('[data-add-signature]').click();
    check(record, 'clearedStillBlocked', (await page.locator('[data-error]').innerText()).trim(), 'Draw your signature in the pad before signing.');
    await draw();
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('drawn-signature');
    const bytes = await readFile(dl.path);
    const info = await readPdfInfo(bytes);
    check(record, 'imageOnPage', info.pages[2].images >= 1, true);
    check(record, 'dateLabel', info.pages[2].items.some((item) => /Signed on \d{4}-\d{2}-\d{2}/.test(item.str)), true);
    check(record, 'noNameLabel', info.pages[2].items.every((item) => !item.str.startsWith('Signed by')), true);
    check(record, 'pagesKept', info.numPages, 3);
    finishCase(record);
  }

  // 15. Adjust signature then start over.
  {
    const record = startCase('adjust-start-over');
    await fresh();
    await page.getByLabel('Full name', { exact: true }).fill('Adjust Me');
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    await signAndDownload('adjust-start-over-1');
    await page.locator('[data-adjust]').click();
    check(record, 'resultHiddenAfterAdjust', await page.locator('[data-result]').isHidden());
    check(record, 'downloadHrefCleared', await page.locator('[data-download]').getAttribute('href'), null);
    await signAndDownload('adjust-start-over-2');
    check(record, 'signedAgain', await page.locator('[data-result]').isVisible());
    await page.locator('[data-start-over]').click();
    check(record, 'workspaceHidden', await page.locator('[data-workspace]').isHidden());
    check(record, 'chooseVisible', await page.locator('[data-choose]').isVisible());
    finishCase(record);
  }

  // 16. Bottom-right clamp keeps the whole stamp on the page.
  {
    const record = startCase('corner-clamp');
    await fresh();
    await page.getByLabel('Full name', { exact: true }).fill('Corner Test');
    await clickOverlay(page, 0.97, 0.97);
    const chip = await page.locator('[data-sig-chip]').boundingBox();
    const sheet = await page.locator('[data-stage] [data-sheet]').boundingBox();
    check(record, 'chipInsideSheet', chip.x >= sheet.x - 1 && chip.y >= sheet.y - 1
      && chip.x + chip.width <= sheet.x + sheet.width + 1 && chip.y + chip.height <= sheet.y + sheet.height + 1);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('corner-clamp');
    const info = await readPdfInfo(await readFile(dl.path));
    const hit = findText(info, 'Corner Test').filter((h) => h.page === 3)[0];
    check(record, 'textInsidePage', Boolean(hit) && hit.nx >= 0 && hit.nx < 1 && hit.ny >= 0 && hit.ny < 1);
    finishCase(record);
  }

  // 17. Landing route signs a PDF end to end.
  {
    const record = startCase('landing-route');
    await openTool(page, ROUTES.landing);
    await pickPdf(page, path.join(CORPUS, 'one-page.pdf'));
    const outcome = await waitOpenOutcome(page);
    check(record, 'opens', outcome.kind, 'open');
    await page.getByLabel('Full name', { exact: true }).fill('Landing Signer');
    await clickOverlay(page, 0.5, 0.5);
    await page.locator('[data-add-signature]').click();
    const dl = await signAndDownload('landing-route');
    const info = await readPdfInfo(await readFile(dl.path));
    check(record, 'textPresent', findText(info, 'Landing Signer').length > 0);
    check(record, 'pagesKept', info.numPages, 1);
    finishCase(record);
  }
} finally {
  await writeFile(path.join(OUT, 'controls-results.json'), JSON.stringify(results, null, 2));
  await context.close();
  await browser.close();
}

const failed = results.filter((record) => !record.pass);
console.log(`\nControls done: ${results.length} cases, ${failed.length} failing`);
for (const record of failed) console.log(' -', record.name, JSON.stringify(record.checks).slice(0, 600));
