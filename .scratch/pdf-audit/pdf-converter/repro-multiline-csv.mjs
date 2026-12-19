import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-converter';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
await mkdir(path.join(OUT, 'bug-multiline-csv'), { recursive: true });

const variants = [
  { name: 'quoted-multiline.csv', bytes: await readFile(path.join(CORPUS, 'quoted-multiline.csv')) },
  { name: 'minimal-quoted-newline.csv', bytes: Buffer.from('a,b\n"x\ny",z\n') },
  { name: 'minimal-no-newline.csv', bytes: Buffer.from('a,b\n"x y",z\n') },
  { name: 'quoted-crlf.csv', bytes: Buffer.from('a,b\r\n"x\r\ny",z\r\n') },
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
for (const v of variants) {
  await page.goto('http://127.0.0.1:4361/app/pdf-converter/', { waitUntil: 'domcontentloaded' });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await chooser).setFiles({ name: v.name, mimeType: 'text/csv', buffer: v.bytes });
  await page.waitForFunction(() => { const ws = document.querySelector('.converter-workspace'); return Boolean(ws && !ws.hidden); }, null, { timeout: 60000 });
  await page.locator('button[type="submit"]').click();
  await page.waitForFunction(() => {
    const results = document.querySelector('.results');
    const alert = document.querySelector('.form-error [role="alert"]');
    return Boolean((results && !results.hidden) || (alert && alert.textContent.trim()));
  }, null, { timeout: 120000 });
  const state = await page.evaluate(() => ({
    alert: document.querySelector('.form-error [role="alert"]')?.textContent.trim() ?? '',
    resultVisible: !document.querySelector('.results')?.hidden,
    links: [...document.querySelectorAll('.results a[download]')].map(a => a.download),
  }));
  console.log(v.name, JSON.stringify(state));
  if (v.name === 'quoted-multiline.csv') {
    await page.screenshot({ path: path.join(OUT, 'bug-multiline-csv', 'error.png'), fullPage: false });
    // download DOM snippet for evidence
    await writeFile(path.join(OUT, 'bug-multiline-csv', 'error.html'), await page.locator('.form-error').innerHTML());
  }
}
await browser.close();
