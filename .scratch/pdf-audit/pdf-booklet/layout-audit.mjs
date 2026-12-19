import { chromium } from 'playwright';

const browser = await chromium.launch();
const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
];
const routes = [
  { name: 'landing', path: '/pdf-tools/pdf-booklet/' },
  { name: 'app', path: '/app/pdf-booklet/' },
];
const problems = [];
const allLogs = [];

for (const vp of viewports) {
  for (const route of routes) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, acceptDownloads: true });
    const page = await context.newPage();
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
    const tag = `${route.name}/${vp.name}`;

    const checkOverflow = async (state) => {
      const res = await page.evaluate(() => {
        const doc = document.documentElement;
        return {
          scrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          bodyScrollWidth: document.body.scrollWidth,
        };
      });
      if (res.scrollWidth > res.innerWidth + 1) {
        problems.push(`${tag} ${state}: horizontal overflow scrollWidth=${res.scrollWidth} > innerWidth=${res.innerWidth}`);
      }
      return res;
    };

    await page.goto(`http://127.0.0.1:4361${route.path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const form = page.locator('form[data-wb-slug="pdf-booklet"]');
    await checkOverflow('initial');
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-booklet/layout-${route.name}-${vp.name}-initial.png`, fullPage: false });

    await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
    await page.waitForTimeout(1200);
    await checkOverflow('workspace');
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-booklet/layout-${route.name}-${vp.name}-workspace.png`, fullPage: false });

    const runVisible = await form.locator('[data-wb-run]').isVisible();
    if (runVisible) {
      await form.locator('[data-wb-run]').click();
      await page.waitForTimeout(2500);
    } else {
      problems.push(`${tag}: run button not visible after choosing a file`);
    }
    await checkOverflow('result');
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-booklet/layout-${route.name}-${vp.name}-result.png`, fullPage: false });

    const hasDownload = await form.locator('[data-wb-actions] a').count();
    if (!hasDownload) {
      const err = await form.locator('[data-wb-error]').textContent().catch(() => '');
      problems.push(`${tag}: no download after run (error: ${err})`);
    }
    if (logs.length) allLogs.push(`${tag}:\n  ${logs.join('\n  ')}`);
    await context.close();
  }
}

console.log('PROBLEMS:\n' + (problems.join('\n') || '(none)'));
console.log('LOGS:\n' + (allLogs.join('\n') || '(none)'));
await browser.close();
