import { chromium } from 'playwright';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

async function run(path, fixture) {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:4361${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.setInputFiles('input[data-file]', fixture);
  await page.waitForTimeout(2200);
  await page.evaluate(() => {
    window.__ev = [];
    const t0 = performance.now();
    const stamp = () => Math.round(performance.now() - t0);
    document.addEventListener('fullscreenchange', () => window.__ev.push({ ev: 'change', t: stamp(), fs: document.fullscreenElement?.id || document.fullscreenElement?.tagName || null }));
    const b = document.createElement('button');
    b.id = 'probe-btn';
    b.textContent = 'probe';
    b.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:99999';
    b.onclick = () => {
      window.__ev.push({ call: 'requestFullscreen', t: stamp() });
      document.querySelector('[data-stage]').requestFullscreen()
        .then(() => window.__ev.push({ resolved: true, t: stamp(), fs: document.fullscreenElement?.id || document.fullscreenElement?.tagName || null }))
        .catch(e => window.__ev.push({ rejected: e.name + ':' + e.message, t: stamp() }));
    };
    document.body.append(b);
  });
  await page.click('#probe-btn');
  await page.waitForTimeout(1500);
  const res = await page.evaluate(() => ({ ev: window.__ev, finalFs: document.fullscreenElement?.id || document.fullscreenElement?.tagName || null }));
  await page.close();
  return res;
}

const fixture = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf';
console.log('LANDING pointer:', JSON.stringify(await run('/pdf-tools/pdf-presentation/', fixture)));
console.log('APP pointer:', JSON.stringify(await run('/app/pdf-presentation/', fixture)));
await context.close();
await browser.close();
