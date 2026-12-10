/**
 * Live stamp previews for Number PDF Pages and Watermark PDF.
 *
 * Both tools share the generic browser workspace preview (PDF.js page
 * canvases). This module layers a lightweight, absolutely-positioned
 * overlay over each rendered preview page so guests see placement before
 * running the tool. Overlays are decorative (`aria-hidden`); the form
 * controls remain the source of truth. All processing stays browser-local.
 */

const MARGIN_INSETS: Record<string, string> = { close: '4%', standard: '8%', generous: '14%' };

const STYLE_ID = 'stamp-preview-styles';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    figure.preview-page.stamp-frame { position: relative; overflow: hidden; }
    [data-number-preview] {
      position: absolute; z-index: 2; pointer-events: none;
      font-weight: 700; font-size: 14px; line-height: 1; color: #000;
    }
    [data-number-preview][data-pos^='top-'] { top: var(--stamp-inset, 8%); }
    [data-number-preview][data-pos^='bottom-'] { bottom: var(--stamp-inset, 8%); }
    [data-number-preview][data-pos$='-left'] { left: var(--stamp-inset, 8%); }
    [data-number-preview][data-pos$='-right'] { right: var(--stamp-inset, 8%); }
    [data-number-preview][data-pos$='-center'] { left: 50%; transform: translateX(-50%); }
    [data-watermark-preview] {
      position: absolute; inset: 0; z-index: 2; pointer-events: none;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; white-space: nowrap;
      color: rgba(90, 100, 110, 0.35); font-weight: 700;
    }
    [data-watermark-preview] > span { display: inline-block; transform: rotate(-30deg); }
  `;
  document.head.append(style);
}

function pageFrames(form: HTMLFormElement): HTMLElement[] {
  return [...form.querySelectorAll<HTMLElement>('[data-generic-preview] figure.preview-page')];
}

function pageCount(form: HTMLFormElement): number {
  const figures = pageFrames(form).length;
  if (figures) return figures;
  const count = form.querySelector('[data-preview-count]')?.textContent ?? '';
  const match = count.match(/(\d+)\s+pages?/i);
  return match ? Number(match[1]) : 0;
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
  return select && select.value in MARGIN_INSETS ? select.value : 'standard';
}

function readWatermark(form: HTMLFormElement): string {
  return form.querySelector<HTMLInputElement>('input[name="text"]')?.value.trim() ?? '';
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function paintNumberPreview(form: HTMLFormElement) {
  const live = form.querySelector('[data-number-live]');
  const total = pageCount(form);
  const start = readStart(form);
  const position = readPosition(form);
  const inset = MARGIN_INSETS[readMargin(form)];
  const frames = pageFrames(form);
  frames.forEach((frame, index) => {
    frame.classList.add('stamp-frame');
    let overlay = frame.querySelector<HTMLElement>('[data-number-preview]');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.setAttribute('data-number-preview', '');
      overlay.setAttribute('aria-hidden', 'true');
      frame.append(overlay);
    }
    setText(overlay, String(start + index));
    if (overlay.getAttribute('data-pos') !== position) overlay.setAttribute('data-pos', position);
    if (overlay.style.getPropertyValue('--stamp-inset') !== inset) {
      overlay.style.setProperty('--stamp-inset', inset);
    }
  });
  if (live) {
    setText(live as HTMLElement, frames.length
      ? `Previewing page 1 of ${total || frames.length}, number ${start}`
      : '');
  }
}

function paintWatermarkPreview(form: HTMLFormElement) {
  const text = readWatermark(form);
  for (const frame of pageFrames(form)) {
    frame.classList.add('stamp-frame');
    const existing = frame.querySelector('[data-watermark-preview]');
    if (!text) {
      existing?.remove();
      continue;
    }
    let overlay = existing as HTMLElement | null;
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.setAttribute('data-watermark-preview', '');
      overlay.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      overlay.append(inner);
      frame.append(overlay);
    }
    const inner = overlay.querySelector('span')!;
    setText(inner, text);
    const width = Math.max(120, frame.clientWidth || 240);
    const size = `${Math.round(Math.min(width * 0.16, Math.max(10, width / Math.max(1, text.length * 0.62))))}px`;
    if (inner.style.fontSize !== size) inner.style.fontSize = size;
  }
}

function currentCounterId(form: HTMLFormElement): string {
  const counter = form.querySelector<HTMLElement>('[data-stamp-counter]');
  if (counter && !counter.id) counter.id = `stamp-counter-${form.dataset.slug ?? 'tool'}`;
  return counter?.id ?? '';
}

function syncWatermarkMeta(form: HTMLFormElement) {
  const counter = form.querySelector<HTMLElement>('[data-stamp-counter]');
  const scope = form.querySelector<HTMLElement>('[data-stamp-scope]');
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
  if (scope) {
    const total = pageCount(form);
    const shouldHide = total <= 0;
    if (scope.hidden !== shouldHide) scope.hidden = shouldHide;
    setText(scope, shouldHide ? '' : `Applied to all ${total} ${total === 1 ? 'page' : 'pages'}.`);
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
  ensureStyles();
  form.dataset.slug = slug;
  const repaint = () => {
    if (slug === 'number-pdf-pages') paintNumberPreview(form);
    else {
      paintWatermarkPreview(form);
      syncWatermarkMeta(form);
    }
  };

  form.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if (['start', 'position', 'margin', 'text'].includes(target.name)) {
      if (slug === 'watermark-pdf' && target.name === 'text') {
        markWatermarkInline(form, watermarkError(form));
      }
      repaint();
    }
  });
  form.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) repaint();
  });

  // Preview pages re-render on file selection and on every zoom change.
  const stage = form.querySelector('[data-generic-preview]');
  if (stage) {
    new MutationObserver(repaint).observe(stage, { childList: true, subtree: true });
  }

  if (slug === 'watermark-pdf') {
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
    syncWatermarkMeta(form);
  } else {
    repaint();
  }
}
