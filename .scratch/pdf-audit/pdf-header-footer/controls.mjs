// Controls matrix on twelve-pages.pdf: labels, alignment, style, apply-to, limits.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, ROOT, ensureDirs, launch, newPage, gotoApp, upload, runTool, readPdf,
  stampsOnPage, normalizeLabel, screenshot, summarizeLog,
} from './lib.mjs';

const FIXTURE = path.join(CORPUS, 'twelve-pages.pdf');
const ALL = Array.from({ length: 12 }, (_, i) => i + 1);
const results = [];

const norm = (s) => s.replace(/\s+/g, ' ').trim();

function stampPages(pdf, label) {
  return pdf.pages.map((p, i) => (stampsOnPage(p, label).length ? i + 1 : 0)).filter(Boolean);
}

function expectPages(actual, expected) {
  const a = [...new Set(actual)].sort((x, y) => x - y);
  const e = [...new Set(expected)].sort((x, y) => x - y);
  return JSON.stringify(a) === JSON.stringify(e) ? null : `pages ${JSON.stringify(a)} != expected ${JSON.stringify(e)}`;
}

async function headerGroup(page) { return page.getByRole('region', { name: 'Header', exact: true }); }
async function footerGroup(page) { return page.getByRole('region', { name: 'Footer', exact: true }); }

async function openStyle(group) {
  const details = group.locator('.stamp-format');
  if (!(await details.evaluate((el) => el.open))) await details.locator('summary').click();
  return details;
}

async function runCase(browser, spec) {
  const { context, page } = await newPage(browser);
  const record = { id: spec.id, issues: [] };
  try {
    await gotoApp(page);
    const preview = await upload(page, FIXTURE);
    if (!preview.ok) throw new Error(`fixture refused: ${preview.error}`);
    record.pageCount = preview.pageCount;
    await spec.setup(page);
    const run = await runTool(page);
    if (spec.expectError) {
      record.errorText = run.ok ? '(unexpected download)' : run.error;
      if (run.ok) record.issues.push('expected an error but the tool produced a download');
      const numbers = page.getByLabel('Page numbers', { exact: true });
      record.ariaInvalid = await numbers.getAttribute('aria-invalid').catch(() => null);
      if (record.ariaInvalid !== 'true') record.issues.push('custom page field not marked aria-invalid');
      if (spec.errorIncludes && !String(record.errorText).includes(spec.errorIncludes)) {
        record.issues.push(`error "${record.errorText}" missing "${spec.errorIncludes}"`);
      }
    } else {
      if (!run.ok) {
        record.issues.push(`run failed: ${run.error}`);
      } else {
        record.meta = run.meta;
        record.name = run.name;
        let pdf;
        try {
          pdf = await readPdf(run.bytes);
        } catch (error) {
          record.issues.push(`download cannot be re-opened: ${error}`);
          throw error;
        }
        record.outputPages = pdf.numPages;
        if (pdf.numPages !== preview.pageCount) record.issues.push(`page count ${pdf.numPages} != input ${preview.pageCount}`);
        if (spec.expect) {
          const extra = await spec.expect({ page, pdf, record, run });
          for (const issue of extra ?? []) record.issues.push(issue);
        }
      }
    }
  } catch (error) {
    record.harnessError = String(error);
    record.screenshot = await screenshot(page, `controls-${spec.id}`).catch(() => '');
  }
  record.log = summarizeLog(page.__log);
  if (record.log.consoleErrors.length || record.log.pageErrors.length) {
    record.issues.push(`console: ${JSON.stringify(record.log)}`);
  }
  console.log(JSON.stringify({ id: record.id, issues: record.issues }));
  results.push(record);
  await context.close();
}

// ---------- case helpers ----------

function basic({ label, footerLabel, expected, headerExpected }) {
  return async ({ pdf }) => {
    const issues = [];
    const pages = stampPages(pdf, label);
    const msg = expectPages(pages, expected);
    if (msg) issues.push(`header "${label}": ${msg}`);
    if (footerLabel !== undefined) {
      const fp = stampPages(pdf, footerLabel);
      const fm = expectPages(fp, expected);
      if (fm) issues.push(`footer "${footerLabel}": ${fm}`);
    }
    if (headerExpected !== undefined) {
      const hp = pdf.pages.flatMap((p, i) => (stampsOnPage(p, 'DOC').length ? [i + 1] : []));
      const hm = expectPages(hp, headerExpected);
      if (hm) issues.push(`DOC fallback: ${hm}`);
    }
    return issues;
  };
}

function alignment({ label, part, expected }) {
  return async ({ pdf }) => {
    const issues = [];
    pdf.pages.forEach((pageData, index) => {
      const pageNo = index + 1;
      const selected = expected === 'all' || expected.includes(pageNo);
      const stamps = stampsOnPage(pageData, label);
      if (!selected) return;
      if (!stamps.length) { issues.push(`page ${pageNo}: stamp missing`); return; }
      const s = stamps[0];
      const inset = 48;
      const wanted = part === 'left' ? inset : part === 'right' ? pageData.width - inset - s.width : (pageData.width - s.width) / 2;
      if (Math.abs(s.x - wanted) > 1) issues.push(`page ${pageNo}: x=${s.x.toFixed(1)} expected ${wanted.toFixed(1)} (${part})`);
    });
    return issues;
  };
}

function styled({ label, size, color, bold, margin, part }) {
  return async ({ pdf }) => {
    const issues = [];
    pdf.pages.forEach((pageData, index) => {
      const stamps = stampsOnPage(pageData, label);
      if (!stamps.length) { issues.push(`page ${index + 1}: stamp missing`); return; }
      const s = stamps[0];
      if (size && Math.abs(s.size - size) > 0.2) issues.push(`page ${index + 1}: size ${s.size} != ${size}`);
      if (color && !pageData.fillColors.includes(color)) issues.push(`page ${index + 1}: fill ${JSON.stringify(pageData.fillColors)} missing ${color}`);
      const expectedY = part === 'header'
        ? pageData.height - (margin === 'close' ? 12 : margin === 'generous' ? 36 : 28)
        : margin === 'close' ? 12 : margin === 'generous' ? 36 : 28;
      if (margin && Math.abs(s.y - expectedY) > 0.5) issues.push(`page ${index + 1}: y ${s.y} != ${expectedY} (${margin})`);
    });
    return issues;
  };
}

const browser = await launch();
await ensureDirs();
try {
  // 1. Default header on every page.
  await runCase(browser, { id: 'default-all', setup: async () => {}, expect: basic({ label: 'CONFIDENTIAL', expected: ALL }) });

  // 2. Footer only.
  await runCase(browser, {
    id: 'footer-only',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill('');
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Archive copy');
    },
    expect: basic({ label: 'Archive copy', expected: ALL }),
  });

  // 3. Both labels empty -> DOC header.
  await runCase(browser, {
    id: 'both-empty-doc',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill('');
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('');
    },
    expect: basic({ label: 'DOC', expected: ALL }),
  });

  // 4. Whitespace-only header with no footer.
  await runCase(browser, {
    id: 'spaces-only-header',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill('   ');
    },
    expect: async ({ pdf }) => {
      const docPages = stampPages(pdf, 'DOC');
      const anyText = pdf.pages.flatMap((p, i) => p.items.filter((it) => norm(it.text) === '').map(() => i + 1));
      return docPages.length ? [`DOC fallback used (${docPages})`] : [];
    },
  });

  // 5-10. Alignment, header and footer.
  for (const part of ['header', 'footer']) {
    for (const align of ['left', 'center', 'right']) {
      await runCase(browser, {
        id: `${part}-align-${align}`,
        setup: async (page) => {
          if (part === 'footer') await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Footer label');
          await page.getByRole('radiogroup', { name: `${part === 'header' ? 'Header' : 'Footer'} alignment` })
            .getByRole('radio', { name: align === 'left' ? 'Left' : align === 'center' ? 'Center' : 'Right' }).check();
        },
        expect: alignment({ label: part === 'header' ? 'CONFIDENTIAL' : 'Footer label', part: align, expected: 'all' }),
      });
    }
  }

  // 11-13. Font size.
  for (const [size, pt] of [['small', 8], ['medium', 10], ['large', 12]]) {
    await runCase(browser, {
      id: `header-size-${size}`,
      setup: async (page) => {
        await page.getByRole('textbox', { name: 'Header', exact: true }).fill('Hi');
        const group = await headerGroup(page);
        await openStyle(group);
        await group.getByLabel('Font size').selectOption(size);
      },
      expect: styled({ label: 'Hi', size: pt, part: 'header' }),
    });
  }

  // 14-18. Palette colors + custom.
  for (const [label, hex] of [['Black', '#000000'], ['Gray', '#4d4d4d'], ['Blue', '#1746ae'], ['Red', '#a31b26'], ['Green', '#126a45']]) {
    await runCase(browser, {
      id: `header-color-${label.toLowerCase()}`,
      setup: async (page) => {
        const group = await headerGroup(page);
        await openStyle(group);
        await group.getByLabel('Text color', { exact: true }).selectOption({ label });
      },
      expect: styled({ label: 'CONFIDENTIAL', color: hex, part: 'header' }),
    });
  }
  await runCase(browser, {
    id: 'header-color-custom',
    setup: async (page) => {
      const group = await headerGroup(page);
      await openStyle(group);
      await group.getByLabel('Text color', { exact: true }).selectOption('custom');
      await group.getByLabel('Custom color', { exact: true }).fill('#3366cc');
    },
    expect: async (ctx) => {
      const issues = [];
      const group = await headerGroup(ctx.page);
      if (!(await group.getByText('#3366cc').isVisible())) issues.push('custom hex label not shown');
      issues.push(...(await styled({ label: 'CONFIDENTIAL', color: '#3366cc', part: 'header' })(ctx) ?? []));
      return issues;
    },
  });

  // 19. Bold vs regular font.
  await runCase(browser, {
    id: 'header-bold',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Regular footer');
      const group = await headerGroup(page);
      await openStyle(group);
      await group.getByLabel('Bold text').check();
    },
    expect: async ({ pdf }) => {
      const issues = [];
      pdf.pages.forEach((p, i) => {
        const h = stampsOnPage(p, 'CONFIDENTIAL')[0];
        const f = stampsOnPage(p, 'Regular footer')[0];
        if (!h || !f) { issues.push(`page ${i + 1}: missing stamp`); return; }
        if (h.fontName === f.fontName) issues.push(`page ${i + 1}: bold header shares font ${h.fontName} with regular footer`);
      });
      return issues;
    },
  });

  // 20-22. Margin presets on header and footer.
  for (const margin of ['close', 'standard', 'generous']) {
    await runCase(browser, {
      id: `margin-${margin}-both`,
      setup: async (page) => {
        await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Foot');
        const h = await headerGroup(page);
        await openStyle(h);
        await h.getByLabel('Distance from edge').selectOption(margin);
        const f = await footerGroup(page);
        await openStyle(f);
        await f.getByLabel('Distance from edge').selectOption(margin);
      },
      expect: async (ctx) => [
        ...(await styled({ label: 'CONFIDENTIAL', margin, part: 'header' })(ctx) ?? []),
        ...(await styled({ label: 'Foot', margin, part: 'footer' })(ctx) ?? []),
      ],
    });
  }

  // 23-27. Apply to.
  const scopes = [
    ['all', ALL],
    ['first', [1]],
    ['last', [12]],
    ['odd', [1, 3, 5, 7, 9, 11]],
    ['even', [2, 4, 6, 8, 10, 12]],
  ];
  for (const [scope, expected] of scopes) {
    await runCase(browser, {
      id: `scope-${scope}`,
      setup: async (page) => {
        await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Foot');
        await page.getByLabel('Apply to').selectOption(scope);
      },
      expect: async (ctx) => [
        ...(await basic({ label: 'CONFIDENTIAL', expected })(ctx) ?? []),
        ...(await basic({ label: 'Foot', expected })(ctx) ?? []),
      ],
    });
  }
  await runCase(browser, {
    id: 'scope-custom-1-3-5',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Foot');
      await page.getByLabel('Apply to').selectOption('custom');
      await page.getByLabel('Page numbers', { exact: true }).fill('1, 3-5');
    },
    expect: async (ctx) => [
      ...(await basic({ label: 'CONFIDENTIAL', expected: [1, 3, 4, 5] })(ctx) ?? []),
      ...(await basic({ label: 'Foot', expected: [1, 3, 4, 5] })(ctx) ?? []),
    ],
  });
  await runCase(browser, {
    id: 'scope-custom-duplicates',
    setup: async (page) => {
      await page.getByLabel('Apply to').selectOption('custom');
      await page.getByLabel('Page numbers', { exact: true }).fill('3, 1, 3');
    },
    expect: basic({ label: 'CONFIDENTIAL', expected: [1, 3] }),
  });

  // 28-31. Invalid custom lists.
  for (const value of ['5-2', '0', '999', 'abc']) {
    await runCase(browser, {
      id: `scope-invalid-${value.replace(/\W+/g, '_')}`,
      expectError: true,
      errorIncludes: '1 to 12',
      setup: async (page) => {
        await page.getByLabel('Apply to').selectOption('custom');
        await page.getByLabel('Page numbers', { exact: true }).fill(value);
      },
    });
  }

  // 32. 64-character label.
  const longLabel = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-abcdefghijklmnopqrstuvwxyz!';
  await runCase(browser, {
    id: 'label-64-chars',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill(longLabel);
    },
    expect: async ({ pdf }) => {
      const issues = [];
      if (longLabel.length !== 64) issues.push('test label is not 64 chars');
      pdf.pages.forEach((p, i) => {
        const s = stampsOnPage(p, longLabel)[0];
        if (!s) { issues.push(`page ${i + 1}: 64-char stamp missing`); return; }
        if (s.x < -0.5 || s.x + s.width > p.width + 0.5) issues.push(`page ${i + 1}: overflows horizontally x=${s.x} w=${s.width} pw=${p.width}`);
        if (s.y < 0 || s.y + s.height > p.height) issues.push(`page ${i + 1}: overflows vertically y=${s.y} ph=${p.height}`);
      });
      return issues;
    },
  });

  // 33. Unicode label.
  const unicode = 'Café ✓ 日本語';
  await runCase(browser, {
    id: 'label-unicode',
    setup: async (page) => {
      await page.getByRole('textbox', { name: 'Header', exact: true }).fill(unicode);
      const hint = page.locator('[data-stamp-sanitize]').first();
      if (!(await hint.isVisible())) throw new Error('sanitize hint not visible for unicode input');
    },
    expect: async ({ pdf }) => {
      const wanted = norm(normalizeLabel(unicode));
      const pages = pdf.pages.map((p, i) => (p.items.some((it) => norm(it.text) === wanted) ? i + 1 : 0)).filter(Boolean);
      return expectPages(pages, ALL) ? [`sanitized stamp "${wanted}" on ${JSON.stringify(pages)}`] : [];
    },
  });

  // 34. Header maxlength enforcement.
  await runCase(browser, {
    id: 'label-maxlength',
    setup: async (page) => {
      const input = page.getByRole('textbox', { name: 'Header', exact: true });
      await input.fill('x'.repeat(80));
    },
    expect: async ({ page }) => {
      const value = await page.getByRole('textbox', { name: 'Header', exact: true }).inputValue();
      return value.length === 64 ? [] : [`input length ${value.length} != 64`];
    },
  });
} finally {
  await browser.close();
  await writeFile(path.join(ROOT, 'controls-results.json'), JSON.stringify(results, null, 2));
  const failing = results.filter((r) => r.issues?.length || r.harnessError);
  console.log(`\n${results.length} cases, ${failing.length} failing`);
}
