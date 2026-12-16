import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/webp-to-jpg';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const log = (...a) => console.log(...a);
try {
  await page.goto('http://127.0.0.1:4321/image-tools/webp-to-jpg/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/ours-landing.png` });
  log('landing shot ok');
  const chooseBtn = page.locator('[data-choose]');
  log('choose text:', await chooseBtn.textContent().catch(()=>'(none)'));
  const fileInput = page.locator('input[type=file][data-file]');
  log('file accept:', await fileInput.getAttribute('accept'));
  log('convert disabled before file:', await page.locator('[data-run]').isDisabled());
  // upload rgba fixture
  await fileInput.setInputFiles(['tests/fixtures/image-tools/rgba.webp']);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/ours-selected.png` });
  log('selection:', (await page.locator('[data-choose]').textContent().catch(()=>''))?.slice(0,200));
  const statusText = await page.locator('body').innerText();
  log('has filename after select:', /rgba/i.test(statusText));
  log('convert disabled after file:', await page.locator('[data-run]').isDisabled());
  await page.screenshot({ path: `${out}/ours-configure.png` });
  // convert
  await page.locator('[data-run]').click();
  log('clicked convert');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/ours-processing.png` });
  // wait for download link
  const dl = page.locator('a[download], [data-download], a[href^="blob:"]');
  try {
    await dl.first().waitFor({ timeout: 15000 });
    log('result appeared');
  } catch { log('NO result link found'); }
  await page.screenshot({ path: `${out}/ours-result.png`, fullPage: true });
  log('body snippet:', (await page.locator('body').innerText()).slice(0, 1500));
} catch (e) { console.log('ERROR', e.message); }
await browser.close();
