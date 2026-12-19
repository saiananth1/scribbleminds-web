import { toolIconPath } from '../tool-icon';
import { fileSize, type Locale } from '../../i18n';
import { ToolError, type ToolResult } from '../types';
import { deltaPercent, fileStem } from '../result-summary';
import { createZipArchive, zipFilename } from '../zip';
import { continueHref, compressContinuePrimary, compressContinueTargets, type ContinueTarget } from '../continue-links';
import { pdfLimits } from './limits';

/**
 * Ticket 02 result screen for compress-pdf: a Done card with measured
 * before/after sizes and a proportional bar, a split Download button, an
 * Export As menu limited to conversions our engines can truly produce
 * (page-image JPG/PNG, ZIP for multi-page), and a print/delete icon
 * row. Word, Excel, PowerPoint and PDF/A entries are absent until those
 * converters ship. Original Scribbleminds copy throughout.
 */

export interface CompressResultDeps {
  form: HTMLFormElement;
  locale: Locale;
  downloadLabel: string;
  isApp: boolean;
  status: HTMLElement;
  urls: Set<string>;
  isBusy: () => boolean;
  clearSummary: () => void;
  clearStaleResult: () => void;
  invokeStartOver: () => void;
  reportError: (message: string) => void;
}

function createActionIcon(kind: 'print' | 'delete'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (kind === 'print') {
    for (const d of [
      'M6 9V3h12v6',
      'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2',
    ]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', '6');
    rect.setAttribute('y', '14');
    rect.setAttribute('width', '12');
    rect.setAttribute('height', '7');
    rect.setAttribute('rx', '1');
    svg.append(rect);
  } else {
    for (const d of [
      'M3 6h18',
      'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
      'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
      'M10 11v6M14 11v6',
    ]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
  }
  return svg;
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

export interface CompressContinueOptions {
  /** Existing <nav> element to populate instead of creating a new one. */
  nav?: HTMLElement;
  /** Primary targets shown before "Show more". Defaults to compressContinuePrimary. */
  primary?: readonly ContinueTarget[];
  /** Extra targets revealed by "Show more". Defaults to remaining compressContinueTargets. */
  more?: readonly ContinueTarget[];
  /** Tool slug to omit so a result never links back to the tool that produced it. */
  exclude?: string;
}

/**
 * Ticket 03 "Or continue in" list: glyph tile + tool name + chevron per row.
 * The first five tools show up front; "Show more" appends every other
 * implemented PDF tool and "Show less" collapses back. Links navigate to
 * the corresponding tool page with no file-byte carry-over, reusing the
 * shared continueHref helper. Unimplemented competitor rows are omitted.
 */
export function renderCompressContinue(
  host: HTMLElement,
  isApp: boolean,
  options: CompressContinueOptions = {},
): void {
  const keep = (list: readonly ContinueTarget[]) => options.exclude ? list.filter((target) => target.slug !== options.exclude) : list;
  const primary = keep(options.primary ?? compressContinuePrimary);
  const more = keep(options.more ?? compressContinueTargets.slice(compressContinuePrimary.length));
  const nav = options.nav ?? document.createElement('nav');
  if (options.nav) {
    nav.replaceChildren();
    nav.classList.add('compress-continue');
  } else {
    nav.className = 'compress-continue';
    nav.setAttribute('data-compress-continue', '');
    nav.setAttribute('aria-label', 'Or continue in');
  }
  const heading = document.createElement('p');
  heading.className = 'compress-continue-heading';
  heading.textContent = 'Or continue in';
  const list = document.createElement('ul');
  list.className = 'compress-continue-list';
  const buildRow = (target: ContinueTarget) => {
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
  for (const target of primary) list.append(buildRow(target));
  nav.append(heading, list);
  if (more.length) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'button secondary compress-continue-toggle';
    toggle.textContent = 'Show more';
    toggle.setAttribute('aria-expanded', 'false');
    let expanded = false;
    toggle.addEventListener('click', () => {
      expanded = !expanded;
      if (expanded) {
        for (const target of more) {
          list.append(buildRow(target));
        }
        toggle.textContent = 'Show less';
        toggle.setAttribute('aria-expanded', 'true');
      } else {
        [...list.children].slice(primary.length).forEach((child) => child.remove());
        toggle.textContent = 'Show more';
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    nav.append(toggle);
  }
  if (!options.nav) host.append(nav);
}

/**
 * Standard single-file result screen for all BrowserWorkflow tools.
 * Mirrors the Compress PDF layout (Done card, split Download, Export As,
 * Print/Delete, Or-continue-in) without compress-specific estimate,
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
  const card = document.createElement('div');
  card.className = 'compress-card';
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
  if (card.childElementCount) {
    done.append(card);
    row.append(done);
  }

  const downloadUrl = URL.createObjectURL(blob);
  deps.urls.add(downloadUrl);

  const split = document.createElement('div');
  split.className = 'compress-split';
  split.setAttribute('data-compress-download-split', '');
  const primary = document.createElement('a');
  primary.className = 'button';
  primary.href = downloadUrl;
  primary.title = filename;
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
    ...(isPdf ? [menuItem(`Print (up to ${pdfLimits.printPages} pages)`, () => void printOutput(), () => downloadClose.close())] : []),
  );
  split.append(primary, chevron, downloadMenu);
  row.append(split);

  const secondaryRow = document.createElement('div');
  secondaryRow.className = 'compress-secondary-row';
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
    secondaryRow.append(exportWrap);
  }

  const icons = document.createElement('div');
  icons.className = 'compress-icons';
  icons.setAttribute('data-compress-icons', '');
  if (isPdf) {
    const print = document.createElement('button');
    print.type = 'button';
    print.className = 'button secondary compress-icon-btn';
    print.title = 'Print';
    print.setAttribute('aria-label', `Print result ${filename}`);
    print.append(createActionIcon('print'));
    print.addEventListener('click', () => void printOutput());
    icons.append(print);
  }
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button secondary compress-icon-btn';
  remove.title = 'Delete';
  remove.setAttribute('aria-label', 'Delete result');
  remove.append(createActionIcon('delete'));
  remove.addEventListener('click', () => deps.invokeStartOver());
  icons.append(remove);
  secondaryRow.append(icons);
  row.append(secondaryRow);

  // Same follow-up pattern as Compress PDF: glyph tiles + Show more/less.
  // Navigates without carrying file bytes, matching the rest of the app.
  renderCompressContinue(row, deps.isApp, { exclude: 'compress-pdf' });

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
  const card = document.createElement('div');
  card.className = 'compress-card';
  if (blob.size < input.size) {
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
  } else {
    const ready = deps.form.querySelector<HTMLElement>('[data-pdf-ready]');
    if (ready) {
      ready.querySelector('.wb-stamp-title')!.textContent = 'Already optimized';
      ready.querySelector('[data-output-size]')!.textContent = `Original PDF · ${fileSize(input.size, deps.locale)}`;
    }
  }

  const retryLine = document.createElement('div');
  retryLine.className = 'compress-retry-line';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'compress-retry';
  retry.textContent = 'Try another level';
  retry.addEventListener('click', () => {
    if (deps.isBusy()) return;
    deps.clearSummary();
    deps.clearStaleResult();
    const checked = deps.form.querySelector<HTMLInputElement>('input[name="level"]:checked');
    checked?.scrollIntoView({ block: 'nearest' });
    checked?.focus();
    deps.form.dispatchEvent(new Event('compress-retry'));
    deps.status.textContent = '';
  });
  retryLine.append(retry);
  if (saving < 5) {
    const trim = document.createElement('a');
    trim.setAttribute('data-compress-guidance', '');
    trim.href = deps.isApp ? '/app/delete-pdf-pages/' : '/pdf-tools/delete-pdf-pages/';
    trim.textContent = 'Delete PDF Pages';
    retryLine.append(trim);
  }
  card.append(retryLine);
  done.append(card);
  row.append(done);

  const downloadUrl = URL.createObjectURL(blob);
  deps.urls.add(downloadUrl);

  const split = document.createElement('div');
  split.className = 'compress-split';
  split.setAttribute('data-compress-download-split', '');
  const primary = document.createElement('a');
  primary.className = 'button';
  primary.href = downloadUrl;
  primary.title = filename;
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
    menuItem(`Print (up to ${pdfLimits.printPages} pages)`, () => void printOutput(), () => downloadClose.close()),
  );
  split.append(primary, chevron, downloadMenu);
  row.append(split);

  const secondaryRow = document.createElement('div');
  secondaryRow.className = 'compress-secondary-row';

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

  const icons = document.createElement('div');
  icons.className = 'compress-icons';
  icons.setAttribute('data-compress-icons', '');
  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'button secondary compress-icon-btn';
  print.title = 'Print';
  print.setAttribute('aria-label', `Print result ${filename}`);
  print.append(createActionIcon('print'));
  print.addEventListener('click', () => void printOutput());
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button secondary compress-icon-btn';
  remove.title = 'Delete';
  remove.setAttribute('aria-label', 'Delete result');
  remove.append(createActionIcon('delete'));
  remove.addEventListener('click', () => deps.invokeStartOver());
  icons.append(print, remove);
  secondaryRow.append(exportWrap, icons);
  row.append(secondaryRow);

  renderCompressContinue(row, deps.isApp, { exclude: 'compress-pdf' });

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
