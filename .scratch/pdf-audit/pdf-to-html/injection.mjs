import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html';
const fixture = path.join(outDir, 'fixtures', 'injection.pdf');
const browser = await chromium.launch();
const failures = [];

for (const route of ['/app/pdf-to-html/', '/pdf-tools/pdf-to-html/']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  const dialogs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
  page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });

  await page.goto(base + route, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
  await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
  const shown = await page.locator('[data-wb-output]').innerText();
  console.log(`\n=== ${route} displayed output snippet ===\n` + shown.split('\n').slice(0, 14).join('\n'));
  const rawScriptInDisplayedDom = await page.locator('[data-wb-output] script').count();
  if (rawScriptInDisplayedDom > 0) failures.push(`${route}: <script> element created inside displayed output`);
  if (!shown.includes('&lt;script&gt;')) failures.push(`${route}: displayed output missing escaped &lt;script&gt;`);
  if (shown.includes('<script>')) failures.push(`${route}: displayed output contains raw <script>`);

  // Downloaded HTML
  const anchor = page.locator('a[download]').first();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), anchor.click()]);
  const savePath = path.join(outDir, 'downloads', `injection--${route.includes('/app/') ? 'app' : 'landing'}--${dl.suggestedFilename()}`);
  await dl.saveAs(savePath);
  const html = fs.readFileSync(savePath, 'utf8');
  console.log(`download ${dl.suggestedFilename()} ${html.length}B`);
  const rawScript = /<script/i.test(html);
  if (rawScript) failures.push(`${route}: downloaded HTML contains raw <script`);
  if (!html.includes('&lt;script&gt;')) failures.push(`${route}: downloaded HTML missing escaped script text`);
  if (!html.includes('&amp;')) failures.push(`${route}: downloaded HTML missing escaped ampersand`);

  // Open the downloaded HTML and make sure nothing executes and literal text renders.
  const vp = await browser.newPage();
  const fileDialogs = [];
  vp.on('dialog', async (d) => { fileDialogs.push(d.message()); await d.dismiss(); });
  await vp.goto('file://' + savePath);
  await vp.waitForTimeout(700);
  const bodyText = await vp.locator('body').innerText();
  const scriptEls = await vp.locator('script').count();
  console.log('opened file: bodyText snippet:', JSON.stringify(bodyText.slice(0, 240)), 'scriptEls:', scriptEls, 'dialogs:', JSON.stringify(fileDialogs));
  if (fileDialogs.length) failures.push(`${route}: alert fired from downloaded HTML: ${fileDialogs.join('|')}`);
  if (scriptEls > 0) failures.push(`${route}: downloaded HTML executed as ${scriptEls} script element(s)`);
  if (!bodyText.includes('<script>alert("xss")</script>')) failures.push(`${route}: literal script text not preserved when opened`);
  if (!bodyText.includes('A &amp; B &lt; C > D')) failures.push(`${route}: ampersand text round-trip failed: ${JSON.stringify(bodyText)}`);
  await vp.close();
  console.log('logs:', logs.length ? logs.join(' || ') : '(none)');
  await page.close();
}

// Filename injection
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pdf = fs.readFileSync(fixture);
  await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').setInputFiles({ name: '</title><script>alert(9)</script>.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
  await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
  const shown = await page.locator('[data-wb-output]').innerText();
  const titleLine = shown.split('\n').find((l) => l.includes('<title>')) || '';
  console.log('\n=== filename injection: title line ===\n' + titleLine);
  if (/<script/i.test(shown)) failures.push('filename injection: raw <script> in output');
  await page.close();
}

console.log('\nFAILURES:', failures.length ? JSON.stringify(failures, null, 2) : '(none)');
await browser.close();
