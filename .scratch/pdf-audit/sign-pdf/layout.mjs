// sign-pdf layout pass: overflow, clipping and reachability on both routes and viewports.
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, OUT, ROUTES, DESKTOP, MOBILE,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, clickOverlay,
  currentSheetInfo, saveDownload, screenshot, fullScreenshot,
} from './helpers.mjs';

const results = [];
for (const [viewportName, viewport, engine] of [['desktop', DESKTOP, 'chromium'], ['mobile', MOBILE, 'webkit']]) {
  const browser = await launch(engine);
  const { context, page, problems } = await newPage(browser, viewport, engine === 'webkit' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {});
  for (const [routeName, route] of Object.entries(ROUTES)) {
    const marks = marker(problems);
    const record = { viewport: viewportName, route: routeName, checks: {}, notes: [] };
    try {
      await openTool(page, route);
      record.checks.initialOverflow = await overflow(page);
      await pickPdf(page, path.join(CORPUS, 'simple-3p.pdf'));
      const outcome = await waitOpenOutcome(page);
      record.checks.opens = outcome.kind === 'open';
      record.checks.openOverflow = await overflow(page);
      const stage = await page.locator('[data-stage]').boundingBox();
      record.notes.push(`stage ${Math.round(stage.width)}x${Math.round(stage.height)}`);
      const sheet = await page.locator('[data-stage] [data-sheet]').boundingBox();
      record.notes.push(`sheet ${Math.round(sheet.width)}x${Math.round(sheet.height)}`);
      record.checks.sheetFitsViewport = sheet.width <= viewport.width + 1;

      // Longest allowed name stays on the page.
      await page.getByLabel('Full name', { exact: true }).fill('W'.repeat(80));
      const chip = await page.locator('[data-sig-chip]').boundingBox();
      const sheet2 = await page.locator('[data-stage] [data-sheet]').boundingBox();
      record.checks.longNameChipInside = chip.x >= sheet2.x - 1 && chip.y >= sheet2.y - 1
        && chip.x + chip.width <= sheet2.x + sheet2.width + 1 && chip.y + chip.height <= sheet2.y + sheet2.height + 1;
      record.checks.longNameChipOverflow = await overflow(page);

      await page.getByLabel('Full name', { exact: true }).fill('Layout Tester');
      await clickOverlay(page, 0.5, 0.5);
      await page.locator('[data-add-signature]').click();
      await page.getByLabel('Full name', { exact: true }).fill('Second Signer');
      await clickOverlay(page, 0.3, 0.7);
      await page.locator('[data-add-signature]').click();
      record.checks.placedOverflow = await overflow(page);
      record.checks.placedListVisible = await page.locator('[data-placed-signatures]').isVisible();

      await page.locator('[data-sign]').click();
      await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
      record.checks.resultOverflow = await overflow(page);
      record.checks.resultVisible = await page.locator('[data-result]').isVisible();
      record.checks.unreachable = await unreachableControls(page);
      record.checks.shot = await screenshot(page, `layout-${routeName}-${viewportName}-result`);
      record.checks.fullShot = await fullScreenshot(page, `layout-${routeName}-${viewportName}-full`);
    } catch (error) {
      record.thrown = String(error).split('\n')[0];
      try { record.checks.errorShot = await screenshot(page, `layout-${routeName}-${viewportName}-error`); } catch { /* ignore */ }
    }
    record.telemetry = since(problems, marks);
    record.pass = !record.thrown && Object.entries(record.checks).every(([key, value]) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
      if ('problems' in value) return value.problems.length === 0 && value.docScrollWidth <= value.vw + 1;
      return true;
    }) && (record.checks.unreachable?.length ?? 0) === 0 && record.checks.opens !== false;
    results.push(record);
    console.log(`${record.pass ? 'PASS' : 'FAIL'} ${viewportName}/${routeName}`, JSON.stringify({ checks: record.checks, notes: record.notes, thrown: record.thrown }).slice(0, 900));
  }
  await context.close();
  await browser.close();
}

await writeFile(path.join(OUT, 'layout-results.json'), JSON.stringify(results, null, 2));

async function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const problems = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('[hidden]') || el.hasAttribute('hidden')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right > vw + 1 || r.left < -1) {
        problems.push({ tag: el.tagName, cls: String(el.className).slice(0, 70), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    return { vw, docScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, problems: problems.slice(0, 25) };
  });
}

async function unreachableControls(page) {
  const selectors = await page.evaluate(() => {
    const list = [];
    document.querySelectorAll('button, a[data-download]').forEach((el, index) => {
      const r = el.getBoundingClientRect();
      const visible = el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : r.width > 0;
      if (!visible || r.width < 1 || r.height < 1 || el.disabled) return;
      el.dataset.auditIndex = String(index);
      list.push(index);
    });
    return list;
  });
  const bad = [];
  for (const index of selectors) {
    const el = page.locator(`[data-audit-index="${index}"]`);
    if (!(await el.count())) continue;
    try {
      await el.scrollIntoViewIfNeeded({ timeout: 5000 });
      const box = await el.boundingBox();
      if (!box || box.width < 1) { bad.push({ index, reason: 'no box' }); continue; }
      const hit = await page.evaluate(({ x, y }) => {
        const target = document.elementFromPoint(x, y);
        return target ? { tag: target.tagName, cls: String(target.className).slice(0, 60), text: (target.textContent || '').trim().slice(0, 40) } : null;
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      const label = (await el.innerText().catch(() => '')).trim().slice(0, 40);
      if (!hit || !(hit.text.startsWith(label.slice(0, 10)) || label.startsWith(hit.text.slice(0, 10)))) {
        bad.push({ index, label, hit });
      }
    } catch (error) {
      bad.push({ index, reason: String(error).split('\n')[0].slice(0, 120) });
    }
  }
  return bad;
}
