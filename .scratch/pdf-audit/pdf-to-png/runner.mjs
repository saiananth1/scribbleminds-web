import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import {
  base, corpus, darkCentroid, downloadFrom, errorText, hasOverflow, launch, openPage,
  outDir, pickPdf, pngInfo, readZipEntries, resultLinks, waitForOutcome, waitForWorkspace,
} from './lib.mjs';

const MAX_SIDE = 4000;
const MAX_PIXELS = 16_000_000;
const SCALE = 2;

export function expectedPageSizes(filePath) {
  const bytes = readFileSync(filePath);
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }).then((doc) => doc.getPages().map((p) => {
    const { width, height } = p.getSize();
    const angle = ((p.getRotation().angle % 360) + 360) % 360;
    const sideways = angle === 90 || angle === 270;
    const w = sideways ? height : width;
    const h = sideways ? width : height;
    const scale = Math.min(SCALE, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    return [Math.floor(w * scale), Math.floor(h * scale)];
  }));
}

function pngSize(data) {
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

function selectedPageNumbers(raw) {
  const numbers = [];
  const seen = new Set();
  for (const part of raw.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    if (!match) return undefined;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    for (let page = first; page <= last; page += 1) {
      if (!seen.has(page)) { seen.add(page); numbers.push(page); }
    }
  }
  return numbers;
}

/**
 * @param {{file: string, name?: string, pages?: string, expectedPages?: number, checkOrientation?: boolean, zip?: boolean}} options
 */
export async function runFixture(browser, options) {
  const filePath = options.filePath ? resolve(options.filePath) : resolve(corpus, options.file);
  const name = options.name ?? filePath.split('/').pop().replace(/\.pdf$/, '');
  const { context, page, logs } = await openPage(browser);
  const record = { file: options.file, pages: options.pages ?? '', ok: true, problems: [], logs, outputs: [] };
  try {
    await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
    await pickPdf(page, filePath);
    await waitForWorkspace(page);
    const pagesField = page.getByLabel('Pages to export');
    if (options.pages !== undefined) await pagesField.fill(options.pages);
    await page.getByRole('button', { name: 'Convert to PNG' }).click();
    await waitForOutcome(page);
    const error = await errorText(page);
    if (error) {
      record.ok = false;
      record.error = error;
      record.problems.push(`unexpected error: ${error}`);
      await page.screenshot({ path: resolve(outDir, `${name}-error.png`) });
      return record;
    }
    const links = await resultLinks(page);
    const count = await links.count();
    record.outputCount = count;
    const expectedSizes = await expectedPageSizes(filePath);
    const expectedPages = options.expectedPages ?? (options.pages ? (selectedPageNumbers(options.pages) ?? []).length : expectedSizes.length);
    if (expectedPages !== undefined && count !== expectedPages) {
      record.ok = false;
      record.problems.push(`result count ${count} != expected page count ${expectedPages}`);
    }
    const names = await links.evaluateAll((els) => els.map((el) => el.getAttribute('download')));
    record.names = names;
    const zipVisible = await page.locator('[data-results] .result-zip:not([hidden]) button').count();
    record.zipVisible = zipVisible > 0;

    // Download the whole bundle for multi-page output, or the single file.
    let bundleEntries;
    if (count > 1) {
      if (!record.zipVisible) record.problems.push('ZIP download button missing for multi-page output');
      else {
        const zip = await downloadFrom(page, page.getByRole('button', { name: /Download all/i }));
        record.zipName = zip.name;
        bundleEntries = readZipEntries(zip.bytes);
        if (bundleEntries.length !== count) {
          record.ok = false;
          record.problems.push(`ZIP entry count ${bundleEntries.length} != result count ${count}`);
        }
      }
    } else if (record.zipVisible) {
      record.problems.push('ZIP download button shown for a single-page output');
    }

    for (let index = 0; index < count; index += 1) {
      const link = links.nth(index);
      // Chromium caps automatic downloads per page (~10), so only click a
      // couple of links; the rest are read from their blob URLs in-page.
      let linked;
      if (index === 0 || (index === count - 1 && count > 2)) {
        linked = await downloadFrom(page, link);
      } else {
        const bytes = await link.evaluate(async (el) => {
          const response = await fetch(el.href);
          return [...new Uint8Array(await response.arrayBuffer())];
        });
        linked = { name: names[index], bytes: Buffer.from(bytes) };
      }
      const info = await pngInfo(linked.bytes);
      const expected = options.pages
        ? expectedSizes[(selectedPageNumbers(options.pages) ?? [])[index] - 1]
        : expectedSizes[index];
      const entry = { name: linked.name, width: info.width, height: info.height, bytes: linked.bytes.length };
      record.outputs.push(entry);
      const pageNumber = Number((names[index].match(/-page-(\d+)\.png$/) ?? [])[1]);
      if (!pageNumber) record.problems.push(`unexpected output name ${names[index]}`);
      if (linked.name !== names[index]) record.problems.push(`downloaded ${linked.name} != link name ${names[index]}`);
      if (expected && (info.width !== expected[0] || info.height !== expected[1])) {
        record.ok = false;
        record.problems.push(`page ${index + 1}: ${info.width}x${info.height} != expected ${expected[0]}x${expected[1]}`);
      }
      if (bundleEntries) {
        const bundled = bundleEntries[index];
        if (!bundled) record.problems.push(`ZIP missing entry ${index}`);
        else {
          if (bundled.name !== names[index]) record.problems.push(`ZIP entry ${index} name ${bundled.name} != link name ${names[index]}`);
          if (!bundled.data.equals(linked.bytes)) record.problems.push(`ZIP entry ${index} bytes differ from individual download`);
        }
      }
      if (options.checkOrientation && pageNumber) {
        const centroid = await darkCentroid(linked.bytes);
        entry.centroid = centroid;
        const angle = ((pageNumber - 1) * 90) % 360;
        // Marker sits near the TOP-LEFT of the unrotated page; a viewer rotates
        // the page clockwise, so it should land top / right / bottom / left.
        const tol = 0.15;
        const zones = {
          0: (c) => c.y <= tol + 0.1 && c.x <= 0.5,
          90: (c) => c.x >= 1 - tol - 0.1 && c.y <= 0.5,
          180: (c) => c.y >= 1 - tol - 0.1 && c.x >= 0.5,
          270: (c) => c.x <= tol + 0.1 && c.y >= 0.5,
        };
        if (!zones[angle](centroid)) {
          record.ok = false;
          record.problems.push(`page ${pageNumber} marker at ${centroid.x.toFixed(2)},${centroid.y.toFixed(2)} — expected a ${angle}°-rotated position (not upright)`);
        }
      }
    }

    // ZIP entries: magic + dimensions for every entry.
    if (bundleEntries) {
      for (const [index, entry] of bundleEntries.entries()) {
        const info = await pngInfo(entry.data);
        const expected = options.pages
          ? expectedSizes[(selectedPageNumbers(options.pages) ?? [])[index] - 1]
          : expectedSizes[index];
        if (expected && (info.width !== expected[0] || info.height !== expected[1])) {
          record.ok = false;
          record.problems.push(`ZIP ${entry.name}: ${info.width}x${info.height} != expected ${expected[0]}x${expected[1]}`);
        }
      }
    }

    const overflow = await hasOverflow(page);
    if (overflow.overflow) record.problems.push(`horizontal overflow ${overflow.scrollWidth} > ${overflow.innerWidth}`);
    await page.screenshot({ path: resolve(outDir, `${name}-results.png`), fullPage: false });
  } catch (cause) {
    record.ok = false;
    record.problems.push(`harness/exception: ${cause.message}`);
    await page.screenshot({ path: resolve(outDir, `${name}-failure.png`) }).catch(() => {});
  } finally {
    await context.close();
  }
  return record;
}

export async function runInvalid(browser, file, name) {
  const { context, page, logs } = await openPage(browser);
  const record = { file, ok: true, problems: [], logs };
  try {
    await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
    await pickPdf(page, resolve(corpus, file));
    await page.waitForTimeout(2500);
    const groupError = (await page.locator('[data-group-error]').first().innerText()).trim();
    const workspaceOpen = await page.locator('[data-generic-workspace]:not([hidden])').count();
    record.groupError = groupError;
    record.workspaceOpen = Boolean(workspaceOpen);
    if (workspaceOpen) {
      await page.getByRole('button', { name: 'Convert to PNG' }).click();
      await waitForOutcome(page, 60000);
      record.convertError = (await errorText(page)).trim();
    }
    record.summary = groupError || record.convertError || '(no error shown)';
    await page.screenshot({ path: resolve(outDir, `invalid-${name}.png`) });
  } catch (cause) {
    record.ok = false;
    record.problems.push(`harness/exception: ${cause.message}`);
  } finally {
    await context.close();
  }
  return record;
}
