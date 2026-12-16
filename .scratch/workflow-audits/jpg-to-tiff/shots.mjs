import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/jpg-to-tiff';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
try {
  await p.goto('http://127.0.0.1:4321/image-tools/jpg-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 });
  await p.screenshot({ path: `${out}/01-ours-public-landing.png` });
  console.log('ours public ok');
} catch (e) { console.log('ours public FAIL', String(e).slice(0,200)); }
try {
  await p.goto('http://127.0.0.1:4321/app/jpg-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 });
  await p.screenshot({ path: `${out}/02-ours-app-landing.png` });
  console.log('ours app ok');
} catch (e) { console.log('ours app FAIL', String(e).slice(0,200)); }
try {
  await p.goto('https://cloudconvert.com/jpg-to-tiff', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${out}/03-competitor-landing.png` });
  console.log('competitor ok:', p.url());
} catch (e) { console.log('competitor FAIL', String(e).slice(0,200)); }
await b.close();
