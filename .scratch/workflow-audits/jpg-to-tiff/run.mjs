import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/jpg-to-tiff';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
await p.goto('http://127.0.0.1:4321/image-tools/jpg-to-tiff/', { waitUntil: 'networkidle' });
await p.locator('input[type=file]').setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/04-ours-workspace.png` });
const runBtn = p.getByRole('button', { name: /Convert JPG to TIFF/i });
console.log('run visible:', await runBtn.count());
await runBtn.click();
try {
  const dl = p.getByRole('link', { name: /Download image/i });
  await dl.waitFor({ timeout: 60000 });
  await p.screenshot({ path: `${out}/05-ours-result.png` });
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), dl.click()]);
  const path = await d.path();
  console.log('download ok:', d.suggestedFilename(), path);
} catch (e) { console.log('convert FAIL', String(e).slice(0,300)); }
// edge case: invalid file
await p.goto('http://127.0.0.1:4321/image-tools/jpg-to-tiff/', { waitUntil: 'networkidle' });
await p.locator('input[type=file]').setInputFiles({ name: 'wrong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image at all') });
await p.getByRole('button', { name: /Convert JPG to TIFF/i }).click();
await p.waitForTimeout(2000);
const alert = p.getByRole('alert');
console.log('invalid alert:', (await alert.count()) ? (await alert.first().textContent())?.slice(0,160) : 'NONE');
await p.screenshot({ path: `${out}/06-ours-invalid.png` });
await b.close();
