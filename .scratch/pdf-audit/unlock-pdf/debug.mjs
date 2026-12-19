import { chromium } from 'playwright';
import { BASE, out, choosePdf } from './helpers.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/unlock-pdf/`, { waitUntil: 'networkidle' });
await choosePdf(page, out('locked-simple-3p-audit-secret-1.pdf'));
await page.waitForTimeout(2000);
console.log('selection hidden:', await page.locator('[data-selection]').isHidden());
console.log('selection text:', JSON.stringify(await page.locator('[data-selection]').textContent()));
console.log('files list text:', JSON.stringify(await page.locator('[data-files]').textContent()));
console.log('meta text:', JSON.stringify(await page.locator('[data-generic-meta]').textContent()));
console.log('workspace hidden:', await page.locator('[data-generic-workspace]').isHidden());
console.log('clear count:', await page.getByRole('button', { name: 'Clear selection' }).count());
console.log('clear visible:', await page.getByRole('button', { name: 'Clear selection' }).isVisible());
const texts = await page.locator('body').innerText();
console.log('body snippet:', texts.split('\n').filter(Boolean).slice(0, 40).join(' | '));
await page.screenshot({ path: out('debug-selected.png'), fullPage: true });
await browser.close();
