/**
 * Live previews for PDF stamps.
 *
 * The tools share the browser workspace preview (PDF.js page
 * canvases). This module layers a lightweight, absolutely-positioned
 * overlay over each rendered preview page so guests see placement before
 * running the tool. Overlays are decorative (`aria-hidden`); the form
 * controls remain the source of truth. All processing stays browser-local.
 */

import { headerFooterSettings, headerFooterPositions, headerFooterStampLayout, marginPresets, stampLayout } from './page-layout';
import { textLayer, addLine } from './preview-text';

function pageFrames(form: HTMLFormElement): HTMLElement[] {
  return [...form.querySelectorAll<HTMLElement>('[data-generic-preview] .preview-paper')];
}

function pageCount(form: HTMLFormElement): number {
  const pages = form.querySelector<HTMLElement>('[data-generic-preview] .preview-pages');
  return Number(pages?.dataset.pageCount) || pageFrames(form).length;
}

function readStart(form: HTMLFormElement): number {
  const input = form.querySelector<HTMLInputElement>('input[name="start"]');
  const value = input && input.value !== '' ? Number(input.value) : 1;
  return Number.isInteger(value) && value >= 1 && value <= 999999 ? value : 1;
}

function readPosition(form: HTMLFormElement): string {
  const checked = form.querySelector<HTMLInputElement>('input[name="position"]:checked');
  return checked && /^(top|bottom)-(left|center|right)$/.test(checked.value) ? checked.value : 'bottom-center';
}

function readMargin(form: HTMLFormElement): string {
  const select = form.querySelector<HTMLSelectElement>('select[name="margin"]');
  return select && select.value in marginPresets ? select.value : 'standard';
}

function readWatermark(form: HTMLFormElement): string {
  return form.querySelector<HTMLInputElement>('input[name="text"]')?.value.trim() ?? '';
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function paintStamp(paper: HTMLElement, text: string, position?: string, margin?: string) {
  const width = Number(paper.dataset.width);
  const height = Number(paper.dataset.height);
  const existing = paper.querySelector('svg');
  if (!text) {
    existing?.remove();
    return;
  }
  // Pages arrive one at a time. Leave already painted sheets alone as the document loads.
  if (existing && existing.textContent === text && existing.dataset.position === position &&
    existing.dataset.margin === margin) return;
  const { x, y, angle, size, length } = stampLayout({ width, height }, text, position, margin);
  const svg = existing ?? textLayer({ width, height });
  svg.setAttribute('aria-hidden', 'true');
  svg.replaceChildren();
  const label = addLine(svg, text, 0, 0, size, length);
  label.setAttribute('transform', `translate(${x} ${height - y}) rotate(${-angle})`);
  if (position) {
    svg.dataset.position = position;
    svg.dataset.margin = margin;
    label.setAttribute('data-number-preview', '');
    label.setAttribute('fill', '#000');
  } else {
    svg.setAttribute('data-watermark-preview', '');
    label.setAttribute('fill', '#3d4754');
    label.style.opacity = 'var(--watermark-opacity)';
  }
  if (!existing) paper.append(svg);
}

function paintNumberPreview(form: HTMLFormElement) {
  const live = form.querySelector<HTMLElement>('[data-number-live]');
  const start = readStart(form);
  const position = readPosition(form);
  const margin = readMargin(form);
  const frames = pageFrames(form);
  frames.forEach((frame, index) => paintStamp(frame, String(start + index), position, margin));
  if (live) setText(live, frames.length ? `Previewing page 1 of ${pageCount(form)}, number ${start}` : '');
}

function paintWatermarkPreview(form: HTMLFormElement) {
  const text = readWatermark(form);
  for (const frame of pageFrames(form)) paintStamp(frame, text);
}

function paintHeaderFooter(
  paper: HTMLElement,
  settings: ReturnType<typeof headerFooterSettings>,
) {
  const pageSize = { width: Number(paper.dataset.width), height: Number(paper.dataset.height) };
  // Keep editing visible while a custom list is incomplete. Export still rejects pageError.
  const selected = Boolean(settings.pageError) || settings.includesPage(Number(paper.dataset.pageNumber));
  for (const position of headerFooterPositions) {
    const { text, placement, margin, stampSize, color, bold } = settings[position];
    const attribute = `data-${position}-stamp-preview`;
    const existing = paper.querySelector<SVGSVGElement>(`[${attribute}]`);
    if (!selected || !text) {
      existing?.remove();
      continue;
    }
    if (existing?.textContent === text && existing.dataset.placement === placement
      && existing.dataset.margin === margin && existing.dataset.stampSize === stampSize
      && existing.dataset.color === color && existing.dataset.bold === String(bold)) continue;
    const svg = existing ?? textLayer(pageSize);
    const { x, y, size, length } = headerFooterStampLayout(pageSize, text, placement, margin, stampSize, bold);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute(attribute, '');
    svg.dataset.placement = placement;
    svg.dataset.margin = margin;
    svg.dataset.stampSize = stampSize;
    svg.dataset.color = color;
    svg.dataset.bold = String(bold);
    svg.replaceChildren();
    const label = addLine(svg, text, x, pageSize.height - y, size, length);
    label.setAttribute('fill', color);
    label.setAttribute('font-weight', bold ? '700' : '400');
    if (!existing) paper.append(svg);
  }
}

export function attachHeaderFooterPreview(
  stage: HTMLElement,
  form: HTMLFormElement,
  collectValues: () => Record<string, unknown>,
) {
  const hint = form.querySelector<HTMLElement>('[data-page-preview-hint]');
  const current = () => {
    const total = Number(stage.querySelector<HTMLElement>('.preview-pages')?.dataset.pageCount ?? 0);
    const settings = headerFooterSettings(collectValues(), total);
    if (hint) hint.hidden = !settings.pageError;
    return settings;
  };
  const repaint = () => {
    const settings = current();
    for (const paper of stage.querySelectorAll<HTMLElement>('.preview-paper')) paintHeaderFooter(paper, settings);
  };
  form.addEventListener('input', repaint);
  form.addEventListener('change', repaint);

  // File replacement and zoom create fresh page canvases, one sheet at a time.
  new MutationObserver(records => {
    const settings = current();
    for (const { target, addedNodes } of records) {
      if (!(target instanceof Element) || !target.matches('.preview-pages')) continue;
      for (const node of addedNodes) {
        const paper = node instanceof Element ? node.querySelector<HTMLElement>('.preview-paper') : null;
        if (paper) paintHeaderFooter(paper, settings);
      }
    }
  }).observe(stage, { childList: true, subtree: true });
  repaint();
}

function currentCounterId(form: HTMLFormElement): string {
  const counter = form.querySelector<HTMLElement>('[data-stamp-counter]');
  if (counter && !counter.id) counter.id = `stamp-counter-${form.dataset.slug ?? 'tool'}`;
  return counter?.id ?? '';
}

function syncWatermarkMeta(form: HTMLFormElement) {
  const counter = form.querySelector<HTMLElement>('[data-stamp-counter]');
  const input = form.querySelector<HTMLInputElement>('input[name="text"]');
  const text = input?.value ?? '';
  if (counter) {
    setText(counter, `${text.length} / 80`);
    const id = currentCounterId(form);
    if (input && id) {
      const described = new Set((input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
      if (!described.has(id)) {
        described.add(id);
        input.setAttribute('aria-describedby', [...described].join(' '));
      }
    }
  }
  updateWatermarkRun(form);
}

function hasSelectedFile(form: HTMLFormElement): boolean {
  return form.querySelector('[data-files] li') !== null;
}

function watermarkError(form: HTMLFormElement): string {
  const input = form.querySelector<HTMLInputElement>('input[name="text"]');
  const value = input?.value ?? '';
  if (!value.trim()) return '';
  if (value.length > 80 || /[\p{C}]/u.test(value)) {
    return 'Enter one line of watermark text, up to 80 characters.';
  }
  if (/[^\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/.test(value)) {
    return 'Some characters are unavailable in the watermark font. Use Latin text and common punctuation.';
  }
  return '';
}

function markWatermarkInline(form: HTMLFormElement, message: string) {
  const input = form.querySelector<HTMLInputElement>('input[name="text"]');
  if (!input) return;
  const region = input.closest('[data-option]')?.querySelector<HTMLElement>('[data-option-error]');
  if (region) {
    if (region.hidden !== !message) region.hidden = !message;
    setText(region, message);
  }
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function updateWatermarkRun(form: HTMLFormElement) {
  if (form.getAttribute('aria-busy') === 'true') return;
  const run = form.querySelector<HTMLButtonElement>('[data-run]');
  if (!run) return;
  const shouldDisable = !hasSelectedFile(form) || !readWatermark(form);
  if (run.disabled !== shouldDisable) run.disabled = shouldDisable;
}

export function attachStampPreview(form: HTMLFormElement, slug: 'number-pdf-pages' | 'watermark-pdf') {
  form.dataset.slug = slug;
  const repaint = () => {
    if (slug === 'number-pdf-pages') paintNumberPreview(form);
    else {
      paintWatermarkPreview(form);
      syncWatermarkMeta(form);
    }
  };

  const onOption = (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if (!['start', 'position', 'margin', 'text'].includes(target.name)) return;
    // The shared form clears field errors on both input and change (including blur).
    if (slug === 'watermark-pdf' && target.name === 'text') {
      markWatermarkInline(form, watermarkError(form));
    }
    repaint();
  };
  form.addEventListener('input', onOption);
  form.addEventListener('change', onOption);

  // Preview pages re-render on file selection and on every zoom change.
  const stage = form.querySelector('[data-generic-preview]');
  if (stage) {
    new MutationObserver(records => {
      if (records.some(({ target }) => target === stage || (target instanceof Element &&
        target.matches('.preview-pages')))) repaint();
    }).observe(stage, { childList: true, subtree: true });
  }

  if (slug === 'watermark-pdf') {
    const opacity = form.querySelector<HTMLInputElement>('input[name="opacity"]')!;
    // Update all current and future overlays without laying out each page again.
    const syncOpacity = () => form.style.setProperty('--watermark-opacity', String(opacity.valueAsNumber / 100));
    opacity.addEventListener('input', syncOpacity);
    opacity.addEventListener('change', syncOpacity);
    form.addEventListener('reset', () => queueMicrotask(syncOpacity));
    syncOpacity();

    // Mirror processor glyph errors inline as well as in the summary.
    const summary = form.querySelector('[data-error]');
    if (summary) {
      new MutationObserver(() => {
        const message = summary.textContent ?? '';
        if (/unavailable in the watermark font|up to 80 characters/.test(message)) {
          markWatermarkInline(form, message.trim());
        }
      }).observe(summary, { childList: true, characterData: true, subtree: true });
    }
    // Keep the run button gated after busy states and selection changes.
    const run = form.querySelector('[data-run]');
    if (run) {
      new MutationObserver(() => updateWatermarkRun(form)).observe(run, { attributes: true, attributeFilter: ['disabled'] });
    }
    const files = form.querySelector('[data-files]');
    if (files) {
      new MutationObserver(() => updateWatermarkRun(form)).observe(files, { childList: true });
    }
    updateWatermarkRun(form);
  }
  repaint();
}
