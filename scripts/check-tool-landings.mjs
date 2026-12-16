// Run against the local production build. Inspect the prerendered layout even with scripts disabled.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { chromium } from '@playwright/test';
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4361';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname));
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: Boolean(process.env.REPORT_WORD_COUNTS), serviceWorkers: 'block' });
  const index = await context.newPage();
  await index.goto('/');
  const catalog = JSON.parse(await index.locator('#catalog-search-index').textContent());
  const routes = new Set(catalog.map(tool => tool.href));
  assert(routes.size >= 612 && routes.size === catalog.length);
  const queue = [...routes];
  const failures = [];
  const wordCounts = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    const page = await context.newPage();
    while (queue.length) {
      const href = queue.shift();
      try {
        await page.setViewportSize({ width: 1280, height: 860 });
        assert.equal((await page.goto(href)).status(), 200);
        for (const width of [1280, 320]) {
          await page.setViewportSize({ width, height: 860 });
          const { issues, preview, words } = await page.evaluate(async () => {
            await document.fonts.ready;
            const stack = document.querySelector('.tool-marketing-stack');
            const issues = [];
            const require = (condition, name) => { if (!condition) issues.push(name); };
            require(document.querySelectorAll('.utility-heading h1').length === 1 && !document.querySelector('.utility-category'), 'title');
            require(document.documentElement.scrollWidth <= innerWidth + 1, 'overflow');
            const box = stack.getBoundingClientRect();
            require(Math.abs(box.width - document.querySelector('.utility').clientWidth) < 2, 'width');
            const shot = stack.querySelector('.workspace-shot img, .screen.mac img');
            // Check both assets without waiting on lazy loading in background tabs.
            const source = shot.closest('picture')?.querySelector('source');
            const preview = source && matchMedia(source.media).matches ? source.srcset : shot.src;
            require(!stack.querySelector('[slot="instructions"]'), 'unassigned instructions');
            require(stack.querySelectorAll('.sub-lead').length === 1, 'intro');
            const faq = document.querySelector('script[type="application/ld+json"]');
            if (faq) {
              const entries = JSON.parse(faq.textContent)['@graph'].find(node => node['@type'] === 'FAQPage')?.mainEntity;
              const visible = [...stack.querySelectorAll('.faq-item')];
              require((entries?.length ?? 0) === visible.length && visible.every((item, i) =>
                entries[i].name === item.querySelector('summary').textContent.trim()
                && entries[i].acceptedAnswer.text === item.querySelector('.faq-answer p').textContent), 'FAQ metadata');
            }
            const related = stack.querySelectorAll('.landing-related a, .tool-cards a');
            require(related.length > 0 && related.length <= 5, 'related');
            const strengths = stack.querySelector('.landing-strengths, .need-grid');
            if (strengths) require(strengths.querySelectorAll('li').length > 0 && strengths.querySelectorAll('li').length <= 6, 'strengths');
            require(stack.querySelectorAll('.landing-guides a, .guides a').length === 2, 'guides');
            require((!stack.querySelector('.faq-section') || stack.querySelector('.faq-item')?.open) && !stack.querySelector('details:not(.faq-item)'), 'disclosures');
            const order = [shot, related[0], ...stack.querySelectorAll('.landing-strengths, .need-grid, .faq-section'), stack.querySelector('.landing-guides, .guides')];
            require(order.every((el, i) => el && (!i || order[i - 1].getBoundingClientRect().bottom <= el.getBoundingClientRect().top + 1)), 'order');
            for (const el of stack.querySelectorAll('.tool-guide-content > section, .landing-howto, .howto-band')) {
              const rect = el.getBoundingClientRect();
              if (rect.left < box.left - 1 || rect.right > box.right + 1) issues.push(el.className || 'section');
            }
            // The visible tool and landing copy excludes the site header, footer and closed answers.
            const utility = document.querySelector('.utility');
            const walker = document.createTreeWalker(utility, NodeFilter.SHOW_TEXT);
            let words = 0;
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (!node.data.trim() || node.parentElement.closest('svg,style,script,template,details:not([open]) .faq-answer,.sr-only,.visually-hidden')) continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              if (range.getClientRects().length) words += node.data.match(/[\p{L}\p{N}]+(?:['’.\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
            }
            require(words > 0 && words <= 900, 'word budget');
            return { issues, preview, words };
          });
          if (width === 1280) wordCounts.push({ href, words });
          const url = new URL(preview, page.url());
          assert.equal(url.origin, new URL(baseURL).origin);
          const response = await context.request.get(url.href, { timeout: 5000 });
          assert(response.ok(), url.href);
          const metadata = await sharp(await response.body()).metadata();
          await response.dispose();
          assert.equal(metadata.width, width === 320 ? 486 : 1500);
          assert.equal(metadata.height, width === 320 ? 305 : 840);
          if (issues.length) failures.push({ href, width, issues });
        }
      } catch (error) { failures.push({ href, error: error.message }); }
    }
  }));
  if (process.env.REPORT_WORD_COUNTS) console.log(JSON.stringify(wordCounts.sort((a, b) => b.words - a.words)));
  console.log(JSON.stringify(failures));
  console.log(`${routes.size} tool pages at both widths, ${failures.length} failures`);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
