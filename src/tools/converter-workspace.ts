import { fileSize, messages, type Locale } from '../i18n';
import { openLocalPdf } from './pdf/local-pdf';

type PreviewSession = { release(): void };

let activePreview: PreviewSession | undefined;

function clearPreview(stage: HTMLElement) {
  activePreview?.release();
  activePreview = undefined;
  stage.replaceChildren();
}

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isImage(file: File) {
  return file.type.startsWith('image/');
}

function pickSelect(form: HTMLFormElement, name: string) {
  return form.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
}

function syncTiles(root: HTMLElement, select: HTMLSelectElement | null) {
  if (!select) return;
  for (const tile of root.querySelectorAll<HTMLButtonElement>('[data-format-value]')) {
    tile.setAttribute('aria-pressed', tile.dataset.formatValue === select.value ? 'true' : 'false');
  }
}

export async function showConverterWorkspace(form: HTMLFormElement, file: File) {
  const shell = form.querySelector<HTMLElement>('[data-converter-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-converter-preview]');
  const meta = form.querySelector<HTMLElement>('[data-converter-meta]');
  if (!shell || !stage || !meta) return;

  const locale = (JSON.parse(form.dataset.browserTool!) as { locale: Locale }).locale;
  const text = messages(locale).tool;

  shell.hidden = false;
  document.body.classList.add('tool-workspace-active');

  meta.textContent = `${file.name} (${fileSize(file.size, locale)})`;
  clearPreview(stage);

  const panelPdf = shell.querySelector<HTMLElement>('[data-panel="pdf"]');
  const panelImage = shell.querySelector<HTMLElement>('[data-panel="image"]');
  const panelDoc = shell.querySelector<HTMLElement>('[data-panel="document"]');
  panelPdf?.toggleAttribute('hidden', !isPdf(file));
  panelImage?.toggleAttribute('hidden', !isImage(file));
  panelDoc?.toggleAttribute('hidden', isPdf(file) || isImage(file));

  const pdfOutput = pickSelect(form, 'pdf-output');
  const paperSize = pickSelect(form, 'paper-size');
  if (panelPdf) syncTiles(panelPdf, pdfOutput);
  if (panelImage) syncTiles(panelImage, paperSize);

  if (isPdf(file)) {
    try {
      const pdf = await openLocalPdf(file, { maxPages: 30 });
      const rendered = await pdf.renderPage(1, { scale: 1.25, maxSide: 720, maxPixels: 2_500_000 });
      activePreview = {
        release() {
          rendered.release();
          void pdf.close();
        },
      };
      stage.append(rendered.canvas);
    } catch {
      const placeholder = document.createElement('div');
      placeholder.className = 'converter-preview-placeholder';
      placeholder.textContent = 'Preview unavailable. You can still convert this PDF.';
      stage.append(placeholder);
    }
    return;
  }

  if (isImage(file)) {
    const url = URL.createObjectURL(file);
    activePreview = { release: () => URL.revokeObjectURL(url) };
    const image = document.createElement('img');
    image.src = url;
    image.alt = text.selectedCount(1);
    stage.append(image);
    return;
  }

  const placeholder = document.createElement('div');
  placeholder.className = 'converter-preview-placeholder';
  placeholder.innerHTML = `<strong>${file.name}</strong><span>Ready to convert to PDF on this device.</span>`;
  stage.append(placeholder);
}

export function hideConverterWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-converter-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-converter-preview]');
  if (!shell || !stage) return;
  shell.hidden = true;
  document.body.classList.remove('tool-workspace-active');
  clearPreview(stage);
}

export function attachConverterWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-converter-workspace]');
  if (!shell) return;

  const reset = shell.querySelector<HTMLButtonElement>('[data-converter-reset]');
  reset?.addEventListener('click', () => {
    form.querySelector<HTMLButtonElement>('[data-clear]')?.click();
    hideConverterWorkspace(form);
    reset.focus();
  });

  for (const tile of shell.querySelectorAll<HTMLButtonElement>('[data-format-value]')) {
    tile.addEventListener('click', () => {
      const field = tile.dataset.formatField;
      if (!field) return;
      const select = pickSelect(form, field);
      if (!select) return;
      select.value = tile.dataset.formatValue!;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      const panel = tile.closest('[data-panel]');
      if (panel) syncTiles(panel as HTMLElement, select);
    });
  }

}