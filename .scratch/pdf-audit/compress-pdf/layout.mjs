import path from 'node:path';
import { OUT, compress, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const input = '.scratch/pdf-edge-corpus/files/acroform.pdf';

async function analyze(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const visible = (el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1;
    };
    const all = [...document.querySelectorAll('body *')].filter(visible);
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${(el.className && typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 2).join('.') : '')}`;

    const docOverflowX = document.documentElement.scrollWidth - vw;
    const docOverflowY = document.documentElement.scrollHeight - document.documentElement.clientHeight;

    // Elements sticking out of the viewport horizontally, excluding those inside
    // a deliberately scrollable ancestor.
    const inScroller = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true;
      }
      return false;
    };
    const overflowing = all
      .filter((el) => !inScroller(el))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.right > vw + 1 || r.left < -1)
      .map(({ el, r }) => ({ name: name(el), left: Math.round(r.left), right: Math.round(r.right) }))
      .slice(0, 25);

    // Text clipped by an overflow-hidden box.
    const clipped = all
      .filter((el) => el.childElementCount === 0 && (el.textContent || '').trim())
      .filter((el) => {
        const s = getComputedStyle(el);
        const hidden = ['hidden', 'clip'].includes(s.overflowX) || ['hidden', 'clip'].includes(s.overflowY);
        return hidden && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2);
      })
      .map((el) => ({ name: name(el), text: el.textContent.trim().slice(0, 60), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }))
      .slice(0, 25);

    // Overlapping interactive controls (neither contains the other).
    const interactive = all.filter((el) => el.matches('button, a[href], input, select, textarea, summary, [role="menuitem"], [role="radio"], label') && !el.closest('[hidden]'));
    const overlaps = [];
    for (let i = 0; i < interactive.length; i++) {
      for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ix > 4 && iy > 4) overlaps.push({ a: name(a), b: name(b), ix: Math.round(ix), iy: Math.round(iy) });
      }
    }

    // Controls that cannot be hit: center point belongs to something else.
    const unreachable = interactive
      .filter((el) => el.tagName !== 'LABEL')
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh * 4) return false; // far below fold: scroll needed, not unreachable
        const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
        const y = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
        if (r.top < 0 || r.bottom > vh) return false; // partially outside current viewport
        const hit = document.elementFromPoint(x, y);
        return hit && !(el === hit || el.contains(hit) || hit.contains(el));
      })
      .map((el) => ({ name: name(el), text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60) }));

    // Text that visually collides: leaf text nodes boxes intersect heavily.
    const textLeaves = all.filter((el) => el.childElementCount === 0 && (el.textContent || '').trim() && getComputedStyle(el).position !== 'absolute');
    const textOverlaps = [];
    for (let i = 0; i < textLeaves.length; i++) {
      for (let j = i + 1; j < textLeaves.length; j++) {
        const a = textLeaves[i], b = textLeaves[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ix > 6 && iy > 6) textOverlaps.push({ a: a.textContent.trim().slice(0, 40), b: b.textContent.trim().slice(0, 40), ix: Math.round(ix), iy: Math.round(iy) });
      }
    }

    return {
      viewport: { vw, vh },
      docOverflowX,
      docOverflowY,
      overflowing,
      clipped,
      overlaps: overlaps.slice(0, 30),
      unreachable,
      textOverlaps: textOverlaps.slice(0, 15),
    };
  });
}

const browser = await launch();
const report = {};
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const { page, logs } = await open(browser, { viewport });
  const states = {};
  await page.waitForTimeout(500);
  states.initial = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-initial.png`), fullPage: true });

  await selectFile(page, input);
  await settle(page);
  await page.waitForTimeout(800);
  states.workspace = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-workspace.png`), fullPage: true });

  const run = await compress(page, { level: 'basic', savePath: path.join(OUT, `layout-${label}-download.pdf`) });
  await page.waitForTimeout(500);
  states.result = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-result.png`), fullPage: true });

  // Menus.
  await page.locator('[data-compress-download-split] button[aria-haspopup="menu"]').click();
  await page.waitForTimeout(200);
  states.downloadMenu = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-download-menu.png`), fullPage: true });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Export As' }).click();
  await page.waitForTimeout(200);
  states.exportMenu = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-export-menu.png`), fullPage: true });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Show more' }).click();
  await page.waitForTimeout(300);
  states.showMore = await analyze(page);
  await page.screenshot({ path: path.join(OUT, `layout-${label}-show-more.png`), fullPage: true });

  report[label] = { states, logs };
  console.log(label, JSON.stringify(Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { overflowX: v.docOverflowX, overflowing: v.overflowing.length, clipped: v.clipped.length, overlaps: v.overlaps.length, unreachable: v.unreachable.length, textOverlaps: v.textOverlaps.length }]))));
  await page.close();
}
await browser.close();
saveJson('layout-results.json', report);
