import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

async function newPage(viewport = { width: 1440, height: 1000 }) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
  return { page, logs };
}

// A. non-PDF via input
{
  const { page, logs } = await newPage();
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(corpus + '/unicode.txt');
  await page.waitForTimeout(1500);
  console.log('TXT via input -> tables:', await page.locator('main table').count(), 'alerts:', JSON.stringify((await page.locator('[role="alert"], .wb-error, [data-wb-error]').allInnerTexts()).filter(Boolean)));
  console.log('  logs:', logs.length ? logs.join(' | ') : '(none)');
  await page.close();
}

// B. drop a PDF and a TXT onto the drop zone
for (const name of ['mixed-sizes.pdf', 'unicode.txt']) {
  const { page, logs } = await newPage();
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  const buffer = (await import('node:fs')).readFileSync(corpus + '/' + name);
  await page.evaluate(async ({ name, bytes }) => {
    const drop = document.querySelector('[data-drop]') ?? document.querySelector('[data-wb-file]')?.closest('form');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(bytes)], name, { type: name.endsWith('.pdf') ? 'application/pdf' : 'text/plain' }));
    for (const type of ['dragenter', 'dragover', 'drop']) {
      drop.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, { name, bytes: [...buffer] });
  await page.waitForTimeout(2000);
  console.log(`DROP ${name} -> tables:`, await page.locator('main table').count(), 'alerts:', JSON.stringify((await page.locator('[role="alert"], .wb-error, [data-wb-error]').allInnerTexts()).filter(Boolean)));
  console.log('  logs:', logs.length ? logs.join(' | ') : '(none)');
  await page.close();
}

// C. landing re-run control
{
  const { page, logs } = await newPage();
  await page.goto(base + '/pdf-tools/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  await page.locator('[data-wb-file]').setInputFiles(corpus + '/one-page.pdf');
  await page.waitForTimeout(1800);
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(1200);
  console.log('landing re-run rows:', await page.locator('main table tr').count(), 'alerts:', JSON.stringify((await page.locator('[role="alert"], .wb-error, [data-wb-error]').allInnerTexts()).filter(Boolean)));
  console.log('  logs:', logs.length ? logs.join(' | ') : '(none)');
  await page.close();
}
await browser.close();
