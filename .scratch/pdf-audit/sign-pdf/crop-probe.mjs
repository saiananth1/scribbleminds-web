// sign-pdf cropped-page probe: non-zero CropBox, and CropBox plus rotation.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import {
  OUT, ROUTES, DESKTOP,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, clickOverlay, saveDownload, readPdfInfo, findText,
} from './helpers.mjs';

const fixture = path.join(OUT, 'cropped-rotated.pdf');
const source = await PDFDocument.create();
const font = await source.embedFont(StandardFonts.Helvetica);
const first = source.addPage([612, 792]);
first.setCropBox(100, 100, 400, 500);
first.drawText('Cropped page', { x: 140, y: 400, size: 20, font });
const second = source.addPage([612, 792]);
second.setCropBox(100, 100, 400, 500);
second.setRotation(degrees(90));
second.drawText('Cropped rotated page', { x: 140, y: 400, size: 14, font });
await writeFile(fixture, await source.save());

const record = { name: 'cropped-rotated', checks: {}, notes: [] };
const check = (key, value, expected = true) => {
  record.checks[key] = { value, expected, pass: JSON.stringify(value) === JSON.stringify(expected) };
};
const browser = await launch('chromium');
const { context, page, problems } = await newPage(browser, DESKTOP);
const marks = marker(problems);
try {
  await openTool(page, ROUTES.app);
  await pickPdf(page, fixture);
  const outcome = await waitOpenOutcome(page);
  check('opens', outcome.kind, 'open');
  check('sheets', outcome.sheets, 2);
  const plans = [
    { sheet: 0, fx: 0.5, fy: 0.5, name: 'Crop One' },
    { sheet: 1, fx: 0.4, fy: 0.6, name: 'Crop Two' },
  ];
  for (const plan of plans) {
    await page.getByLabel('Full name', { exact: true }).fill(plan.name);
    const info = await clickOverlay(page, plan.fx, plan.fy, plan.sheet);
    record.notes.push(`${plan.name} -> ${info.position}`);
    const chip = await page.locator('[data-sig-chip]').boundingBox();
    const sheet = await page.locator('[data-stage] [data-sheet]').boundingBox();
    check(`${plan.name}chipInside`, chip.x >= sheet.x - 1 && chip.y >= sheet.y - 1
      && chip.x + chip.width <= sheet.x + sheet.width + 1 && chip.y + chip.height <= sheet.y + sheet.height + 1);
    await page.locator('[data-add-signature]').click();
  }
  await page.locator('[data-sign]').click();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
  const dl = await saveDownload(page, page.locator('[data-download]'), 'cropped-rotated');
  const info = await readPdfInfo(await readFile(dl.path));
  check('pagesKept', info.numPages, 2);
  for (const plan of plans) {
    const hit = findText(info, plan.name).filter((entry) => entry.page === plan.sheet + 1)[0];
    check(`${plan.name}found`, Boolean(hit));
    check(`${plan.name}nearClick`, Boolean(hit) && Math.abs(hit.nx - plan.fx) < 0.3 && Math.abs(hit.ny - plan.fy) < 0.4);
    if (hit) record.notes.push(`${plan.name} at ${hit.nx.toFixed(2)},${hit.ny.toFixed(2)} click ${plan.fx},${plan.fy} rotation ${info.pages[plan.sheet].rotation}`);
  }
} catch (error) {
  record.thrown = String(error).split('\n')[0];
} finally {
  record.telemetry = since(problems, marks);
  record.pass = !record.thrown && Object.values(record.checks).every((entry) => entry.pass);
  await writeFile(path.join(OUT, 'crop-results.json'), JSON.stringify(record, null, 2));
  await context.close();
  await browser.close();
  console.log(`${record.pass ? 'PASS' : 'FAIL'} cropped-rotated`, JSON.stringify({ checks: record.checks, notes: record.notes, thrown: record.thrown, telemetry: record.telemetry }).slice(0, 1200));
}
