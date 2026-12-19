import { localizedPath, messages, type Locale } from '../i18n';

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

/** Step index for fit-width (100% relative to the computed fit scale). */
const FIT_ZOOM_INDEX = ZOOM_STEPS.indexOf(1);

export function defaultZoomIndexFor(scale: number) {
  const index = ZOOM_STEPS.indexOf(scale);
  return index === -1 ? FIT_ZOOM_INDEX : index;
}

function zoomLabel(zoom: number) {
  return `${Math.round(zoom * 100)}%`;
}

function buildZoom(locale: Locale) {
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

  return { group, out, label, plus, fit };
}

function computeImageWidth(containerWidth: number, naturalWidth: number, naturalHeight: number, zoom: number) {
  const maxW = Math.max(160, containerWidth - 24);
  const maxH = Math.max(320, Math.round(window.innerHeight * 0.62));
  let fitWidth = Math.min(
    maxW,
    Math.min(naturalWidth * 4, Math.max(naturalWidth, Math.min(580, Math.round(maxW * 0.72)))),
  );
  if (naturalHeight > 0 && (fitWidth * naturalHeight) / naturalWidth > maxH) {
    fitWidth = Math.max(120, Math.floor((maxH * naturalWidth) / naturalHeight));
  }
  return Math.max(1, Math.round(fitWidth * zoom));
}

export function sizePreviewImage(pages: HTMLElement, image: HTMLImageElement, zoom: number) {
  image.dataset.zoom = String(zoom);
  if (image.complete && image.naturalWidth > 0) {
    image.classList.toggle('preview-fit', zoom === 1);
    image.style.inlineSize = `${computeImageWidth(pages.clientWidth || 480, image.naturalWidth, image.naturalHeight, zoom)}px`;
    return;
  }
  if (zoom === 1) {
    image.classList.add('preview-fit');
    image.style.inlineSize = '';
  } else {
    image.classList.remove('preview-fit');
    image.style.inlineSize = `${Math.round(zoom * 100)}%`;
  }
}

function clearPreview(stage: HTMLElement) {
  previewGeneration += 1;
  activePreview?.release();
  activePreview = undefined;
  stage.querySelector('.preview-pages')?.remove();
  stage.querySelector('.preview-zoom')?.remove();
  stage.querySelector('[data-image-compare]')?.remove();
}

export function clearPreviewComparison(stage: HTMLElement) {
  stage.querySelector('[data-image-compare]')?.remove();
  const customPreview = stage.querySelector<HTMLElement>('image-preview');
  if (customPreview) {
    customPreview.dispatchEvent(new CustomEvent('image-compare', { detail: { mode: 'before' } }));
    return;
  }
  const image = stage.querySelector<HTMLImageElement>('.preview-pages img');
  const beforeUrl = image?.dataset.beforeUrl;
  if (image && beforeUrl) {
    image.src = beforeUrl;
    image.alt = image.dataset.beforeAlt ?? '';
    const pages = image.closest<HTMLElement>('.preview-pages');
    if (pages) sizePreviewImage(pages, image, Number(image.dataset.zoom || 1));
  }
}

export function setPreviewComparison(
  stage: HTMLElement,
  options: { beforeUrl?: string; afterUrl: string; beforeAlt: string; afterAlt: string },
) {
  stage.querySelector('[data-image-compare]')?.remove();
  const customPreview = stage.querySelector<HTMLElement>('image-preview');
  if (customPreview) {
    const compare = buildCompareBar((mode) => {
      customPreview.dispatchEvent(new CustomEvent('image-compare', { detail: { mode, afterUrl: options.afterUrl } }));
    });
    stage.querySelector('.preview-toolbar')?.after(compare);
    customPreview.dispatchEvent(new CustomEvent('image-compare', { detail: { mode: 'after', afterUrl: options.afterUrl } }));
    return;
  }
  const pages = stage.querySelector<HTMLElement>('.preview-pages');
  if (!pages) return;
  let image = pages.querySelector<HTMLImageElement>('img');
  if (!image) {
    pages.replaceChildren();
    image = document.createElement('img');
    image.onload = () => sizePreviewImage(pages, image!, Number(image!.dataset.zoom || 1));
    pages.append(image);
  }
  if (!image.dataset.beforeUrl && options.beforeUrl) {
    image.dataset.beforeUrl = options.beforeUrl;
    image.dataset.beforeAlt = options.beforeAlt;
  }
  const beforeUrl = image.dataset.beforeUrl || options.beforeUrl;
  const applyMode = (mode: 'before' | 'after') => {
    const targetSrc = mode === 'after' ? options.afterUrl : beforeUrl;
    if (!targetSrc || !image) return;
    image.src = targetSrc;
    image.alt = mode === 'after' ? options.afterAlt : (image.dataset.beforeAlt || options.beforeAlt);
    sizePreviewImage(pages, image, Number(image.dataset.zoom || 1));
  };
  if (beforeUrl) {
    const compare = buildCompareBar(applyMode);
    stage.querySelector('.preview-toolbar')?.after(compare);
  }
  applyMode('after');
}

function buildCompareBar(onChange: (mode: 'before' | 'after') => void) {
  const group = document.createElement('div');
  group.className = 'preview-compare';
  group.dataset.imageCompare = '';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Compare images');
  for (const [label, mode] of [['Before', 'before'], ['After', 'after']] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button secondary';
    button.dataset.compare = mode;
    button.textContent = label;
    button.setAttribute('aria-pressed', String(mode === 'after'));
    button.addEventListener('click', () => {
      for (const item of group.querySelectorAll('button')) {
        item.setAttribute('aria-pressed', String(item === button));
      }
      onChange(mode);
    });
    group.append(button);
  }
  return group;
}

function attachPdfPanning(pages: HTMLElement) {
  let drag: { pointer: number; x: number; scrollLeft: number } | undefined;
  const update = () => {
    const canPan = pages.scrollWidth > pages.clientWidth;
    pages.toggleAttribute('data-pan-x', canPan);
    pages.tabIndex = canPan ? 0 : -1;
  };
  pages.setAttribute('role', 'group');
  pages.setAttribute('aria-label', 'PDF pages');
  const observer = new ResizeObserver(update);
  observer.observe(pages);

  pages.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !pages.hasAttribute('data-pan-x')) return;
    if (!(event.target instanceof Element) || !event.target.closest('.preview-paper')) return;
    event.preventDefault();
    pages.focus({ preventScroll: true });
    drag = { pointer: event.pointerId, x: event.clientX, scrollLeft: pages.scrollLeft };
    pages.setPointerCapture(event.pointerId);
    pages.setAttribute('data-panning', '');
  });
  pages.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) pages.scrollLeft = drag.scrollLeft + drag.x - event.clientX;
  });
  pages.addEventListener('lostpointercapture', event => {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    pages.removeAttribute('data-panning');
  });

  pages.addEventListener('wheel', event => {
    if (!event.shiftKey || event.ctrlKey || event.deltaX || !event.deltaY || !pages.hasAttribute('data-pan-x')) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? pages.clientWidth : 1;
    pages.scrollLeft += event.deltaY * unit;
  }, { passive: false });

  return { update, release: () => observer.disconnect() };
}

export async function renderFilePreview(
  stage: HTMLElement, meta: HTMLElement, files: readonly File[], locale: Locale,
  options?: { initialZoomIndex?: number; zoomStorageKey?: string },
) {
  const [file] = files;
  if (!file) return;
  const text = messages(locale).tool;
  meta.title = files.map(item => item.name).join('\n');
  meta.textContent = files.length > 1 ? text.selectedCount(files.length) : file.name;
  clearPreview(stage);
  const generation = previewGeneration;

  const { group, out, label, plus, fit } = buildZoom(locale);
  stage.querySelector('.preview-toolbar')!.prepend(group);
  const customPreview = stage.querySelector<HTMLElement>('image-preview');

  let zoomIndex = options?.initialZoomIndex ?? FIT_ZOOM_INDEX;
  if (options?.zoomStorageKey) {
    const raw = sessionStorage.getItem(options.zoomStorageKey);
    if (raw !== null) {
      const stored = Number(raw);
      if (Number.isInteger(stored) && stored >= 0 && stored < ZOOM_STEPS.length) zoomIndex = stored;
    }
  }
  let session: PreviewSession | undefined;
  const alive = () => generation === previewGeneration;
  const rememberZoom = () => {
    if (options?.zoomStorageKey) sessionStorage.setItem(options.zoomStorageKey, String(zoomIndex));
  };

  const syncControls = () => {
    label.textContent = zoomLabel(ZOOM_STEPS[zoomIndex]);
    out.disabled = zoomIndex === 0;
    plus.disabled = zoomIndex === ZOOM_STEPS.length - 1;
    rememberZoom();
  };

  if (customPreview && isImage(file)) {
    const applyCustomZoom = () => {
      if (!alive()) return;
      customPreview.dispatchEvent(new CustomEvent('image-zoom', { detail: { zoom: ZOOM_STEPS[zoomIndex] } }));
      syncControls();
    };
    out.addEventListener('click', () => {
      if (zoomIndex > 0) {
        zoomIndex -= 1;
        applyCustomZoom();
      }
    });
    plus.addEventListener('click', () => {
      if (zoomIndex < ZOOM_STEPS.length - 1) {
        zoomIndex += 1;
        applyCustomZoom();
      }
    });
    fit.addEventListener('click', () => {
      zoomIndex = FIT_ZOOM_INDEX;
      applyCustomZoom();
    });
    applyCustomZoom();
    return;
  }

  const pages = document.createElement('div');
  pages.className = 'preview-pages';
  stage.append(pages);

  if (isPdf(file)) {
    try {
      const { openLocalPdf } = await import('./pdf/local-pdf');
      if (!alive()) return;
      const pdf = await openLocalPdf(file);
      if (!alive()) {
        await pdf.close().catch(() => {});
        return;
      }
      pages.dataset.pageCount = String(pdf.pageCount);
      const panning = attachPdfPanning(pages);
      let rendered: { release(): void }[] = [];
      session = {
        release() {
          panning.release();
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
      let revision = 0;
      const paintPdfPages = async (scale: number) => {
        const request = ++revision;
        for (const page of rendered) page.release();
        rendered = [];
        pages.replaceChildren();
        // Bound total memory across all visible canvases: a single page may use
        // up to 12 MP for a genuinely sharp 500% zoom, while a multi-page document
        // shares a ~48 MP budget so every page still gains resolution with zoom.
        const perPagePixels = Math.min(12_000_000, Math.floor(48_000_000 / pdf.pageCount));
        for (let number = 1; number <= pdf.pageCount; number += 1) {
          if (!alive()) return;
          const output = await pdf.renderPage(number, { scale, maxSide: 3000, maxPixels: perPagePixels });
          if (!alive() || request !== revision) {
            output.release();
            return;
          }
          const frame = document.createElement('figure');
          frame.className = 'preview-page';
          const caption = document.createElement('figcaption');
          caption.textContent = `Page ${number} of ${pdf.pageCount}`;
          const paper = document.createElement('div');
          paper.className = 'preview-paper';
          paper.dataset.pageNumber = String(number);
          const { viewBox, rotation } = output.viewport;
          const sideways = rotation === 90 || rotation === 270;
          paper.dataset.width = String(sideways ? viewBox[3] - viewBox[1] : viewBox[2] - viewBox[0]);
          paper.dataset.height = String(sideways ? viewBox[2] - viewBox[0] : viewBox[3] - viewBox[1]);
          paper.append(output.canvas);
          frame.append(paper, caption);
          pages.append(frame);
          rendered.push(output);
        }
        panning.update();
        syncControls();
      };
      const repaint = () => paintPdfPages(fitScale * ZOOM_STEPS[zoomIndex]);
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
        zoomIndex = FIT_ZOOM_INDEX;
        void repaint();
      };
      await paintPdfPages(fitScale * ZOOM_STEPS[zoomIndex]);
    } catch {
      if (!alive()) return;
      delete pages.dataset.pageCount;
      paintPlaceholder(pages, files, 'Preview unavailable. Check that the PDF is readable or password-protected.');
    }
    return;
  }

  if (file.type === 'text/csv' || /\.csv$/i.test(file.name)) {
    const table = await import('./documents/csv-preview')
      .then(({ csvPreview }) => csvPreview(file, alive))
      .catch(() => undefined);
    if (!alive()) return;
    if (!table) {
      group.remove();
      paintPlaceholder(pages, files, 'No rows to preview. Check that the CSV contains UTF-8 text.');
      return;
    }
    pages.append(table);
    const zoom = (index: number) => {
      zoomIndex = Math.max(0, Math.min(ZOOM_STEPS.length - 1, index));
      table.style.fontSize = `${0.875 * ZOOM_STEPS[zoomIndex]}rem`;
      syncControls();
    };
    out.onclick = () => zoom(zoomIndex - 1);
    plus.onclick = () => zoom(zoomIndex + 1);
    fit.onclick = () => zoom(FIT_ZOOM_INDEX);
    zoom(zoomIndex);
    return;
  }

  if (/\.(txt|html?|xlsx|ods|docx?|odt|pptx|odp|rtf|zip)$/i.test(file.name)
    || /^(text\/(plain|html|rtf)|application\/(rtf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.|vnd\.oasis\.opendocument\.))/i.test(file.type)) {
    const mod = await import('./documents/document-preview').catch(() => undefined);
    if (!alive()) return;
    const kind = mod?.previewKindFor(file);
    if (mod && kind) {
      const preview = await mod.documentPreview(file, kind, locale, alive).catch(() => undefined);
      if (!alive()) return;
      if (!preview) {
        group.remove();
        paintPlaceholder(pages, files, mod.previewUnavailableMessage(kind));
        return;
      }
      pages.append(preview.element);
      const zoom = (index: number) => {
        zoomIndex = Math.max(0, Math.min(ZOOM_STEPS.length - 1, index));
        preview.zoomTarget.style.fontSize = `${preview.baseRem * ZOOM_STEPS[zoomIndex]}rem`;
        syncControls();
      };
      out.onclick = () => zoom(zoomIndex - 1);
      plus.onclick = () => zoom(zoomIndex + 1);
      fit.onclick = () => zoom(FIT_ZOOM_INDEX);
      zoom(zoomIndex);
      return;
    }
  }

  if (isImage(file)) {
    if (!isPreviewable(file)) {
      group.remove();
      if (!alive()) return;
      paintPlaceholder(pages, files, messages(locale).imagePreview.unavailableFormat);
      return;
    }
    paintImage(pages, file, text.selectedCount(files.length), ZOOM_STEPS[zoomIndex]);
    syncControls();
    const repaint = () => {
      if (!alive()) return;
      const existing = pages.querySelector<HTMLImageElement>('img');
      if (existing) sizePreviewImage(pages, existing, ZOOM_STEPS[zoomIndex]);
      else paintImage(pages, file, text.selectedCount(files.length), ZOOM_STEPS[zoomIndex]);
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
      zoomIndex = FIT_ZOOM_INDEX;
      repaint();
    });
    return;
  }

  paintPlaceholder(pages, files);
  syncControls();
  out.disabled = true;
  plus.disabled = true;
  fit.disabled = true;
}

function paintImage(pages: HTMLElement, file: File, alt: string, zoom: number) {
  pages.replaceChildren();
  const url = URL.createObjectURL(file);
  const image = document.createElement('img');
  image.dataset.beforeUrl = url;
  image.dataset.beforeAlt = alt;
  image.alt = alt;
  const observer = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => sizePreviewImage(pages, image, Number(image.dataset.zoom || zoom)))
    : undefined;
  observer?.observe(pages);
  image.addEventListener('load', () => sizePreviewImage(pages, image, Number(image.dataset.zoom || zoom)));
  image.src = url;
  sizePreviewImage(pages, image, zoom);
  const previous = activePreview;
  activePreview = {
    release() {
      observer?.disconnect();
      previous?.release();
      URL.revokeObjectURL(url);
    },
  };
  pages.append(image);
}

function paintPlaceholder(pages: HTMLElement, files: readonly File[], message?: string) {
  pages.replaceChildren();
  const placeholder = document.createElement('div');
  placeholder.className = 'converter-preview-placeholder';
  const name = document.createElement('strong');
  const [file] = files;
  name.textContent = files.length > 1 ? `${files.length} files selected` : file?.name ?? '';
  placeholder.append(name);
  if (message) {
    const hint = document.createElement('span');
    hint.textContent = message;
    placeholder.append(hint);
  }
  pages.append(placeholder);
}

export function releaseFilePreview(stage: HTMLElement) {
  clearPreview(stage);
}

export function showAppWorkspaceUrl(slug: string, locale: Locale) {
  const path = localizedPath(`/app/${slug}/`, locale);
  if (window.location.pathname !== path) window.history.replaceState(window.history.state, '', path);
}

export function showGenericWorkspace(form: HTMLFormElement, files: readonly File[]) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  const meta = form.querySelector<HTMLElement>('[data-generic-meta]');
  const title = form.querySelector<HTMLElement>('[data-generic-title]');
  if (!shell || !stage || !meta || !files.length) return;
  const { slug, locale } = JSON.parse(form.dataset.browserTool!) as { slug: string; locale: Locale };

  shell.hidden = false;
  document.body.classList.remove('app-empty');
  document.body.classList.add('tool-workspace-active');
  if (slug === 'compress-pdf') showAppWorkspaceUrl(slug, locale);
  void renderFilePreview(stage, meta, files, locale);
  title?.focus({ preventScroll: true });
}

export function hideGenericWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  if (!shell || !stage) return;
  returnToPicker(shell, stage);
}

export function returnToPicker(shell: HTMLElement, stage: HTMLElement) {
  shell.hidden = true;
  const classes = document.body.classList;
  if (classes.contains('app-shell')) classes.add('tool-workspace-active', 'app-empty');
  else if (!classes.contains('app-empty')) classes.remove('tool-workspace-active');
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
