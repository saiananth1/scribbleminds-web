import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const BASE = 'http://127.0.0.1:4321';
const OUT = '.scratch/workflow-audits/unlock-pdf';
const locked = await readFile(`${OUT}/sample-3page-locked-test1234.pdf`);
const plain = await readFile(`${OUT}/sample-3page.pdf`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

// 1. Public landing / upload state
await page.goto(`${BASE}/pdf-tools/unlock-pdf/`);
await page.waitForLoadState('networkidle');
await page.screenshot({ path: `${OUT}/ours-01-public-landing.png` });

// 2. Upload already-unlocked PDF + password -> expect "already opens without encryption"
await page.goto(`${BASE}/pdf-tools/unlock-pdf/`);
{
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'sample-3page.pdf', mimeType: 'application/pdf', buffer: plain });
}
await page.getByLabel('PDF password', { exact: true }).fill('test1234');
await page.screenshot({ path: `${OUT}/ours-02-unlocked-file-plus-password.png` });
await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
await page.getByRole('alert').waitFor({ timeout: 15000 });
console.log('ALREADY-UNLOCKED ALERT:', JSON.stringify(await page.getByRole('alert').innerText()));
await page.screenshot({ path: `${OUT}/ours-03-already-unencrypted-alert.png` });

// 3. Locked file, wrong password
await page.goto(`${BASE}/pdf-tools/unlock-pdf/`);
{
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'sample-3page-locked.pdf', mimeType: 'application/pdf', buffer: locked });
}
await page.getByLabel('PDF password', { exact: true }).fill('wrong');
await page.screenshot({ path: `${OUT}/ours-04-locked-wrong-password.png` });
await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
await page.getByRole('alert').waitFor({ timeout: 15000 });
console.log('WRONG-PW ALERT:', JSON.stringify(await page.getByRole('alert').innerText()));
console.log('DOWNLOAD LINKS AFTER WRONG PW:', await page.getByRole('link', { name: /Download PDF/ }).count());
await page.screenshot({ path: `${OUT}/ours-05-wrong-password-alert.png` });

// 4. Locked file, correct password -> result + download
await page.getByLabel('PDF password', { exact: true }).fill('test1234');
await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 20000 });
console.log('SUCCESS TEXT PRESENT:', await page.getByText('Your PDF is ready.').count());
await page.screenshot({ path: `${OUT}/ours-06-result-ready.png` });
{
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const dl = await download;
  console.log('DOWNLOAD FILENAME:', await dl.suggestedFilename());
  const buf = await readFile(await dl.path());
  console.log('DOWNLOAD BYTES:', buf.length);
}

// 5. App route landing
await page.goto(`${BASE}/app/unlock-pdf/`);
await page.waitForLoadState('networkidle');
await page.screenshot({ path: `${OUT}/ours-07-app-route.png` });
console.log('APP ROUTE TITLE:', await page.title());

await browser.close();
console.log('DONE');
