import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
for (const file of ['simple-3p.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'rich.html']) {
  await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
  const buffer = await readFile(`${CORPUS}/${file}`);
  await (await picker).setFiles({ name: file.replace(/\.[^.]+$/, '') + '.pptx', mimeType: MIME, buffer });
  await page.waitForTimeout(1200);
  const ws = await page.locator('[data-generic-workspace]').isVisible().catch(() => false);
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260);
  console.log(`\n${file} (${buffer.length}B) workspace=${ws}\n  ${text}`);
}
await browser.close();
