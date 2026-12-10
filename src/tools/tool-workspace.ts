import { fileSize, messages, type Locale } from '../i18n';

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

  if (isPdf(file)) {
    try {
      const { openLocalPdf } = await import('./pdf/local-pdf');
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
      placeholder.textContent = 'Preview unavailable. You can still process this file.';
      stage.append(placeholder);
    }
    return;
  }

  if (isImage(file)) {
    const url = URL.createObjectURL(file);
    activePreview = { release: () => URL.revokeObjectURL(url) };
    const image = document.createElement('img');
    image.src = url;
    image.alt = text.selectedCount(files.length);
    stage.append(image);
    return;
  }

  const placeholder = document.createElement('div');
  placeholder.className = 'converter-preview-placeholder';
  const name = document.createElement('strong');
  name.textContent = files.length > 1 ? `${files.length} files selected` : file.name;
  const hint = document.createElement('span');
  hint.textContent = 'Ready to process on this device.';
  placeholder.append(name, hint);
  stage.append(placeholder);
}

export function releaseFilePreview(stage: HTMLElement) {
  clearPreview(stage);
}

type Docked = { node: HTMLElement; parent: ParentNode; next: Node | null };
let docked: Docked[] = [];

function dock(node: HTMLElement | null, slot: HTMLElement | null) {
  if (!node || !slot || node.parentNode === slot) return;
  docked.push({ node, parent: node.parentNode!, next: node.nextSibling });
  slot.append(node);
}

function undockAll() {
  for (const entry of docked.reverse()) entry.parent.insertBefore(entry.node, entry.next);
  docked = [];
}

export function showGenericWorkspace(form: HTMLFormElement, files: readonly File[]) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  const meta = form.querySelector<HTMLElement>('[data-generic-meta]');
  const title = form.querySelector<HTMLElement>('[data-generic-title]');
  if (!shell || !stage || !meta || !files.length) return;
  const locale = (JSON.parse(form.dataset.browserTool!) as { locale: Locale }).locale;

  dock(
    form.querySelector<HTMLElement>(':scope > .tool-hero-options'),
    shell.querySelector<HTMLElement>('[data-generic-options-slot]'),
  );
  dock(
    form.querySelector<HTMLElement>(':scope > .tool-workflow-panel'),
    shell.querySelector<HTMLElement>('[data-generic-panel-slot]'),
  );
  dock(
    form.querySelector<HTMLElement>(':scope > .results'),
    shell.querySelector<HTMLElement>('[data-generic-results-slot]'),
  );

  shell.hidden = false;
  document.body.classList.add('tool-workspace-active');
  void renderFilePreview(stage, meta, files, locale);
  title?.focus({ preventScroll: true });
}

export function hideGenericWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  if (!shell || !stage) return;
  undockAll();
  shell.hidden = true;
  document.body.classList.remove('tool-workspace-active');
  clearPreview(stage);
}

export function attachGenericWorkspace(form: HTMLFormElement) {
  const shell = form.querySelector<HTMLElement>('[data-generic-workspace]');
  if (!shell) return;
  shell.querySelector<HTMLButtonElement>('[data-generic-reset]')?.addEventListener('click', () => {
    for (const clear of form.querySelectorAll<HTMLButtonElement>('[data-clear]')) clear.click();
  });
}
