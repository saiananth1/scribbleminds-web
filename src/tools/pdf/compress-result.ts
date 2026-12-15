import { toolIconPath } from '../tool-icon';
import { fileSize, type Locale } from '../../i18n';
import { canShareResult, openShareResult } from '../../sharing/share-client';
import { ToolError, type ToolResult } from '../types';
import { deltaPercent, fileStem } from '../result-summary';
import { createZipArchive, zipFilename } from '../zip';
import { continueHref, compressContinuePrimary, compressContinueTargets } from '../continue-links';
import { pdfLimits } from './limits';

/**
 * Ticket 02 result screen for compress-pdf: a Done card with measured
 * before/after sizes and a proportional bar, a split Download button, an
 * Export As menu limited to conversions our engines can truly produce
 * (page-image JPG/PNG, ZIP for multi-page), and a share/print/delete icon
 * row. Word, Excel, PowerPoint and PDF/A entries are absent until those
 * converters ship. Original Scribbleminds copy throughout.
 */

export interface CompressResultDeps {
  form: HTMLFormElement;
  locale: Locale;
  downloadLabel: string;
  shareLabel: string;
  isApp: boolean;
  status: HTMLElement;
  urls: Set<string>;
  isBusy: () => boolean;
  clearSummary: () => void;
  clearStaleResult: () => void;
  invokeStartOver: () => void;
  reportError: (message: string) => void;
}

function menuItem(label: string, action: () => void, close: () => void) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'compress-menu-item';
  item.setAttribute('role', 'menuitem');
  item.textContent = label;
  item.addEventListener('click', () => {
    close();
    action();
  });
  return item;
}

/** Split-button/menu behaviour shared by Download and Export As. */
function wireMenu(trigger: HTMLButtonElement, menu: HTMLElement) {
  const items = () => [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  const close = (refocus = false) => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (refocus) trigger.focus();
  };
  const open = () => {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    items()[0]?.focus();
  };
  trigger.addEventListener('click', () => {
    if (menu.hidden) {
      document.querySelectorAll<HTMLElement>('[data-compress-menu-open]').forEach((other) => {
        if (other !== menu) {
          other.hidden = true;
          other.removeAttribute('data-compress-menu-open');
        }
      });
      document.querySelectorAll<HTMLButtonElement>('[data-compress-trigger-open]').forEach((other) => {
        if (other !== trigger) {
          other.setAttribute('aria-expanded', 'false');
          other.removeAttribute('data-compress-trigger-open');
        }
      });
      menu.setAttribute('data-compress-menu-open', '');
      trigger.setAttribute('data-compress-trigger-open', '');
      open();
    } else {
      menu.removeAttribute('data-compress-menu-open');
      trigger.removeAttribute('data-compress-trigger-open');
      close();
    }
  });
  trigger.addEventListener('keydown', (event) => {
    if ((event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') && menu.hidden) {
      event.preventDefault();
      trigger.click();
    }
  });
  menu.addEventListener('keydown', (event) => {
    const list = items();
    const current = list.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      menu.removeAttribute('data-compress-menu-open');
      trigger.removeAttribute('data-compress-trigger-open');
      close(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      list[(current + 1 + list.length) % list.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      list[(current - 1 + list.length) % list.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      list[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      list[list.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      menu.removeAttribute('data-compress-menu-open');
      trigger.removeAttribute('data-compress-trigger-open');
      close();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node) && event.target !== trigger && !trigger.contains(event.target as Node)) {
      menu.removeAttribute('data-compress-menu-open');
      trigger.removeAttribute('data-compress-trigger-open');
      close();
    }
  });
  return { close };
}

/**
 * Ticket 03 "Or continue in" list: glyph tile + tool name + chevron per row.
 * The first five tools show up front; "Show more" appends every other
 * implemented PDF tool and "Show less" collapses back. Links navigate to
 * the corresponding tool page with no file-byte carry-over, reusing the
 * shared continueHref helper. Unimplemented competitor rows are omitted.
 */
function renderCompressContinue(host: HTMLElement, isApp: boolean): void {
  const nav = document.createElement('nav');
  nav.className = 'compress-continue';
  nav.setAttribute('data-compress-continue', '');
  nav.setAttribute('aria-label', 'Or continue in');
  const heading = document.createElement('p');
  heading.className = 'compress-continue-heading';
  heading.textContent = 'Or continue in';
  const list = document.createElement('ul');
  list.className = 'compress-continue-list';
  const buildRow = (target: { slug: string; label: string; category: 'pdf' | 'image' }) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = continueHref(target, isApp);
    link.setAttribute('aria-label', `Continue in ${target.label}`);
    const glyph = document.createElement('span');
    glyph.className = 'compress-continue-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    const icon = document.createElement('img');
    icon.src = toolIconPath(target.slug);
    icon.width = 28;
    icon.height = 28;
    icon.alt = '';
    icon.setAttribute('aria-hidden', 'true');
    icon.loading = 'lazy';
    icon.decoding = 'async';
    glyph.append(icon);
    const name = document.createElement('span');
    name.className = 'compress-continue-name';
    name.textContent = target.label;
    const chevron = document.createElement('span');
    chevron.className = 'compress-continue-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '›';
    link.append(glyph, name, chevron);
    item.append(link);
    return item;
  };
  for (const target of compressContinuePrimary) list.append(buildRow(target));
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'button secondary compress-continue-toggle';
  toggle.textContent = 'Show more';
  toggle.setAttribute('aria-expanded', 'false');
  let expanded = false;
  toggle.addEventListener('click', () => {
    expanded = !expanded;
    if (expanded) {
      for (const target of compressContinueTargets.slice(compressContinuePrimary.length)) {
        list.append(buildRow(target));
      }
      toggle.textContent = 'Show less';
      toggle.setAttribute('aria-expanded', 'true');
    } else {
      [...list.children].slice(compressContinuePrimary.length).forEach((child) => child.remove());
      toggle.textContent = 'Show more';
      toggle.setAttribute('aria-expanded', 'false');
    }
  });
  nav.append(heading, list, toggle);
  host.append(nav);
}

/**
 * Standard single-file result screen for all BrowserWorkflow tools.
 * Mirrors the Compress PDF layout (Done card, split Download, Export As,
 * Share/Print/Delete, Or-continue-in) without compress-specific estimate,
 * savings bar, or retry copy. Keeps accessible download names stable so
 * existing `Download PDF <filename>` assertions keep passing.
 */
export function renderStandardResult(
  host: HTMLElement,
  deps: CompressResultDeps,
  input: { name: string; size: number } | undefined,
  output: ToolResult,
): void {
  const { blob, filename } = output;
  const row = document.createElement('li');
  row.setAttribute('data-compress-result', '');
  row.setAttribute('data-standard-result', '');

  const done = document.createElement('div');
  done.setAttribute('data-compress-done', '');
  done.className = 'compress-done';
  const doneLine = document.createElement('p');
  doneLine.className = 'compress-done-line';
  const check = document.createElement('span');
  check.setAttribute('aria-hidden', 'true');
  check.textContent = '✓';
  doneLine.append(check, ' Done');
  const nameLine = document.createElement('p');
  nameLine.className = 'compress-filename';
  nameLine.textContent = filename;
  const card = document.createElement('div');
  card.className = 'compress-card';
  const sizes = document.createElement('p');
  sizes.className = 'compress-sizes';
  const label = document.createElement('span');
  label.className = 'compress-label';
  label.textContent = 'Finished';
  const measured = document.createElement('strong');
  measured.textContent = fileSize(blob.size, deps.locale);
  if (input) {
    const struck = document.createElement('s');
    struck.textContent = fileSize(input.size, deps.locale);
    struck.setAttribute('aria-label', `Original size ${fileSize(input.size, deps.locale)}`);
    sizes.append(label, ' ', measured, ' ', struck);
  } else {
    sizes.append(label, ' ', measured);
  }
  card.append(sizes);
  if (output.note) {
    const note = document.createElement('p');
    note.className = 'result-note';
    note.textContent = output.note;
    card.append(note);
  }
  if (output.notice) {
    const callout = document.createElement('p');
    callout.className = 'result-notice';
    callout.textContent = output.notice;
    card.append(callout);
  }
  done.append(doneLine, nameLine, card);
  row.append(done);

  const downloadUrl = URL.createObjectURL(blob);
  deps.urls.add(downloadUrl);

  const split = document.createElement('div');
  split.className = 'compress-split';
  split.setAttribute('data-compress-download-split', '');
  const primary = document.createElement('a');
  primary.className = 'button';
  primary.href = downloadUrl;
  primary.download = filename;
  primary.textContent = deps.downloadLabel;
  primary.setAttribute('aria-label', `${deps.downloadLabel} ${filename}`);
  const chevron = document.createElement('button');
  chevron.type = 'button';
  chevron.className = 'button compress-chevron';
  chevron.setAttribute('aria-label', `Download options for ${filename}`);
  chevron.setAttribute('aria-haspopup', 'menu');
  chevron.setAttribute('aria-expanded', 'false');
  const chevronGlyph = document.createElement('span');
  chevronGlyph.setAttribute('aria-hidden', 'true');
  chevronGlyph.textContent = '▾';
  chevron.append(chevronGlyph);
  const downloadMenu = document.createElement('div');
  downloadMenu.className = 'compress-menu';
  downloadMenu.setAttribute('data-compress-download-menu', '');
  downloadMenu.setAttribute('role', 'menu');
  downloadMenu.setAttribute('aria-label', `Download options for ${filename}`);
  downloadMenu.hidden = true;
  const downloadClose = wireMenu(chevron, downloadMenu);
  const isPdf = blob.type === 'application/pdf' || filename.toLowerCase().endsWith('.pdf');
  downloadMenu.append(
    menuItem(deps.downloadLabel, () => primary.click(), () => downloadClose.close()),
    ...(canShareResult(output)
      ? [menuItem(`${deps.shareLabel}…`, () => openShareResult(output), () => downloadClose.close())]
      : []),
    ...(isPdf ? [menuItem(`Print (up to ${pdfLimits.printPages} pages)`, () => void printOutput(), () => downloadClose.close())] : []),
  );
  split.append(primary, chevron, downloadMenu);
  row.append(split);

  if (isPdf) {
    const exportWrap = document.createElement('div');
    exportWrap.className = 'compress-export';
    const exportTrigger = document.createElement('button');
    exportTrigger.type = 'button';
    exportTrigger.className = 'button secondary';
    exportTrigger.textContent = 'Export As';
    exportTrigger.setAttribute('aria-haspopup', 'menu');
    exportTrigger.setAttribute('aria-expanded', 'false');
    const exportMenu = document.createElement('div');
    exportMenu.className = 'compress-menu';
    exportMenu.setAttribute('data-compress-export-menu', '');
    exportMenu.setAttribute('role', 'menu');
    exportMenu.setAttribute('aria-label', `Export ${filename} as another format`);
    exportMenu.hidden = true;
    const exportClose = wireMenu(exportTrigger, exportMenu);
    exportMenu.append(
      menuItem('Image (.jpg)', () => void exportOutput('jpg'), () => exportClose.close()),
      menuItem('Image (.png)', () => void exportOutput('png'), () => exportClose.close()),
    );
    exportWrap.append(exportTrigger, exportMenu);
    row.append(exportWrap);
  }

  const icons = document.createElement('div');
  icons.className = 'compress-icons';
  icons.setAttribute('data-compress-icons', '');
  if (canShareResult(output)) {
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'button secondary';
    share.textContent = 'Share';
    share.setAttribute('aria-label', `Share result ${filename}`);
    share.addEventListener('click', () => openShareResult(output));
    icons.append(share);
  }
  if (isPdf) {
    const print = document.createElement('button');
    print.type = 'button';
    print.className = 'button secondary';
    print.textContent = 'Print';
    print.setAttribute('aria-label', `Print result ${filename}`);
    print.addEventListener('click', () => void printOutput());
    icons.append(print);
  }
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button secondary';
  remove.textContent = 'Delete';
  remove.setAttribute('aria-label', 'Delete result');
  remove.addEventListener('click', () => deps.invokeStartOver());
  icons.append(remove);
  row.append(icons);

  // Same follow-up pattern as Compress PDF: glyph tiles + Show more/less.
  // Navigates without carrying file bytes, matching the rest of the app.
  renderCompressContinue(row, deps.isApp);

  async function printOutput() {
    if (deps.isBusy()) return;
    deps.status.textContent = 'Preparing print preview…';
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const document_ = await openLocalPdf(new File([blob], filename, { type: 'application/pdf' }));
      try {
        const { printPdf } = await import('./print-pdf');
        const controller = new AbortController();
        await printPdf(document_, controller.signal, (text) => { deps.status.textContent = text; });
      } finally {
        await document_.close().catch(() => {});
      }
      deps.status.textContent = 'Print dialog requested. Use your browser’s print options to continue.';
    } catch (error) {
      deps.reportError(error instanceof ToolError ? error.message : 'The file could not be printed. Try downloading it instead.');
      deps.status.textContent = '';
    }
  }

  let exporting = false;
  async function exportOutput(format: 'jpg' | 'png') {
    if (deps.isBusy() || exporting) return;
    exporting = true;
    const label = format.toUpperCase();
    deps.status.textContent = `Preparing ${label} export…`;
    const release: Array<() => void> = [];
    try {
      const { exportPages } = await import('./export-pages');
      const source = new File([blob], filename, { type: 'application/pdf' });
      const artifacts = await exportPages(
        { files: { pdf: [source] }, fields: {}, messages: {}, signal: new AbortController().signal, onDispose: (fn) => release.push(fn) },
        format,
      );
      if (artifacts.length === 1) {
        const [single] = artifacts;
        const url = URL.createObjectURL(single.blob);
        deps.urls.add(url);
        const link = document.createElement('a');
        link.href = url;
        link.download = single.filename;
        document.body.append(link);
        link.click();
        link.remove();
        deps.status.textContent = `Exported 1 ${label} image.`;
        return;
      }
      const entries = [];
      for (const { blob: pageBlob, filename: pageName } of artifacts) {
        entries.push({ filename: pageName, data: new Uint8Array(await pageBlob.arrayBuffer()) });
      }
      const archive = createZipArchive(entries);
      const url = URL.createObjectURL(archive);
      deps.urls.add(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipFilename(fileStem(input?.name ?? filename), `${format}-pages`);
      document.body.append(link);
      link.click();
      link.remove();
      deps.status.textContent = `Exported ${artifacts.length} ${label} images as a ZIP file.`;
    } catch (error) {
      const message = error instanceof ToolError && /30 pages/.test(error.message)
        ? 'This PDF has more than 30 pages. Export As supports up to 30 pages.'
        : error instanceof ToolError
          ? error.message
          : 'The pages could not be exported. Try downloading the PDF instead.';
      deps.reportError(message);
      deps.status.textContent = '';
    } finally {
      for (const dispose of release) {
        try { dispose(); } catch { /* ignore cleanup failures */ }
      }
      exporting = false;
    }
  }

  host.append(row);
}

export function renderCompressResult(
  host: HTMLElement,
  deps: CompressResultDeps,
  input: { name: string; size: number },
  output: ToolResult,
): void {
  const { blob, filename } = output;
  const row = document.createElement('li');
  row.setAttribute('data-compress-result', '');

  const signed = deltaPercent(input.size, blob.size);
  const ratio = input.size > 0 ? blob.size / input.size : 1;
  const fill = Math.min(100, Math.max(2, Math.round(ratio * 100)));
  const saving = input.size > 0 ? ((input.size - blob.size) / input.size) * 100 : 0;

  const done = document.createElement('div');
  done.setAttribute('data-compress-done', '');
  done.className = 'compress-done';
  const doneLine = document.createElement('p');
  doneLine.className = 'compress-done-line';
  const check = document.createElement('span');
  check.setAttribute('aria-hidden', 'true');
  check.textContent = '✓';
  doneLine.append(check, ' Done');
  const nameLine = document.createElement('p');
  nameLine.className = 'compress-filename';
  nameLine.textContent = filename;
  const card = document.createElement('div');
  card.className = 'compress-card';
  const sizes = document.createElement('p');
  sizes.className = 'compress-sizes';
  const label = document.createElement('span');
  label.className = 'compress-label';
  label.textContent = 'Compressed';
  const measured = document.createElement('strong');
  measured.textContent = fileSize(blob.size, deps.locale);
  const struck = document.createElement('s');
  struck.textContent = fileSize(input.size, deps.locale);
  struck.setAttribute('aria-label', `Original size ${fileSize(input.size, deps.locale)}`);
  const delta = document.createElement('span');
  delta.className = 'compress-delta';
  delta.textContent = `(${signed})`;
  sizes.append(label, ' ', measured, ' ', struck, ' ', delta);
  const bar = document.createElement('div');
  bar.className = 'compress-bar';
  bar.setAttribute('data-compress-bar', '');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `Compressed file is ${Math.round(ratio * 100)}% of the original size (${signed}).`);
  const barFill = document.createElement('span');
  barFill.style.width = `${fill}%`;
  bar.append(barFill);
  card.append(sizes, bar);

  if (saving < 5) {
    const guidance = document.createElement('p');
    guidance.className = 'compress-guidance';
    guidance.setAttribute('data-compress-guidance', '');
    const level = deps.form.querySelector<HTMLInputElement>('input[name="level"]:checked')?.value ?? 'basic';
    const stronger = level === 'basic'
      ? 'Try Moderate or Strong for a smaller file.'
      : level === 'moderate'
        ? 'Try Strong for the smallest file.'
        : 'Strong is already the smallest option.';
    guidance.append(
      saving < 0
        ? `Already compact — this file grew slightly with ${level} cleanup. ${stronger} `
        : `Already compact — ${level} cleanup saved little. ${stronger} `,
    );
    const trim = document.createElement('a');
    trim.href = deps.isApp ? '/app/delete-pdf-pages/' : '/pdf-tools/delete-pdf-pages/';
    trim.textContent = 'Delete PDF Pages';
    guidance.append('Or remove unneeded pages with ', trim, '.');
    card.append(guidance);
  }

  const retryLine = document.createElement('p');
  retryLine.className = 'compress-retry-line';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'compress-retry';
  retry.textContent = 'Not what you need? Try another compress option';
  retry.addEventListener('click', () => {
    if (deps.isBusy()) return;
    deps.clearSummary();
    deps.clearStaleResult();
    const checked = deps.form.querySelector<HTMLInputElement>('input[name="level"]:checked');
    checked?.scrollIntoView({ block: 'nearest' });
    checked?.focus();
    deps.form.dispatchEvent(new Event('compress-retry'));
    deps.status.textContent = 'Choose a compression strength and run again.';
  });
  retryLine.append(retry);
  card.append(retryLine);
  done.append(doneLine, nameLine, card);
  row.append(done);

  const downloadUrl = URL.createObjectURL(blob);
  deps.urls.add(downloadUrl);

  const split = document.createElement('div');
  split.className = 'compress-split';
  split.setAttribute('data-compress-download-split', '');
  const primary = document.createElement('a');
  primary.className = 'button';
  primary.href = downloadUrl;
  primary.download = filename;
  primary.textContent = deps.downloadLabel;
  primary.setAttribute('aria-label', `${deps.downloadLabel} ${filename}`);
  const chevron = document.createElement('button');
  chevron.type = 'button';
  chevron.className = 'button compress-chevron';
  chevron.setAttribute('aria-label', `Download options for ${filename}`);
  chevron.setAttribute('aria-haspopup', 'menu');
  chevron.setAttribute('aria-expanded', 'false');
  const chevronGlyph = document.createElement('span');
  chevronGlyph.setAttribute('aria-hidden', 'true');
  chevronGlyph.textContent = '▾';
  chevron.append(chevronGlyph);
  const downloadMenu = document.createElement('div');
  downloadMenu.className = 'compress-menu';
  downloadMenu.setAttribute('data-compress-download-menu', '');
  downloadMenu.setAttribute('role', 'menu');
  downloadMenu.setAttribute('aria-label', `Download options for ${filename}`);
  downloadMenu.hidden = true;
  const downloadClose = wireMenu(chevron, downloadMenu);
  downloadMenu.append(
    menuItem(deps.downloadLabel, () => primary.click(), () => downloadClose.close()),
    ...(canShareResult(output)
      ? [menuItem(`${deps.shareLabel}…`, () => openShareResult(output), () => downloadClose.close())]
      : []),
    menuItem(`Print (up to ${pdfLimits.printPages} pages)`, () => void printOutput(), () => downloadClose.close()),
  );
  split.append(primary, chevron, downloadMenu);
  row.append(split);

  const exportWrap = document.createElement('div');
  exportWrap.className = 'compress-export';
  const exportTrigger = document.createElement('button');
  exportTrigger.type = 'button';
  exportTrigger.className = 'button secondary';
  exportTrigger.textContent = 'Export As';
  exportTrigger.setAttribute('aria-haspopup', 'menu');
  exportTrigger.setAttribute('aria-expanded', 'false');
  const exportMenu = document.createElement('div');
  exportMenu.className = 'compress-menu';
  exportMenu.setAttribute('data-compress-export-menu', '');
  exportMenu.setAttribute('role', 'menu');
  exportMenu.setAttribute('aria-label', `Export ${filename} as another format`);
  exportMenu.hidden = true;
  const exportClose = wireMenu(exportTrigger, exportMenu);
  // Only conversions our engines can truly produce: page images via the
  // existing PDF-to-image rendering. Office and PDF/A stay absent.
  exportMenu.append(
    menuItem('Image (.jpg)', () => void exportOutput('jpg'), () => exportClose.close()),
    menuItem('Image (.png)', () => void exportOutput('png'), () => exportClose.close()),
  );
  exportWrap.append(exportTrigger, exportMenu);
  row.append(exportWrap);

  const icons = document.createElement('div');
  icons.className = 'compress-icons';
  icons.setAttribute('data-compress-icons', '');
  if (canShareResult(output)) {
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'button secondary';
    share.textContent = 'Share';
    share.setAttribute('aria-label', `Share result ${filename}`);
    share.addEventListener('click', () => openShareResult(output));
    icons.append(share);
  }
  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'button secondary';
  print.textContent = 'Print';
  print.setAttribute('aria-label', `Print result ${filename}`);
  print.addEventListener('click', () => void printOutput());
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button secondary';
  remove.textContent = 'Delete';
  remove.setAttribute('aria-label', 'Delete result');
  remove.addEventListener('click', () => deps.invokeStartOver());
  icons.append(print, remove);
  row.append(icons);

  renderCompressContinue(row, deps.isApp);

  async function printOutput() {
    if (deps.isBusy()) return;
    deps.status.textContent = 'Preparing print preview…';
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const document_ = await openLocalPdf(new File([blob], filename, { type: 'application/pdf' }));
      try {
        const { printPdf } = await import('./print-pdf');
        const controller = new AbortController();
        await printPdf(document_, controller.signal, (text) => { deps.status.textContent = text; });
      } finally {
        await document_.close().catch(() => {});
      }
      deps.status.textContent = 'Print dialog requested. Use your browser’s print options to continue.';
    } catch (error) {
      deps.reportError(error instanceof ToolError ? error.message : 'The file could not be printed. Try downloading it instead.');
      deps.status.textContent = '';
    }
  }

  let exporting = false;
  async function exportOutput(format: 'jpg' | 'png') {
    if (deps.isBusy() || exporting) return;
    exporting = true;
    exportTrigger.disabled = true;
    const label = format.toUpperCase();
    deps.status.textContent = `Preparing ${label} export…`;
    const controller = new AbortController();
    const release: Array<() => void> = [];
    try {
      const { exportPages } = await import('./export-pages');
      const source = new File([blob], filename, { type: 'application/pdf' });
      const artifacts = await exportPages(
        { files: { pdf: [source] }, fields: {}, messages: {}, signal: controller.signal, onDispose: (fn) => release.push(fn) },
        format,
      );
      if (artifacts.length === 1) {
        const [single] = artifacts;
        const url = URL.createObjectURL(single.blob);
        deps.urls.add(url);
        const link = document.createElement('a');
        link.href = url;
        link.download = single.filename;
        document.body.append(link);
        link.click();
        link.remove();
        deps.status.textContent = `Exported 1 ${label} image.`;
        return;
      }
      const entries = [];
      for (const { blob: pageBlob, filename: pageName } of artifacts) {
        entries.push({ filename: pageName, data: new Uint8Array(await pageBlob.arrayBuffer()) });
      }
      const archive = createZipArchive(entries);
      const url = URL.createObjectURL(archive);
      deps.urls.add(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipFilename(fileStem(input.name), `${format}-pages`);
      document.body.append(link);
      link.click();
      link.remove();
      deps.status.textContent = `Exported ${artifacts.length} ${label} images as a ZIP file.`;
    } catch (error) {
      const message = error instanceof ToolError && /30 pages/.test(error.message)
        ? 'This PDF has more than 30 pages. Export As supports up to 30 pages.'
        : error instanceof ToolError
          ? error.message
          : 'The pages could not be exported. Try downloading the PDF instead.';
      deps.reportError(message);
      deps.status.textContent = '';
    } finally {
      for (const dispose of release) {
        try { dispose(); } catch { /* ignore cleanup failures */ }
      }
      exporting = false;
      exportTrigger.disabled = false;
    }
  }

  host.append(row);
}
