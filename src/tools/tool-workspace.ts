import { fileSize, messages, type Locale } from '../i18n';

type PreviewSession = { release(): void };

let activePreview: PreviewSession | undefined;
let previewGeneration = 0;

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isImage(file: File) {
  return file.type.startsWith('image/');
}

/** Inputs the browser cannot render in an <img> tag get a neutral file card instead. */
function isPreviewable(file: File) {
  return !/\.hei[cf]$/i.test(file.name) && !/^image\/hei[cf]$/i.test(file.type);
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function zoomLabel(zoom: number) {
  return `${Math.round(zoom * 100)}%`;
}

function buildToolbar(locale: Locale) {
  const bar = document.createElement('div');
  bar.className = 'preview-toolbar';
  const group = document.createElement('div');
  group.className = 'preview-zoom';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', locale === 'en' ? 'Preview zoom' : 'Preview zoom');

  const out = document.createElement('button');
  out.type = 'button';
  out.className = 'preview-zoom-button';
  out.dataset.zoomOut = '';
  out.textContent = '−';
  out.setAttribute('aria-label', 'Zoom out');
  const label = document.createElement('span');
  label.className = 'preview-zoom-label';
  label.dataset.zoomLabel = '';
  label.textContent = zoomLabel(1);
  label.setAttribute('aria-live', 'polite');
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'preview-zoom-button';
  plus.dataset.zoomIn = '';
  plus.textContent = '+';
  plus.setAttribute('aria-label', 'Zoom in');
  const fit = document.createElement('button');
  fit.type = 'button';
  fit.className = 'preview-zoom-button preview-zoom-fit';
  fit.dataset.zoomFit = '';
  fit.textContent = 'Fit';
  fit.setAttribute('aria-label', 'Fit to width');
  group.append(out, label, plus, fit);

  const count = document.createElement('span');
  count.className = 'preview-count';
  count.dataset.previewCount = '';
  bar.append(group, count);
  return { bar, out, label, plus, fit, count };
}

function clearPreview(stage: HTMLElement) {
  previewGeneration += 1;
  activePreview?.release();
  activePreview = undefined;
  stage.replaceChildren();
}

export async function renderFilePreview(
  stage: HTMLElement, meta: HTMLElement, files: readonly File[], locale: Locale,
) {
  const [file] = files;
  if (!file) return;
  const text = messages(locale).tool;
  const total = files.reduce((sum, item) => sum + item.size, 0);
  meta.textContent = files.length > 1
    ? `${files.length} files (${fileSize(total, locale)})`
    : `${file.name} (${fileSize(file.size, locale)})`;
  clearPreview(stage);
  const generation = previewGeneration;

  const { bar, out, label, plus, fit, count } = buildToolbar(locale);
  const pages = document.createElement('div');
  pages.className = 'preview-pages';
  stage.append(bar, pages);

  let zoomIndex = 2;
  let session: PreviewSession | undefined;
  const alive = () => generation === previewGeneration;

  const syncControls = () => {
    label.textContent = zoomLabel(ZOOM_STEPS[zoomIndex]);
    out.disabled = zoomIndex === 0;
    plus.disabled = zoomIndex === ZOOM_STEPS.length - 1;
  };

  if (isPdf(file)) {
    try {
      const { openLocalPdf } = await import('./pdf/local-pdf');
      if (!alive()) return;
      const pdf = await openLocalPdf(file, { maxPages: 30 });
      if (!alive()) {
        await pdf.close().catch(() => {});
        return;
      }
      count.textContent = pdf.pageCount === 1 ? '1 page' : `${pdf.pageCount} pages`;
      let rendered: { release(): void }[] = [];
      session = {
        release() {
          for (const page of rendered) page.release();
          rendered = [];
          void pdf.close().catch(() => {});
        },
      };
      activePreview = session;
      // Fit the first page within both stage width and comfortable viewport height so Page 1 fits cleanly above the fold.
      const { width: unitWidth, height: unitHeight } = await pdf.pageSize(1);
      if (!alive()) return;
      const availableWidth = Math.max(160, pages.clientWidth - 32);
      const stageHeight = Math.max(380, Math.min(540, Math.round(window.innerHeight * 0.54)));
      const fitScale = Math.min(2, availableWidth / unitWidth, stageHeight / unitHeight);
      const paintPdfPages = async (scale: number) => {
        for (const page of rendered) page.release();
        rendered = [];
        pages.replaceChildren();
        // Bound total memory across all visible canvases: a single page may use
        // up to 12 MP for a genuinely sharp 500% zoom, while a 30-page document
        // shares a ~48 MP budget so every page still gains resolution with zoom.
        const perPagePixels = Math.min(12_000_000, Math.floor(48_000_000 / pdf.pageCount));
        for (let number = 1; number <= pdf.pageCount; number += 1) {
          if (!alive()) return;
          const output = await pdf.renderPage(number, { scale, maxSide: 3000, maxPixels: perPagePixels });
          if (!alive()) {
            output.release();
            return;
          }
          const frame = document.createElement('figure');
          frame.className = 'preview-page';
          const caption = document.createElement('figcaption');
          caption.textContent = `Page ${number} of ${pdf.pageCount}`;
          frame.append(output.canvas, caption);
          pages.append(frame);
          rendered.push(output);
        }
      };
      const repaint = async () => {
        if (!alive()) return;
        await paintPdfPages(fitScale * ZOOM_STEPS[zoomIndex]);
        if (!alive()) return;
        syncControls();
      };
      out.onclick = () => {
        if (zoomIndex > 0) {
          zoomIndex -= 1;
          void repaint();
        }
      };
      plus.onclick = () => {
        if (zoomIndex < ZOOM_STEPS.length - 1) {
          zoomIndex += 1;
          void repaint();
        }
      };
      fit.onclick = () => {
        zoomIndex = 2;
        void repaint();
      };
      await paintPdfPages(fitScale);
      if (!alive()) return;
      syncControls();
    } catch {
      if (!alive()) return;
      count.textContent = '';
      paintPlaceholder(pages, files, 'Preview unavailable. You can still process this file.');
    }
    return;
  }

  if (isImage(file)) {
    if (!isPreviewable(file)) {
      bar.hidden = true;
      if (!alive()) return;
      paintPlaceholder(pages, files, messages(locale).imagePreview.unavailableFormat);
      return;
    }
    const repaint = () => {
      if (!alive()) return;
      paintImage(pages, file, text.selectedCount(files.length), ZOOM_STEPS[zoomIndex]);
      syncControls();
    };
    out.addEventListener('click', () => {
      if (zoomIndex > 0) {
        zoomIndex -= 1;
        repaint();
      }
    });
    plus.addEventListener('click', () => {
      if (zoomIndex < ZOOM_STEPS.length - 1) {
        zoomIndex += 1;
        repaint();
      }
    });
    fit.addEventListener('click', () => {
      zoomIndex = 2;
      repaint();
    });
    repaint();
    return;
  }

  count.textContent = '';
  paintPlaceholder(pages, files);
  syncControls();
  out.disabled = true;
  plus.disabled = true;
  fit.disabled = true;
}

function paintImage(pages: HTMLElement, file: File, alt: string, zoom: number) {
  pages.replaceChildren();
  const url = URL.createObjectURL(file);
  const previous = activePreview;
  activePreview = {
    release() {
      previous?.release();
      URL.revokeObjectURL(url);
    },
  };
  const image = document.createElement('img');
  image.src = url;
  image.alt = alt;
  if (zoom === 1) {
    image.classList.add('preview-fit');
    image.style.inlineSize = '';
  } else {
    image.classList.remove('preview-fit');
    image.style.inlineSize = `${Math.round(zoom * 100)}%`;
  }
  pages.append(image);
}

function paintPlaceholder(pages: HTMLElement, files: readonly File[], message = 'Ready to process on this device.') {
  pages.replaceChildren();
  const placeholder = document.createElement('div');
  placeholder.className = 'converter-preview-placeholder';
  const name = document.createElement('strong');
  const [file] = files;
  name.textContent = files.length > 1 ? `${files.length} files selected` : file?.name ?? '';
  const hint = document.createElement('span');
  hint.textContent = message;
  placeholder.append(name, hint);
  pages.append(placeholder);
}

export function releaseFilePreview(stage: HTMLElement) {
  clearPreview(stage);
}

export function showGenericWorkspace(form: HTMLFormElement, files: readonly File[]) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  const meta = form.querySelector<HTMLElement>('[data-generic-meta]');
  const title = form.querySelector<HTMLElement>('[data-generic-title]');
  if (!shell || !stage || !meta || !files.length) return;
  const locale = (JSON.parse(form.dataset.browserTool!) as { locale: Locale }).locale;

  shell.hidden = false;
  document.body.classList.remove('app-empty');
  document.body.classList.add('tool-workspace-active');
  void renderFilePreview(stage, meta, files, locale);
  title?.focus({ preventScroll: true });
}

export function hideGenericWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  if (!shell || !stage) return;
  shell.hidden = true;
  if (!document.body.classList.contains('app-empty')) document.body.classList.remove('tool-workspace-active');
  releaseFilePreview(stage);
}

export function bindWorkspaceShellActions(
  form: HTMLFormElement,
  shell: HTMLElement,
  afterReset?: () => void,
) {
  document.querySelector<HTMLButtonElement>('[data-app-reset]')?.addEventListener('click', () => {
    if (shell.hidden) return;
    document.body.classList.add('tool-workspace-active', 'app-empty');
    form.reset();
    for (const clear of form.querySelectorAll<HTMLButtonElement>('[data-clear]')) clear.click();
    afterReset?.();
    form.querySelector<HTMLButtonElement>('[data-choose]')?.focus();
  });

  shell.querySelector<HTMLButtonElement>('[data-upload-again]')?.addEventListener('click', () => {
    if (shell.hidden || form.querySelector<HTMLFieldSetElement>('[data-controls]')?.disabled) return;
    form.querySelector<HTMLInputElement>('[data-file]')?.click();
  });
}

export function attachGenericWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  if (!shell) return;
  bindWorkspaceShellActions(form, shell);
}
