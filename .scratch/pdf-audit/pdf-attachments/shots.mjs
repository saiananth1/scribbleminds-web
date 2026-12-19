import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-attachments';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-attachments/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/attachment.pdf');
await page.waitForTimeout(250);
await page.click('.wb-run-btn');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/attachment-desktop.png`, fullPage: true });

await page.goto(`${BASE}/app/pdf-attachments/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', `${OUT}/multi-attachment.pdf`);
await page.waitForTimeout(250);
await page.click('.wb-run-btn');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/multi-attachment-desktop.png`, fullPage: true });
console.log('shots done');
await browser.close();
