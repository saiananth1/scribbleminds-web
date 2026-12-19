import { chromium } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(base + '/pdf-tools/pdf-screenshot/', { waitUntil: 'networkidle' });
console.log('landing stage', await page.getAttribute('form[data-wb-slug]', 'data-wb-stage'));
console.log('run visible before', await page.isVisible('[data-wb-run]'));
await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/simple-3p.pdf`);
await page.waitForTimeout(1000);
console.log('landing stage after upload', await page.getAttribute('form[data-wb-slug]', 'data-wb-stage'));
console.log('run visible after upload', await page.isVisible('[data-wb-run]'));
console.log('submit row display', await page.$eval('.wb-submit-row', (e) => getComputedStyle(e).display));
console.log('logs', logs);
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot/probe-landing.png', fullPage: true });
await browser.close();
