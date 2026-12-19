// sign-pdf corpus pass: every corpus PDF the tool accepts, one signed output verified per fixture.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BASE, CORPUS, OUT, ROUTES, DESKTOP,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, clickOverlay,
  currentSheetInfo, readPdfInfo, tryReadPdf, findText, pageHasText, saveDownload, screenshot,
} from './helpers.mjs';

const ACCEPTED = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf'];
const REJECTED = ['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];

const results = [];
const browser = await launch('chromium');
const { context, page, problems } = await newPage(browser, DESKTOP);

async function upload(fixture) {
  const marks = marker(problems);
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, fixture));
  const outcome = await waitOpenOutcome(page);
  return { marks, outcome };
}

try {
  for (const fixture of REJECTED) {
    const { marks, outcome } = await upload(fixture);
    const record = { fixture, expected: 'rejected', kind: outcome.kind, message: outcome.pickError || outcome.error, telemetry: since(problems, marks) };
    if (outcome.kind !== 'error') {
      record.shot = await screenshot(page, `corpus-${fixture.replace(/\W+/g, '-')}-unexpected-open`);
    } else {
      record.shot = await screenshot(page, `corpus-${fixture.replace(/\W+/g, '-')}-rejected`);
    }
    results.push(record);
    console.log(`[${fixture}] ${outcome.kind} :: ${record.message || '(no message)'}`);
  }

  for (const fixture of ACCEPTED) {
    const { marks, outcome } = await upload(fixture);
    const record = { fixture, expected: 'accepted', kind: outcome.kind, checks: {}, telemetry: null, shot: null };
    if (outcome.kind !== 'open') {
      record.checks.openFailed = outcome.pickError || outcome.error || 'timeout';
      record.shot = await screenshot(page, `corpus-${fixture.replace(/\W+/g, '-')}-not-opened`);
      record.telemetry = since(problems, marks);
      results.push(record);
      console.log(`[${fixture}] FAILED TO OPEN :: ${record.checks.openFailed}`);
      continue;
    }
    const sourceBytes = await readFile(path.join(CORPUS, fixture));
    const source = await readPdfInfo(sourceBytes);
    const live = await currentSheetInfo(page);
    record.sourcePages = source.numPages;
    record.sheets = outcome.sheets;
    record.checks.sheetsMatch = outcome.sheets === source.numPages;

    // Placement plan: page index (0-based), click fraction, unique name.
    let plans = [{ sheet: source.numPages - 1, fx: 0.5, fy: 0.5, name: 'Audit Center' }];
    if (fixture === 'rotated.pdf') {
      plans = [
        { sheet: 1, fx: 0.5, fy: 0.5, name: 'Rot Ninety' },
        { sheet: 2, fx: 0.4, fy: 0.6, name: 'Rot One Eighty' },
        { sheet: 3, fx: 0.6, fy: 0.4, name: 'Rot Two Seventy' },
      ];
    } else if (fixture === 'mixed-sizes.pdf') {
      plans = [
        { sheet: 0, fx: 0.5, fy: 0.5, name: 'Mixed Portrait' },
        { sheet: 1, fx: 0.5, fy: 0.5, name: 'Mixed A Four' },
        { sheet: 3, fx: 0.5, fy: 0.5, name: 'Mixed Landscape' },
      ];
    } else if (fixture === 'blank-mixed.pdf') {
      plans = [
        { sheet: 0, fx: 0.5, fy: 0.5, name: 'Blank First' },
        { sheet: 3, fx: 0.5, fy: 0.5, name: 'Blank Last' },
      ];
    } else if (fixture === 'twelve-pages.pdf') {
      plans = [{ sheet: 11, fx: 0.5, fy: 0.5, name: 'Twelve Last' }];
    } else if (fixture === 'sixty-pages.pdf') {
      plans = [
        { sheet: 29, fx: 0.5, fy: 0.5, name: 'Sixty Middle' },
        { sheet: 59, fx: 0.5, fy: 0.5, name: 'Sixty Last' },
      ];
    }

    record.placements = [];
    for (const plan of plans) {
      await page.getByLabel('Full name', { exact: true }).fill(plan.name);
      const afterClick = await clickOverlay(page, plan.fx, plan.fy, plan.sheet);
      record.placements.push({ ...plan, activeSheet: afterClick.index, position: afterClick.position });
      await page.locator('[data-add-signature]').click();
      await page.waitForTimeout(100);
    }
    await page.locator('[data-sign]').click();
    const result = page.locator('[data-result]');
    try {
      await result.waitFor({ state: 'visible', timeout: 90000 });
    } catch {
      const err = await page.locator('[data-error]').innerText().catch(() => '');
      record.checks.signFailed = err || 'timeout';
      record.shot = await screenshot(page, `corpus-${fixture.replace(/\W+/g, '-')}-sign-failed`);
      record.telemetry = since(problems, marks);
      results.push(record);
      console.log(`[${fixture}] SIGN FAILED :: ${record.checks.signFailed}`);
      continue;
    }
    const dl = await saveDownload(page, page.locator('[data-download]'), fixture.replace(/\.pdf$/, ''));
    record.download = dl.suggested;
    const outBytes = await readFile(dl.path);
    const out = await tryReadPdf(outBytes);
    record.checks.outputOpens = out.ok;
    if (out.ok) {
      record.checks.pageCountKept = out.numPages === source.numPages;
      record.checks.perPlacement = plans.map((plan) => {
        const pageNo = plan.sheet + 1;
        const hits = findText(out, plan.name).filter((hit) => hit.page === pageNo);
        const hit = hits[0];
        const label = out.pages[pageNo - 1]?.items.some((item) => /Signed by .+ on \d{4}-\d{2}-\d{2}/.test(item.str));
        return {
          name: plan.name,
          page: pageNo,
          foundOnPage: Boolean(hit),
          normalized: hit ? { nx: Number(hit.nx.toFixed(3)), ny: Number(hit.ny.toFixed(3)), click: { fx: plan.fx, fy: plan.fy } } : null,
          nearClick: hit ? Math.abs(hit.nx - plan.fx) < 0.3 && Math.abs(hit.ny - plan.fy) < 0.4 : false,
          dateLabelOnPage: label,
        };
      });
      record.checks.allPlacementsOk = record.checks.perPlacement.every((p) => p.foundOnPage && p.nearClick && p.dateLabelOnPage);
    }

    // Re-open the download in the tool.
    await page.locator('[data-picker]').setInputFiles(dl.path);
    const reopen = await waitOpenOutcome(page);
    record.checks.reopens = reopen.kind === 'open';
    record.checks.reopenSheets = reopen.sheets;
    record.checks.reopenPagesMatch = reopen.kind === 'open' && reopen.sheets === source.numPages;

    record.telemetry = since(problems, marks);
    record.ok = Boolean(record.checks.sheetsMatch && record.checks.outputOpens && record.checks.pageCountKept
      && record.checks.allPlacementsOk && record.checks.reopens && record.checks.reopenPagesMatch);
    if (!record.ok) record.shot = await screenshot(page, `corpus-${fixture.replace(/\W+/g, '-')}-checks`);
    results.push(record);
    console.log(`[${fixture}] ${record.ok ? 'OK' : 'CHECKS FAILED'}`, JSON.stringify(record.checks).slice(0, 400));
  }
} finally {
  await writeFile(path.join(OUT, 'corpus-results.json'), JSON.stringify(results, null, 2));
  await context.close();
  await browser.close();
}

const failures = results.filter((r) => (r.expected === 'accepted' && r.ok !== true) || (r.expected === 'rejected' && r.kind !== 'error'));
console.log(`\nCorpus done: ${results.length} fixtures, ${failures.length} failing`);
for (const failure of failures) console.log(' -', failure.fixture, JSON.stringify(failure.checks ?? { kind: failure.kind, message: failure.message }));
