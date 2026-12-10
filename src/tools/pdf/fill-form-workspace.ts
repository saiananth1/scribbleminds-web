import type { PDFDocument } from 'pdf-lib';
import type { Locale } from '../../i18n';
import { canShareResult, openShareResult } from '../../sharing/share-client';
import { releaseFilePreview, renderFilePreview } from '../tool-workspace';
import { ToolError, type ToolResult } from '../types';
import { checkPageCount, pdfStem } from './pdf-files';

const maximumFileBytes = 10 * 1024 * 1024;

function selectField(options: string[], value: string) {
  const input = document.createElement('select');
  input.add(new Option('Choose an option', ''));
  for (const option of options) input.add(new Option(option, option));
  input.value = value;
  return input;
}

async function formControls(pdf: PDFDocument) {
  const { PDFCheckBox, PDFDict, PDFDropdown, PDFName, PDFRadioGroup, PDFTextField } = await import('pdf-lib');
  const acroForm = pdf.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (!acroForm || acroForm.has(PDFName.of('XFA'))) {
    throw new ToolError('Choose a PDF with standard interactive form fields.');
  }
  const bindings: { control: HTMLDivElement; apply: () => void }[] = [];
  const names = new Set<string>();
  for (const field of pdf.getForm().getFields()) {
    if (field.isReadOnly() || !field.acroField.getWidgets().length) continue;
    const name = field.getName();
    const label = document.createElement('label');
    let apply: () => void;
    let input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (field instanceof PDFTextField) {
      const text = field.isMultiline() ? document.createElement('textarea') : document.createElement('input');
      text.value = field.getText() ?? '';
      const maximum = field.getMaxLength();
      if (maximum !== undefined) text.maxLength = maximum;
      input = text;
      apply = () => { if ((field.getText() ?? '') !== text.value) field.setText(text.value); };
    } else if (field instanceof PDFCheckBox) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = field.isChecked();
      input = box;
      apply = () => {
        if (box.checked !== field.isChecked()) {
          if (box.checked) field.check();
          else field.uncheck();
        }
      };
    } else if ((field instanceof PDFDropdown && !field.isMultiselect()) || field instanceof PDFRadioGroup) {
      const current = field.getSelected();
      const select = selectField(field.getOptions(), Array.isArray(current) ? current[0] ?? '' : current ?? '');
      input = select;
      apply = () => {
        const value = field.getSelected();
        if ((Array.isArray(value) ? value[0] ?? '' : value ?? '') !== select.value) {
          if (select.value) field.select(select.value);
          else field.clear();
        }
      };
    } else {
      continue;
    }
    if (names.has(name)) throw new ToolError('The PDF has duplicate field names. Save a corrected copy and try again.');
    names.add(name);
    const control = document.createElement('div');
    control.className = 'fill-control';
    input.id = `fillable-field-${bindings.length}`;
    label.htmlFor = input.id;
    label.textContent = name;
    control.append(label, input);
    bindings.push({ control, apply });
  }
  if (!bindings.length) throw new ToolError('This PDF has no supported editable fields.');
  if (bindings.length > 200) throw new ToolError('Choose a PDF with no more than 200 supported fields.');
  return bindings;
}

export function attachFillForm(root: HTMLElement) {
  const locale = root.dataset.locale as Locale;
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const preview = root.querySelector<HTMLElement>('[data-preview]')!;
  const meta = root.querySelector<HTMLElement>('[data-preview-meta]')!;
  const form = root.querySelector<HTMLFormElement>('form')!;
  const fields = root.querySelector<HTMLFieldSetElement>('[data-fields]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const share = root.querySelector<HTMLButtonElement>('[data-share]')!;
  const isApp = document.body.classList.contains('app-shell');
  let session = new AbortController();
  let documentForm: { file: File; pdf: PDFDocument; bindings: Awaited<ReturnType<typeof formControls>> } | undefined;
  let artifact: ToolResult | undefined;
  let url: string | undefined;

  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    artifact = undefined;
    result.hidden = true;
  }

  function reset(keepWorkspace = isApp) {
    session.abort();
    session = new AbortController();
    clearResult();
    releaseFilePreview(preview);
    documentForm = undefined;
    fields.querySelectorAll('.fill-control').forEach((control) => control.remove());
    fields.disabled = false;
    workspace.hidden = true;
    pickError.textContent = error.textContent = status.textContent = '';
    if (keepWorkspace) document.body.classList.add('tool-workspace-active', 'app-empty');
    else document.body.classList.remove('tool-workspace-active');
  }

  async function select(file: File) {
    if (file.size > maximumFileBytes) {
      (workspace.hidden ? pickError : error).textContent = 'Choose a PDF no larger than 10 MB.';
      return;
    }
    session.abort();
    session = new AbortController();
    const { signal } = session;
    fields.disabled = true;
    try {
      const { loadEditablePdf } = await import('./edit-pdf');
      const pdf = await loadEditablePdf(file, signal);
      checkPageCount(pdf.getPageCount(), 30);
      const bindings = await formControls(pdf);
      signal.throwIfAborted();
      clearResult();
      pickError.textContent = error.textContent = status.textContent = '';
      fields.querySelectorAll('.fill-control').forEach((control) => control.remove());
      fields.append(...bindings.map(({ control }) => control));
      documentForm = { file, pdf, bindings };
      workspace.hidden = false;
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      void renderFilePreview(preview, meta, [file], locale);
      root.querySelector<HTMLElement>('[data-title]')?.focus();
    } catch (cause) {
      if (!signal.aborted) {
        (workspace.hidden ? pickError : error).textContent = cause instanceof ToolError ? cause.message : 'This form could not be opened. Try another PDF.';
      }
    } finally {
      if (!signal.aborted) fields.disabled = false;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!documentForm || fields.disabled) return;
    const { file, pdf, bindings } = documentForm;
    const { signal } = session;
    clearResult();
    fields.disabled = true;
    error.textContent = '';
    status.textContent = 'Saving form…';
    try {
      for (const { apply } of bindings) apply();
      const { savePdf } = await import('./edit-pdf');
      artifact = await savePdf(pdf, `${pdfStem(file.name)}-filled.pdf`, signal);
      url = URL.createObjectURL(artifact.blob);
      download.href = url;
      download.download = artifact.filename;
      share.hidden = !canShareResult(artifact);
      result.hidden = false;
      status.textContent = 'Your filled PDF is ready.';
    } catch {
      if (!signal.aborted) {
        status.textContent = '';
        error.textContent = 'The form could not be saved. Check the values for unsupported characters or choose a different PDF.';
      }
    } finally {
      if (!signal.aborted) fields.disabled = false;
    }
  });

  share.addEventListener('click', () => { if (artifact) openShareResult(artifact); });
  form.addEventListener('input', () => { clearResult(); status.textContent = error.textContent = ''; });
  choose.disabled = false;
  choose.addEventListener('click', () => picker.click());
  root.querySelector('[data-replace]')?.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    if (picker.files?.length) void select(picker.files[0]);
    picker.value = '';
  });
  drop.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      drop.setAttribute('data-over', '');
    }
  });
  drop.addEventListener('dragleave', () => drop.removeAttribute('data-over'));
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.removeAttribute('data-over');
    if (event.dataTransfer?.files.length) void select(event.dataTransfer.files[0]);
  });
  document.querySelector('[data-app-reset]')?.addEventListener('click', () => { reset(true); choose.focus(); });
  window.addEventListener('pagehide', () => reset());
}
