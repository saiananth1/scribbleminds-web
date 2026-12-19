import { expectCompactLanding, expectPublicGuide } from './public-guide';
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
const APP_ROUTE = '/app/markdown-to-pdf/';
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
    // zlib accepts the trailing PDF line break. Trimming CR/LF can corrupt the checksum.
    try {
      parts.push(inflateSync(buf.subarray(contentStart, end)).toString('latin1'));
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
  // pdf-lib writes standard-font text in WinAnsi; map 0x80-0x9F to its glyphs.
  const winAnsi = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ';
  while ((m = hexRe.exec(text)) !== null) {
    const hex = (m[1] ?? '').replace(/\s+/g, '');
    found.push({
      index: m.index,
      value: Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex').toString('latin1')
        .replace(/[\x80-\x9f]/g, (c) => winAnsi[c.charCodeAt(0) - 0x80]),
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
  // The generated size varies. Verify the page count and size format.
  const metaPattern = new RegExp(`^Rendered ${expectedPages} ${expectedPages === 1 ? 'page' : 'pages'} \\([0-9]+\\.[0-9] KB\\)\\.$`);
  await expect.poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? null, { timeout: 60_000 })
    .toMatch(metaPattern);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const link = page.getByRole('link', { name: 'Download markdown.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('markdown.pdf');
  return readFile((await download.path())!);
}

test('markdown-to-pdf landing has no inline form and opens the app via Paste Content', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/markdown-to-pdf/');
  await expect(page.locator('textarea')).toBeHidden();
  const launch = page.getByRole('link', { name: 'Paste Content', exact: true });
  await expect(launch).toBeVisible();
  await expect(launch).toHaveAttribute('href', APP_ROUTE);
  await launch.click();
  await expect(page).toHaveURL(/\/app\/markdown-to-pdf\/$/);
  await expect(page.getByRole('textbox', { name: 'Markdown source', exact: true })).toBeVisible();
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
    expect(expected.metaFromCode).toMatch(new RegExp(`^Rendered ${expected.pages} ${expected.pages === 1 ? 'page' : 'pages'} \\([0-9]+\\.[0-9] KB\\)\\.$`));
    expect(expected.parsed?.textExtractable).toBe(true);

    // Fresh navigation per case so no stale meta line or download link from
    // the previous run can satisfy this run's assertions early.
    await page.goto(APP_ROUTE);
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
      // Bullets are drawn at the list indent; numbered lines stay literal.
      expect(parsed.texts[0]).toBe('• apples');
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
  await page.goto(APP_ROUTE);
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
    await expect(page.locator('#instructions-title')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mp-guide')).toHaveCount(0);
});
