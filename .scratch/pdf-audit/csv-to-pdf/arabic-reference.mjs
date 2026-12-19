import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 700, height: 400 } });
await page.setContent(`
<html><body style="margin:0;background:#fff">
<div style="font: 60px 'Geeza Pro', 'Noto Sans Arabic', sans-serif; direction: rtl; text-align: left; padding: 10px">
<div>القاهرة</div>
<div>أحمد</div>
<div>دبي</div>
</div></body></html>`);
await page.screenshot({ path: '.scratch/pdf-audit/csv-to-pdf/screens/arabic-reference.png' });
await browser.close();
