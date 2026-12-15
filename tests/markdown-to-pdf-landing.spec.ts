import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// Probe fixtures (see .scratch/markdown-to-pdf-probe/probe.mjs, mirroring the
// markdown-to-pdf branch in src/tools/suite/pdf-workbench-suite.ts lines
// 50-92 and wrapText in src/tools/pdf/page-layout.ts lines 62-84):
// cases.json holds layout expectations (page, x, y, size, face, drawn text)
// for heading+paragraph, list/numbered lines, long-paragraph and
// long-single-word wraps, multi-page overflow, a fenced block, inline
// formatting, literal other blocks, a unicode sample and the empty refusal.
// Every live case was also generated as a real pdf-lib PDF in the probe and
// read back with the same minimal parser used below: pdf-lib's default
// save() packs dictionaries into FlateDecode object streams and writes text
// as hex-encoded Tj strings, so the parser inflates each stream block with
// zlib and then reads /Count, /Type /Page, /MediaBox and <hex> Tj text from
// the decoded text. Page counts and drawn strings matched the layout port
// on all 9 live cases; the multi-page case puts Note 44 last on page 1 and
// Note 45 first on page 2.
const ROUTE = '/pdf-tools/markdown-to-pdf/';
const casesPath = fileURLToPath(new URL('./fixtures/examples/markdown-to-pdf/cases.json', import.meta.url));

interface PdfLine {
  page: number;
  x: number;
  y: number;
  size: number;
  face: string;
  text: string;
}

interface ProbeCase {
  name: string;
  input: string;
  live: boolean;
  need?: string;
  filename?: string;
  metaFromCode?: string;
  pages?: number;
  pdfPageCount?: number;
  error?: string;
  lines?: PdfLine[];
  parsed?: {
    tjStrings: string[];
    countFromDict: number | null;
    typePageCount: number;
    allAscii: boolean;
    textExtractable: boolean;
  };
}

async function loadCases(): Promise<ProbeCase[]> {
  return JSON.parse(await readFile(casesPath, 'utf8')) as ProbeCase[];
}

function caseByName(cases: ProbeCase[], name: string): ProbeCase {
  const found = cases.find((c) => c.name === name);
  if (!found) throw new Error(`missing probe case ${name}`);
  return found;
}

/** Inflate every FlateDecode stream block in a PDF buffer (hand-written). */
function inflateStreams(buf: Buffer): string[] {
  const parts: string[] = [];
  const streamNeedle = Buffer.from('stream');
  const endNeedle = Buffer.from('endstream');
  let idx = 0;
  for (;;) {
    const start = buf.indexOf(streamNeedle, idx);
    if (start < 0) break;
    let contentStart = start + streamNeedle.length;
    if (buf[contentStart] === 13) contentStart += 1;
    if (buf[contentStart] === 10) contentStart += 1;
    const end = buf.indexOf(endNeedle, contentStart);
    if (end < 0) break;
    let contentEnd = end;
    if (contentEnd > contentStart && buf[contentEnd - 1] === 10) contentEnd -= 1;
    if (contentEnd > contentStart && buf[contentEnd - 1] === 13) contentEnd -= 1;
    try {
      parts.push(inflateSync(buf.subarray(contentStart, contentEnd)).toString('latin1'));
    } catch {
      // Not a FlateDecode stream; skip it.
    }
    idx = end + endNeedle.length;
  }
  return parts;
}

/**
 * Minimal PDF reader for these pdf-lib outputs: %PDF header, page count from
 * the Pages /Count (falling back to counting /Type /Page), MediaBox values,
 * and drawn text from (…) Tj and <hex> Tj operators (pdf-lib writes standard
 * font text hex-encoded) in the raw plus inflated text. This is enough to
 * assert page counts and searchable drawn lines without a PDF library.
 */
function parsePdf(bytes: Buffer) {
  const raw = bytes.toString('latin1');
  const text = `${raw}\n${inflateStreams(bytes).join('\n')}`;
  const countMatch = /\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/s.exec(text)
    ?? /\/Count\s+(\d+)/.exec(text);
  const typePageCount = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  const pageCount = countMatch?.[1] ? Number(countMatch[1]) : typePageCount;
  const found: Array<{ index: number; value: string }> = [];
  let m: RegExpExecArray | null;
  const literalRe = /\(((?:\\.|[^()\\])*)\)\s*Tj/g;
  while ((m = literalRe.exec(text)) !== null) {
    found.push({
      index: m.index,
      value: (m[1] ?? '').replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n').replace(/\\r/g, '\r'),
    });
  }
  const hexRe = /<([0-9A-Fa-f\s]+)>\s*Tj/g;
  while ((m = hexRe.exec(text)) !== null) {
    const hex = (m[1] ?? '').replace(/\s+/g, '');
    found.push({
      index: m.index,
      value: Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex').toString('latin1'),
    });
  }
  found.sort((a, b) => a.index - b.index);
  return {
    header: raw.slice(0, 4),
    pageCount,
    typePageCount,
    texts: found.map((f) => f.value),
    mediaboxes: [...new Set([...text.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((x) => (x[1] ?? '').trim()))],
  };
}

async function runAndDownload(page: Page, input: string, expectedPages: number) {
  // Suite textarea labelled "Markdown source" (registry.ts line 2405); the
  // run button is the WorkbenchWorkflow submit [data-wb-run] ("Export PDF").
  await page.getByRole('textbox', { name: 'Markdown source', exact: true }).fill(input);
  await page.locator('[data-wb-run]').click();
  // Meta line is built verbatim in the processor as
  // `Rendered ${count} page(s) (${kb} KB).` (pdf-workbench-suite.ts line 89);
  // the KB figure follows the generated byte length, so pin the page count
  // and the exact wording/shape rather than the size digits.
  const metaPattern = new RegExp(`^Rendered ${expectedPages} page\\(s\\) \\([0-9]+\\.[0-9] KB\\)\\.$`);
  await expect.poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? null, { timeout: 60_000 })
    .toMatch(metaPattern);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const link = page.getByRole('link', { name: 'Download markdown.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('markdown.pdf');
  return readFile((await download.path())!);
}

test('markdown-to-pdf landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/markdown-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Markdown to PDF Converter', level: 1 })).toBeVisible();

  for (const id of ['export-steps', 'worked-example', 'layout-rules', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Guide-scoped hygiene: no trust phrases (workspace chrome outside
  // .mp-guide is not part of this landing copy), no downloadable examples,
  // and the single technical disclosure stays closed.
  const guide = page.locator('.mp-guide');
  const guideText = ((await guide.textContent()) ?? '').toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'no upload required',
    'zero uploads',
    'locally',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(guide.locator('a[href^="/examples/"], [download], a[href$=".pdf"]')).toHaveCount(0);
  const details = guide.locator('.mp-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // Worked example: source and drawn PDF lines are the probe case verbatim.
  const cases = await loadCases();
  const worked = caseByName(cases, 'heading-and-paragraph');
  expect(worked.pages).toBe(1);
  expect(worked.metaFromCode).toBe('Rendered 1 page(s) (1.2 KB).');
  expect(await guide.locator('.mp-example-box pre').first().textContent()).toBe(worked.input);
  const drawnLines = await guide.locator('.mp-pdf-lines li span').allTextContents();
  expect(drawnLines).toEqual((worked.lines ?? []).map((l) => l.text));
  await expect(guide.locator('section[aria-labelledby="worked-example"]')).toContainText('499 pt');
  await expect(guide.locator('section[aria-labelledby="worked-example"]')).toContainText('Note 44');
  await expect(guide.locator('section[aria-labelledby="worked-example"]')).toContainText('Note 45 opens page 2');

  // Steps quote the real controls and the always-same download name.
  const steps = guide.locator('.mp-steps');
  await expect(steps).toContainText('Markdown source');
  await expect(steps).toContainText('Export PDF');
  await expect(steps).toContainText('Rendered 1 page(s) (1.2 KB).');
  await expect(steps).toContainText('markdown.pdf');

  // Layout rules carry the verified geometry, sizes and recognised blocks.
  const layout = guide.locator('section[aria-labelledby="layout-rules"]');
  await expect(layout).toContainText('595 × 842 pt');
  await expect(layout).toContainText('Helvetica-Bold');
  await expect(layout).toContainText('no bullet dot appears');
  await expect(layout).toContainText('170-character');
  await expect(layout).toContainText('107 characters');
  await expect(layout).toContainText('1. first');

  // Limits: stripped vs literal formatting, fences, unicode and refusal.
  const limits = guide.locator('section[aria-labelledby="limits-and-edge-cases"]');
  await expect(limits).toContainText('stripped in paragraphs only');
  await expect(limits).toContainText('kept literally');
  await expect(limits).toContainText('not clickable');
  await expect(limits).toContainText('Code fences are not recognised');
  await expect(limits).toContainText('no monospace font');
  await expect(limits).toContainText('Caf  notes   na ve r sum     done');
  await expect(limits).toContainText('Enter Markdown text to convert to PDF.');

  // Closed technical details name the processor, wrap helper and patterns.
  const technicalText = (await details.textContent()) ?? '';
  expect(technicalText).toContain('src/tools/suite/pdf-workbench-suite.ts');
  expect(technicalText).toContain('src/tools/pdf/page-layout.ts');
  expect(technicalText).toContain('/^(#{1,3})\\s+(.+)$/');
  expect(technicalText).toContain('/[^\\x20-\\x7e]/g');
  expect(technicalText).toContain('pdf-lib (https://github.com/Hopding/pdf-lib)');

  // Visible FAQs and structured data align 1:1 (both empty for this slug).
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('markdown-to-pdf fixture cases replay through the real controls: PDF header, filename, meta, pages and drawn text', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const cases = await loadCases();
  const liveCases = cases.filter((c) => c.live);
  expect(liveCases.map((c) => c.name)).toEqual([
    'heading-and-paragraph',
    'list-items-and-numbered-lines',
    'long-paragraph-wrap',
    'long-single-word',
    'multi-page-overflow',
    'fenced-code-block',
    'unicode-sanitised-to-spaces',
    'inline-formatting',
    'other-blocks-literal',
  ]);

  for (const expected of liveCases) {
    expect(expected.filename).toBe('markdown.pdf');
    expect(expected.pages).toBeGreaterThanOrEqual(1);
    expect(expected.metaFromCode).toMatch(new RegExp(`^Rendered ${expected.pages} page\\(s\\) \\([0-9]+\\.[0-9] KB\\)\\.$`));
    expect(expected.parsed?.textExtractable).toBe(true);

    // Fresh navigation per case so no stale meta line or download link from
    // the previous run can satisfy this run's assertions early.
    await page.goto(ROUTE);
    const bytes = await runAndDownload(page, expected.input, expected.pages ?? 1);
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('%PDF');

    const parsed = parsePdf(bytes);
    expect(parsed.pageCount).toBe(expected.pages);
    expect(parsed.pageCount).toBeGreaterThanOrEqual(1);
    expect(parsed.mediaboxes).toContain('0 0 595 842');
    // Searchable drawn text via the tiny parser, equal to the probe layout.
    expect(parsed.texts).toEqual((expected.lines ?? []).map((l) => l.text));
    expect(parsed.texts).toEqual(expected.parsed?.tjStrings);

    if (expected.name === 'multi-page-overflow') {
      // Probe-proven pagination: page 2 exists and opens with Note 45.
      expect(parsed.pageCount).toBeGreaterThanOrEqual(2);
      const page1 = (expected.lines ?? []).filter((l) => l.page === 1);
      const page2 = (expected.lines ?? []).filter((l) => l.page === 2);
      expect(page1.at(-1)?.text).toBe('Note 44: check the tide board');
      expect(page2[0]?.text).toBe('Note 45: check the tide board');
      const note45At = parsed.texts.indexOf('Note 45: check the tide board');
      expect(note45At).toBe(page1.length);
    }
    if (expected.name === 'list-items-and-numbered-lines') {
      // The prepended bullet is sanitised to a space: items carry two
      // leading spaces at the list indent and no bullet glyph is drawn.
      expect(parsed.texts[0]).toBe('  apples');
      expect(parsed.texts[4]).toBe('1. first numbered');
    }
    if (expected.name === 'unicode-sanitised-to-spaces') {
      expect(parsed.texts).toEqual(['Caf  notes   na ve r sum     done']);
    }
    if (expected.name === 'inline-formatting') {
      expect(parsed.texts[0]).toContain('A bold word and *gentle* words');
      expect(parsed.texts[1]).toBe('**Kept** in a heading');
    }
  }

  // Whitespace-only source is refused with the processor message verbatim.
  const empty = caseByName(cases, 'empty-input-refused');
  expect(empty.live).toBe(false);
  expect(empty.error).toBe('Enter Markdown text to convert to PDF.');
  await page.goto(ROUTE);
  await page.getByRole('textbox', { name: 'Markdown source', exact: true }).fill(empty.input);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter Markdown text to convert to PDF.', { timeout: 60_000 });
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('markdown-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    await expect(page.locator('#export-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mp-guide')).toHaveCount(0);
});
