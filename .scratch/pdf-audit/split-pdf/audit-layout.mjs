// split-pdf: layout overflow at desktop/mobile for both routes + landing smoke run.
import path from 'node:path';
import {
  CORPUS, issue, open, checkEnvironment, loadFile, waitForWorkspace, waitForSplitReady,
  waitForResults, downloadLinks, verifyOutputs, writeReport, setMode, setPer, setRanges, runButton,
} from './lib.mjs';

const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); };

async function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 3 || r.height < 3) continue;
      if (el.closest('.visually-hidden, [hidden], .sr-only')) continue;
      if (r.right > vw + 1 || r.left < -1) {
        offenders.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 80),
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
          text: (el.innerText || '').trim().slice(0, 60),
        });
      }
    }
    return {
      viewport: vw,
      docScrollWidth: doc.scrollWidth,
      docClientWidth: doc.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
      horizontalOverflow: doc.scrollWidth > vw + 1,
      offenders: offenders.slice(0, 15),
    };
  });
}

const routes = [
  { route: '/app/split-pdf/', name: 'app' },
  { route: '/pdf-tools/split-pdf/', name: 'landing' },
];
const viewports = [
  { width: 1440, height: 1000, name: 'desktop' },
  { width: 390, height: 844, name: 'mobile' },
];

for (const { route, name } of routes) {
  for (const vp of viewports) {
    const session = await open({ viewport: { width: vp.width, height: vp.height }, route });
    const { page, browser } = session;
    const prefix = `${name}-${vp.name}`;

    const empty = await overflow(page);
    await page.screenshot({ path: `.scratch/pdf-audit/split-pdf/shots/${prefix}-empty.png`, fullPage: true });
    step(`${prefix} empty`, empty);

    await loadFile(page, path.resolve(`${CORPUS}/twelve-pages.pdf`));
    await waitForWorkspace(page);
    await waitForSplitReady(page);
    await page.waitForTimeout(800);
    const loaded = await overflow(page);
    await page.screenshot({ path: `.scratch/pdf-audit/split-pdf/shots/${prefix}-loaded.png`, fullPage: true });
    step(`${prefix} loaded`, loaded);

    await runButton(page).click();
    await waitForResults(page, 12, 240000);
    const results = await overflow(page);
    await page.screenshot({ path: `.scratch/pdf-audit/split-pdf/shots/${prefix}-results.png`, fullPage: true });
    step(`${prefix} results`, results);

    await setMode(page, 'ranges');
    await setRanges(page, '5-2');
    await page.waitForTimeout(300);
    const errorState = await overflow(page);
    await page.screenshot({ path: `.scratch/pdf-audit/split-pdf/shots/${prefix}-error.png`, fullPage: true });
    step(`${prefix} range error`, errorState);

    for (const [state, data] of Object.entries({ empty, loaded, results, errorState })) {
      if (data.horizontalOverflow) issue(`${prefix} ${state}: horizontal page overflow`, { scrollWidth: data.docScrollWidth, viewport: data.viewport, offenders: data.offenders });
      else if (data.offenders.length) issue(`${prefix} ${state}: element outside viewport`, data.offenders);
    }

    if (name === 'landing' && vp.name === 'desktop') {
      await setMode(page, 'every-n');
      await setPer(page, 3);
      await runButton(page).click();
      await waitForResults(page, 1, 120000);
      const saved = await downloadLinks(page, 'landing-smoke');
      await verifyOutputs('landing every-3', 'twelve-pages.pdf', saved, [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12]]);
    }

    await checkEnvironment(session, prefix);
    await browser.close();
  }
}

writeReport('report-layout.json', { log });
