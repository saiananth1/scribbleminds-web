// Corpus acceptance: which fixtures open, which are rejected, and with what message.
import { launch, openPdf, corpus, BASE, writeJson, shot } from './lib/harness.mjs';

const names = ['simple-3p', 'mixed-sizes', 'rotated', 'images', 'tables', 'acroform', 'attachment',
  'scanned', 'one-page', 'twelve-pages', 'sixty-pages', 'blank-mixed', 'corrupt', 'zero-byte', 'not-a-pdf', 'protected'];

const { browser, page, issues } = await launch();
const results = [];
try {
  for (const name of names) {
    issues.length = 0;
    const started = Date.now();
    const outcome = await openPdf(page, corpus(name));
    const pageCount = outcome.accepted
      ? await page.locator('[data-stage] [data-page-index]').count()
      : 0;
    results.push({ name, ...outcome, pageCount, ms: Date.now() - started, issues: [...issues] });
    console.log(JSON.stringify(results.at(-1)));
    if (outcome.accepted) {
      // Fresh state for the next fixture.
      await page.goto(`${BASE}/app/redact-pdf/`, { waitUntil: 'networkidle' });
    }
  }
} finally {
  await browser.close();
}
await writeJson('corpus-acceptance.json', results);
