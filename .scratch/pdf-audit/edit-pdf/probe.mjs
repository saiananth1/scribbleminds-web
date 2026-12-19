import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4363';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`CONSOLE: ${m.text()}`); });
page.on('requestfailed', (r) => logs.push(`REQFAIL: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForTimeout(1000);
await page.screenshot({ path: `${OUT}/probe-initial.png`, fullPage: true });

// upload simple-3p
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForTimeout(2500);
console.log('workspace hidden?', await page.locator('[data-workspace]').isHidden());
console.log('sheets:', await page.locator('.edit-sheet').count());
console.log('canvas:', await page.locator('.edit-sheet canvas').count());
console.log('overlay count:', await page.locator('[data-overlay]').count());
console.log('body class:', await page.locator('body').getAttribute('class'));
await page.screenshot({ path: `${OUT}/probe-loaded.png`, fullPage: true });
console.log('LOGS:\n' + logs.join('\n'));
await browser.close();
