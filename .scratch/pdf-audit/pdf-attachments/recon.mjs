import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-attachments/`, { waitUntil: 'networkidle' });
console.log('TITLE', await page.title());
console.log('INPUTS', await page.locator('input').evaluateAll((els) => els.map((e) => ({ type: e.type, accept: e.accept, id: e.id, name: e.name, hidden: e.offsetParent === null }))));
console.log('BUTTONS', await page.locator('button').evaluateAll((els) => els.map((e) => ({ text: e.textContent.trim(), type: e.type, id: e.id, cls: e.className }))));
console.log('LINKS', await page.locator('a').evaluateAll((els) => els.slice(0, 30).map((e) => ({ text: e.textContent.trim().slice(0, 60), href: e.getAttribute('href') }))));

await page.setInputFiles('input[type=file]', '.scratch/pdf-edge-corpus/files/attachment.pdf');
await page.waitForTimeout(300);
const submit = page.locator('button[type=submit], button:has-text("Extract")').first();
console.log('SUBMIT visible', await submit.isVisible(), await submit.textContent());
await submit.click();
await page.waitForTimeout(1500);
console.log('BODY after run:', (await page.locator('body').innerText()).slice(0, 2000));
console.log('DOWNLOAD LINKS', await page.locator('a[download]').evaluateAll((els) => els.map((e) => ({ text: e.textContent, download: e.getAttribute('download'), href: e.href.slice(0, 80) }))));
console.log('LOGS', logs);
await page.screenshot({ path: '.scratch/pdf-audit/pdf-attachments/recon-attachment.png', fullPage: true });
await browser.close();
