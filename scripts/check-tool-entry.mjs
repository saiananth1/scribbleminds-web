// Run against a local production build with NODE_ENV=test. Test real transitions,
// including the 12 server-rendered routes that a dist/client glob would miss.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium, webkit, devices } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4361';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Use a local test server');
const mobile = process.argv.includes('--mobile');
const landingOnly = process.argv.includes('--landing-only');
const browser = await (mobile ? webkit : chromium).launch();
const context = await browser.newContext({
  ...(mobile ? devices['iPhone 13'] : devices['Desktop Chrome']),
  ...(landingOnly && mobile ? { viewport: { width: 320, height: 740 } } : {}),
  baseURL,
  serviceWorkers: 'block',
});
context.setDefaultTimeout(10000);
const launchOnly = new Set([
  'browser-info',
  'key-pair-generator',
  'keyboard-tester',
  'screen-recorder',
  'screenshot-studio',
  'ssh-key-generator',
  'stopwatch',
  'voice-recorder',
  'webcam-photo',
  'webcam-recorder',
  'world-clock',
]);

// A short silent WAV and a locally recorded canvas frame exercise real file selection.
const wav = Buffer.alloc(8044);
wav.write('RIFF');
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
const audio = { name: 'sample.wav', mimeType: 'audio/wav', buffer: wav };
let video;
async function recordCanvas(page) {
  const { bytes, mimeType } = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 100;
    const stream = canvas.captureStream(15);
    const mimeType = MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    for (let i = 0; i < 6; i++) {
      canvas.getContext('2d').fillRect(i * 10, 10, 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    return { bytes: [...new Uint8Array(await new Blob(chunks).arrayBuffer())], mimeType };
  });
  assert.ok(bytes.length);
  return { name: 'sample.' + mimeType.split('/')[1], mimeType, buffer: Buffer.from(bytes) };
}

const pdf = await PDFDocument.create();
pdf.addPage([300, 400]).drawText('Entry test');
pdf.addPage([300, 400]);
pdf.getForm().createTextField('Name').addToPage(pdf.getPage(0), { x: 15, y: 20, width: 100, height: 22 });
const samplePdf = { name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
const images = {
  avif: 'rgba.avif',
  bmp: 'red-and-transparent.bmp',
  cr2: 'canon-eos-20d.cr2',
  dng: 'bayer.dng',
  gif: 'rgba.gif',
  heic: 'still.heic',
  ico: 'red-and-transparent.ico',
  jpg: 'rgb.jpg',
  png: 'scene.png',
  psd: 'layers.psd',
  svg: 'local.svg',
  tga: 'red-and-transparent.tga',
  tiff: 'rgba.tiff',
  webp: 'rgba.webp',
};
const office = {
  word: 'meeting.docx',
  odt: 'notes.odt',
  powerpoint: 'deck.pptx',
  excel: 'budget.xlsx',
  odp: 'slides.odp',
  ods: 'ledger.ods',
  rtf: 'memo.rtf',
  zip: 'mixed.zip',
};
function fixture(slug, accept) {
  const format = slug.split('-to-')[0];
  if (/audio|video|mp4|mp3/.test(accept)) return /video|mp4/.test(accept) ? video : audio;
  if (slug === 'pdf-viewer') assert.match(accept, /pdf/);
  if (slug === 'unlock-pdf') return 'tests/fixtures/protected.pdf';
  if (slug === 'merge-pdf') return [samplePdf, { ...samplePdf, name: 'second.pdf' }];
  if (['images-to-pdf', 'scan-to-pdf'].includes(slug)) return 'tests/fixtures/image-tools/rgb.jpg';
  if (slug in office || format in office || accept.startsWith('.zip'))
    return 'tests/fixtures/office/' + (office[format] ?? office.zip);
  if (format in images || accept.includes('image/') || accept.startsWith('.png'))
    return 'tests/fixtures/image-tools/' + (images[format] ?? images.png);
  if (accept.includes('pdf')) return samplePdf;
  if (accept.includes('svg')) return 'tests/fixtures/image-tools/local.svg';
  if (format === 'html')
    return { name: 'input.html', mimeType: 'text/html', buffer: Buffer.from('<p>Hello</p>') };
  if (format === 'csv')
    return { name: 'input.csv', mimeType: 'text/csv', buffer: Buffer.from('id,name\n1,Test') };
  return { name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('Entry check') };
}

const report = [];
const work =
  '.wb-output-panel, [data-studio-body], .studio-stage, .studio-actions, .pdf-controls, .converter-workspace, [data-wb-secondary], [data-wb-clear], [data-wb-actions], [data-results]';
const landing = '.utility-heading, .tool-marketing-stack, .site-footer';

// Mixed entry pages must support both paste and file selection independently.
async function checkAlternateFile(page, href, slug) {
  await page.goto(href, { waitUntil: 'domcontentloaded' });
  const picker = page.locator('[data-wb-import], [data-wb-file]').first();
  const importsText = await picker.evaluate((el) => el.hasAttribute('data-wb-import'));
  const content = slug.startsWith('json')
    ? '[{"name":"Sample"}]'
    : slug.startsWith('tsv')
      ? 'id\tname\n1\tSample'
      : slug.startsWith('csv')
        ? 'id,name\n1,Sample'
        : 'Example input';
  const file =
    slug === 'svg-optimizer'
      ? 'tests/fixtures/image-tools/local.svg'
      : { name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(content) };
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('label.wb-import-label').click(),
  ]);
  await chooser.setFiles(file);
  await page.waitForSelector('body.tool-workspace-active .wb-output-panel');
  if (importsText) {
    await page.waitForFunction(
      (expected) => document.querySelector('textarea[data-wb-field]').value === expected,
      content,
    );
  } else {
    assert.equal(await picker.evaluate((el) => el.files.length), 1);
  }
  await page.locator('[data-app-reset]').click();
  await page.waitForSelector('body.tool-workspace-active.app-empty');
  assert.equal(await picker.evaluate((el) => el.files.length), 0);
}

async function check(page, { slug, href }, row) {
  assert.equal((await page.goto(href, { waitUntil: 'domcontentloaded' })).status(), 200);
  const inspect = () =>
    page.evaluate(
      ({ work }) => {
        const visible = (el) => !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
        const extra = [...document.querySelectorAll(work)].filter(visible);
        const root = document.querySelector('.utility');
        const controls = [
          ...root.querySelectorAll('input, textarea, button, select, video, canvas, iframe, output'),
        ].filter(visible);
        const unexpected = controls.filter(
          (el) =>
            !el.matches(
              '[data-wb-primary] input, [data-wb-primary] textarea, [data-wb-primary] select, [data-wb-run], [data-entry-for], [data-studio-launch], [data-choose], [data-use-camera], .studio-drop input[type=file]',
            ),
        );
        const fields = controls.filter((el) => el.matches('input:not([type=file]), textarea, select'));
        const container = root.getBoundingClientRect();
        const heading = root.querySelector('.utility-heading')?.getBoundingClientRect();
        const intro = root.querySelector('.tool-marketing-stack .sub-lead')?.getBoundingClientRect();
        const panels = [...root.querySelectorAll('.tool-hero-drop, .wb-input-panel, .studio label.studio-drop')]
          .filter(visible).map(el => el.getBoundingClientRect());
        const fullWidth = panels.every(box =>
          Math.abs(box.left - container.left) <= 2 && Math.abs(box.right - container.right) <= 2);
        return {
          layout: {
            fullWidth,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            startsAfterHeading: panels[0]?.top >= heading?.bottom - 1,
            guidanceBelow: intro?.top >= panels.at(-1)?.bottom - 1,
            height: Math.round(panels[0]?.height || 0),
          },
          problems: [...extra, ...unexpected].map((el) => el.outerHTML.slice(0, 90)),
          fields: fields.map((el) => el.name || el.dataset.entryFor),
          file: root.querySelector('input[type=file]')?.accept,
          studio: !!root.querySelector('[data-studio-launch]'),
          wb: root.querySelector('.wb-shell')?.dataset.wbHero,
          entry: controls.map((el) =>
            el.type === 'file' ? 'file' : el.name || el.dataset.entryFor || el.innerText.trim(),
          ),
          premature: !!root.querySelector(
            '[data-preview][srcdoc], [data-wb-output] :is(pre,table,img), [data-wb-actions] a, [data-studio-body] article[data-preview] > *',
          ),
        };
      },
      { work },
    );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const info = await inspect();
  row.controls = info.entry;
  row.layout = info.layout;
  assert.ok(info.layout.fullWidth && info.layout.overflow <= 1 && info.layout.startsAfterHeading && info.layout.guidanceBelow &&
    info.layout.height >= (mobile ? 260 : 320), 'Input layout: ' + JSON.stringify(info.layout));
  assert.equal(await page.locator('[data-wb-sample], .tool-example, [href^="/examples/"], [src^="/examples/"]').count(), 0, 'Demo on landing');
  assert.ok(await page.locator('.utility-heading').isVisible(), 'Missing landing heading');
  assert.ok(info.entry.length && !info.problems.length && !info.premature, JSON.stringify(info.problems));
  assert.ok(!(await page.locator('body.tool-workspace-active').count()), 'Started in workspace');
  assert.equal(await page.locator('.trust-list').count(), 0, 'Reassurance checklist on landing');
  if (landingOnly) return;
  if (info.fields.length) {
    row.kind = info.studio ? 'studio-input' : 'field';
    const values = await page.evaluate(() => {
      const fields = [
        ...document.querySelectorAll('[data-wb-primary] [data-wb-field], [data-entry-for]:not([type=file])'),
      ];
      return fields.map((field) => {
        if (field.type === 'select-one') field.selectedIndex = field.options.length - 1;
        else
          field.value =
            {
              color: '#886644',
              date: '2020-03-01',
              'datetime-local': '2030-05-01T12:00',
              number: field.min || '3',
              url: 'https://example.org/',
            }[field.type] ?? 'Entry check';
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        return field.value;
      });
    });
    // Wait past the workbench's live-input debounce.
    await page.waitForTimeout(270);
    const after = await inspect();
    assert.ok(
      !after.premature && !after.problems.length && !(await page.locator('body.tool-workspace-active').count()),
      'Editing triggered work on landing',
    );
    await page.locator('[data-wb-run], [data-studio-launch]').click();
    for (const [i, name] of info.fields.entries()) {
      const target = page.locator(
        info.studio ? `[data-studio-body] [data-${name}]` : `[data-wb-field][name="${name}"]`,
      );
      assert.equal(await target.inputValue(), values[i], 'Dropped input ' + name);
    }
  } else if (info.wb === 'launch' || (info.studio && info.file === undefined)) {
    row.kind = 'launch';
    assert.ok(launchOnly.has(slug), 'Missing primary input');
    await page.locator('[data-wb-run], [data-studio-launch]').click();
  } else {
    row.kind = 'file';
    const trigger = page
      .locator('.utility :is([data-choose], .wb-drop-choose, .studio-drop, [data-entry-for="file"]):visible')
      .first();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
    const accept = (await chooser.element().getAttribute('accept')) ?? '';
    const selection = fixture(slug, accept);
    await chooser.setFiles(selection);
    // Let PDF.js finish starting before Reset and the next navigation.
    // Otherwise WebKit can cancel the worker fetch during teardown.
    if (selection === samplePdf && (await page.locator('[data-generic-preview]').count())) {
      await page.locator('[data-generic-preview] .preview-page canvas').last().waitFor();
    }
  }
  await page.waitForSelector('body.tool-workspace-active:not(.app-empty) [data-app-reset]');
  await page
    .locator(
      '.utility :is(.wb-output-panel, [data-studio-body], .studio-stage, .pdf-controls, .converter-workspace):visible',
    )
    .first()
    .waitFor();
  const visible = (selector) => page.locator(`:is(${selector}):visible`).count();
  assert.equal(await visible(landing), 0, 'Landing content visible during work');
  await page.locator('[data-app-reset]').click();
  await page.waitForSelector('body.tool-workspace-active.app-empty');
  assert.equal(await visible(landing + ', ' + work), 0, 'Reset exposed landing or workspace controls');
  assert.ok(
    await visible('[data-wb-primary], [data-wb-run], [data-studio-launch], .studio-drop, [data-choose]'),
    'Reset missing entry',
  );
  if (row.kind === 'field' && info.file !== undefined) {
    await checkAlternateFile(page, href, slug);
    row.alternateFile = true;
  }
  assert.equal((await page.goto('/app/' + slug + '/', { waitUntil: 'domcontentloaded' })).status(), 200);
  await page.waitForSelector('body.app-shell.tool-workspace-active');
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.equal(await visible(landing), 0, 'Marketing in direct app');
  assert.equal(await page.locator('[data-wb-sample]').count(), 0, 'Sample control in app');
  assert.ok(await visible('.wb-output-panel, [data-studio-body], .studio-drop, [data-choose]'), 'Empty app page');
}

try {
  const index = await context.newPage();
  await index.goto('/');
  const catalog = JSON.parse(await index.locator('#catalog-search-index').textContent());
  assert.equal(new Set(catalog.map((t) => t.slug)).size, catalog.length);
  assert.ok(catalog.length >= 612);
  const queue = catalog.filter((t) => !process.env.ONLY || process.env.ONLY.split(',').includes(t.slug));
  assert.ok(queue.length);
  if (!landingOnly && queue.some((t) => t.href.startsWith('/media-tools/'))) video = await recordCanvas(index);
  await Promise.all(
    Array.from({ length: mobile ? 4 : 5 }, async () => {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('request', (request) => {
        if (
          /^https?:/.test(request.url()) &&
          (request.method() !== 'GET' || new URL(request.url()).origin !== new URL(baseURL).origin)
        ) {
          errors.push(request.method() + ' ' + new URL(request.url()).pathname);
        }
      });
      while (queue.length) {
        const item = queue.shift();
        const row = { slug: item.slug, href: item.href };
        try {
          await check(page, item, row);
        } catch (error) {
          errors.push(error.message.slice(0, 370));
        }
        if (errors.length) {
          row.errors = errors.splice(0);
          console.error(row.slug, row.errors.join(' '));
        }
        report.push(row);
        if (!(report.length % 100)) console.log(report.length + ' checked');
      }
    }),
  );
} finally {
  await browser.close();
  if (process.env.REPORT)
    await writeFile(
      process.env.REPORT,
      JSON.stringify(
        report.sort((a, b) => a.slug.localeCompare(b.slug)),
        null,
        2,
      ) + '\n',
    );
  if (landingOnly) console.log('Landing layout only, no app transitions');
  const failed = report.filter((row) => row.errors).length;
  console.log(`${report.length} checked, ${failed} failed`);
  if (failed) process.exitCode = 1;
}
