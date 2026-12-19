import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

// --- mobile flow ---
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
  await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
  await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
  await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 30000 });
  const out = await page.locator('[data-wb-output]').innerText();
  console.log('mobile output ok:', out.includes('Simple page 1') && out.includes('Simple page 3'), 'len', out.length);
  await page.getByRole('button', { name: /Copy output/i }).click();
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e.message));
  console.log('mobile copy ok:', clip === out);
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  console.log('mobile result overflow:', JSON.stringify(overflow));
  console.log('mobile logs:', logs.length ? logs.join(' || ') : '(none)');
  await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-html/mobile-result.png', fullPage: false });
  await page.close();
}

// --- drop + network + downloads ---
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  const requests = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
  const before = requests.length;
  const b64 = fs.readFileSync(corpus + '/simple-3p.pdf').toString('base64');
  await page.evaluate(({ b64 }) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], 'dropped-sample.pdf', { type: 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const target = document.querySelector('[data-wb-drop]') || document.querySelector('input[type="file"]').parentElement;
    for (const type of ['dragover', 'drop']) {
      const ev = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
      target.dispatchEvent(ev);
    }
  }, { b64 });
  await page.waitForTimeout(1500);
  const afterDrop = await page.evaluate(() => ({
    meta: document.querySelector('[data-generic-meta]')?.textContent?.trim() ?? null,
    convert: [...document.querySelectorAll('button')].some((b) => /Convert to HTML/.test(b.innerText) && b.getBoundingClientRect().width > 0),
    error: document.querySelector('[data-wb-error]')?.textContent?.trim() ?? '',
  }));
  console.log('after drop:', JSON.stringify(afterDrop));
  if (afterDrop.convert) {
    await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
    await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 30000 });
    console.log('drop conversion text ok:', (await page.locator('[data-wb-output]').innerText()).includes('Simple page 1'));
  }
  const postUploadReqs = requests.slice(before);
  const external = postUploadReqs.filter((u) => !u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:'));
  console.log('requests during drop+convert:', postUploadReqs.length, 'external:', JSON.stringify(external));
  console.log('logs:', logs.length ? logs.join(' || ') : '(none)');
  await page.close();
}
await browser.close();
