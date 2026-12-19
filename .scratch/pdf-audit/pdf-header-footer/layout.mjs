// Layout overflow checks at desktop 1440x1000 and mobile 390x844.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, ROOT, ensureDirs, launch, newPage, gotoApp, upload, screenshot, summarizeLog,
} from './lib.mjs';

const FIXTURE = path.join(CORPUS, 'twelve-pages.pdf');
const results = [];

async function measure(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0) continue;
      if (style.position === 'fixed' || el.closest('[aria-hidden="true"]')) continue;
      if (rect.right > vw + 1) offenders.push({ tag: el.tagName, cls: el.className?.toString?.().slice(0, 80), right: Math.round(rect.right), vw });
    }
    return {
      viewport: vw,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      overflow: document.documentElement.scrollWidth > vw + 1,
      offenders: offenders.slice(0, 12),
    };
  });
}

async function check(browser, viewport, label, prepare) {
  const { context, page } = await newPage(browser, viewport);
  const record = { label, viewport };
  try {
    await prepare(page, record);
    record.measure = await measure(page);
    record.screenshot = await screenshot(page, `layout-${label.replace(/\W+/g, '_')}`);
    if (record.measure.overflow) record.issue = `horizontal overflow: scrollWidth ${record.measure.scrollWidth} > ${record.measure.viewport}`;
    if (record.measure.offenders.length) record.issue = `${record.issue ?? ''} offenders: ${JSON.stringify(record.measure.offenders)}`.trim();
  } catch (error) {
    record.harnessError = String(error);
    record.screenshot = await screenshot(page, `layout-${label.replace(/\W+/g, '_')}`).catch(() => '');
  }
  record.log = summarizeLog(page.__log);
  if (record.log.consoleErrors.length || record.log.pageErrors.length) record.issue = `${record.issue ?? ''} console: ${JSON.stringify(record.log)}`.trim();
  console.log(JSON.stringify({ label, issue: record.issue ?? null }));
  results.push(record);
  await context.close();
}

const browser = await launch();
await ensureDirs();
try {
  for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
    await check(browser, viewport, `${name}-landing`, async (page) => {
      await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-header-footer/', { waitUntil: 'load' });
      await page.locator('.guide-tip').waitFor({ state: 'visible' });
    });

    await check(browser, viewport, `${name}-app-empty`, async (page) => {
      await gotoApp(page);
    });

    await check(browser, viewport, `${name}-workspace-default`, async (page) => {
      await gotoApp(page);
      const preview = await upload(page, FIXTURE);
      if (!preview.ok) throw new Error(preview.error);
    });

    await check(browser, viewport, `${name}-workspace-style-open`, async (page) => {
      await gotoApp(page);
      await upload(page, FIXTURE);
      for (const part of ['Header', 'Footer']) {
        const group = page.getByRole('region', { name: part, exact: true });
        await group.locator('summary').click();
      }
      const header = page.getByRole('region', { name: 'Header', exact: true });
      await header.getByLabel('Text color', { exact: true }).selectOption('custom');
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('A rather long footer label for layout checking purposes');
    });

    await check(browser, viewport, `${name}-custom-pages`, async (page) => {
      await gotoApp(page);
      await upload(page, FIXTURE);
      await page.getByLabel('Apply to').selectOption('custom');
      await page.getByLabel('Page numbers', { exact: true }).fill('1, 3-5, 7');
    });

    await check(browser, viewport, `${name}-long-label`, async (page) => {
      await gotoApp(page);
      await upload(page, FIXTURE);
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill('W'.repeat(64));
    });
  }
} finally {
  await browser.close();
  await writeFile(path.join(ROOT, 'layout-results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.length} layout checks, ${results.filter((r) => r.issue || r.harnessError).length} flagged`);
}
