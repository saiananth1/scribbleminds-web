import type { Locale } from '../i18n';
import { bindWorkspaceShellActions, renderFilePreview, releaseFilePreview } from './tool-workspace';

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

  shell.hidden = false;
  document.body.classList.remove('app-empty');
  document.body.classList.add('tool-workspace-active');

  const panelPdf = shell.querySelector<HTMLElement>('[data-panel="pdf"]');
  const panelImage = shell.querySelector<HTMLElement>('[data-panel="image"]');
  const panelDoc = shell.querySelector<HTMLElement>('[data-panel="document"]');
  const isPdfFile = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImageFile = file.type.startsWith('image/');
  panelPdf?.toggleAttribute('hidden', !isPdfFile);
  panelImage?.toggleAttribute('hidden', !isImageFile);
  panelDoc?.toggleAttribute('hidden', isPdfFile || isImageFile);

  const pdfOutput = pickSelect(form, 'pdf-output');
  const paperSize = pickSelect(form, 'paper-size');
  if (panelPdf) syncTiles(panelPdf, pdfOutput);
  if (panelImage) syncTiles(panelImage, paperSize);

  await renderFilePreview(stage, meta, [file], locale);
}

export function hideConverterWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-converter-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-converter-preview]');
  if (!shell || !stage) return;
  shell.hidden = true;
  if (!document.body.classList.contains('app-empty')) document.body.classList.remove('tool-workspace-active');
  releaseFilePreview(stage);
}

export function attachConverterWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-converter-workspace]');
  if (!shell) return;

  bindWorkspaceShellActions(form, shell, () => hideConverterWorkspace(form));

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