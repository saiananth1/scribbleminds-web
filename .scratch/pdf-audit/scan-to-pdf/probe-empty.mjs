import { chromium } from '@playwright/test';
const browser = await chromium.launch();
for (const [name, opts] of [['desktop',{viewport:{width:1440,height:1000}}],['mobile',{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}]]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  for (const route of ['/pdf-tools/scan-to-pdf/','/app/scan-to-pdf/']) {
    await page.goto('http://127.0.0.1:4361'+route);
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
    const label = route.includes('/app/') ? 'app' : 'public';
    await page.screenshot({ path: `.scratch/pdf-audit/scan-to-pdf/screenshots/${label}-${name}-empty.png`, fullPage: true });
    const info = await page.evaluate(() => ({
      choose: !!document.querySelector('[data-choose]')?.getBoundingClientRect().width,
      camera: [...document.querySelectorAll('[data-use-camera]')].map(b=>b.getBoundingClientRect().width),
      clear: (()=>{const c=document.querySelector('[data-clear]'); return {hidden:c.hidden, box:c.getBoundingClientRect().toJSON()};})(),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    console.log(name, route, JSON.stringify(info));
  }
  await ctx.close();
}
await browser.close();
