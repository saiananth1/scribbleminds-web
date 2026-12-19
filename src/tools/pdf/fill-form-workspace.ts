import { attachEditorExportActions } from './editor-export-actions';
import { fileSize } from '../../i18n';
import type { PDFDict, PDFDocument } from 'pdf-lib';
import type { Locale } from '../../i18n';
import { releaseFilePreview, renderFilePreview } from '../tool-workspace';
import { ToolError, type ToolResult } from '../types';
import { checkPageCount, pdfStem } from './pdf-files';

const maximumFileBytes = 10 * 1024 * 1024;

function selectField(options: readonly { value: string; label: string }[], value: string) {
  const input = document.createElement('select');
  input.add(new Option('Choose an option', ''));
  const seen = new Set<string>();
  for (const option of options) {
    if (seen.has(option.value)) continue;
    seen.add(option.value);
    input.add(new Option(option.label, option.value));
  }
  // Keep an authored value that is missing from the option list instead of losing it.
  if (value && !seen.has(value)) input.add(new Option(value, value));
  input.value = value;
  return input;
}

async function formControls(pdf: PDFDocument) {
  const { PDFArray, PDFCheckBox, PDFDict, PDFDropdown, PDFHexString, PDFName, PDFRadioGroup, PDFString, PDFTextField } = await import('pdf-lib');
  const acroForm = pdf.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (!acroForm || acroForm.has(PDFName.of('XFA'))) {
    throw new ToolError('Choose a PDF with standard interactive form fields.');
  }
  const bindings: { control: HTMLDivElement; apply: () => void }[] = [];
  const skipped: { name: string; reason: string }[] = [];
  const names = new Set<string>();

  /** Humanize cryptic internal names ("applicant_name", "firstName") for the side panel. */
  function humanize(name: string): string {
    const spaced = name
      .replace(/[_\-\.]+/g, ' ')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();
    if (!spaced) return name;
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  }

  /** Field alternate name (TU tooltip) from the field or widget dictionaries, if the author provided one. */
  function tooltip(field: { acroField: { dict: PDFDict; getWidgets(): { dict?: PDFDict }[] } }): string | undefined {
    const decode = (value: unknown) => {
      const text = (value as { decodeText?: () => string } | undefined)?.decodeText?.();
      return text?.trim() ? text.trim() : undefined;
    };
    try {
      const direct = decode(field.acroField.dict.lookupMaybe(PDFName.of('TU'), PDFString, PDFHexString));
      if (direct) return direct;
      for (const widget of field.acroField.getWidgets()) {
        const nested = widget.dict ? decode(widget.dict.lookupMaybe(PDFName.of('TU'), PDFString, PDFHexString)) : undefined;
        if (nested) return nested;
      }
    } catch {
      // A malformed tooltip never blocks the field itself.
    }
    return undefined;
  }

  /**
   * /Opt entries can be [export display] pairs. The select shows display text
   * but must save export values; pdf-lib's getOptions() only returns display.
   */
  function dropdownOptions(field: { acroField: { dict: PDFDict }; getOptions(): string[] }): { value: string; label: string }[] {
    const options: { value: string; label: string }[] = [];
    const opt = field.acroField.dict.lookup(PDFName.of('Opt'));
    const textOf = (object: unknown) => object instanceof PDFString || object instanceof PDFHexString ? object.decodeText() : '';
    if (opt instanceof PDFArray) {
      for (let index = 0; index < opt.size(); index += 1) {
        const entry = opt.lookup(index);
        if (entry instanceof PDFArray) {
          const exported = textOf(entry.lookup(0));
          const shown = entry.size() > 1 ? textOf(entry.lookup(1)) || exported : exported;
          options.push({ value: exported, label: shown });
        } else {
          const text = textOf(entry);
          if (text) options.push({ value: text, label: text });
        }
      }
    }
    if (options.length) return options;
    return field.getOptions().map(option => ({ value: option, label: option }));
  }

  for (const field of pdf.getForm().getFields()) {
    const name = field.getName();
    if (field.isReadOnly()) {
      skipped.push({ name, reason: 'read-only' });
      continue;
    }
    if (!field.acroField.getWidgets().length) {
      skipped.push({ name, reason: 'has no visible widget' });
      continue;
    }
    if (names.has(name)) {
      skipped.push({ name, reason: 'duplicate field name' });
      continue;
    }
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
    } else if (field instanceof PDFDropdown && !field.isMultiselect()) {
      const current = field.getSelected()[0] ?? '';
      const select = selectField(dropdownOptions(field), current);
      input = select;
      apply = () => {
        const value = field.getSelected()[0] ?? '';
        if (value === select.value) return;
        if (select.value) field.select(select.value);
        else field.clear();
      };
    } else if (field instanceof PDFRadioGroup) {
      const current = field.getSelected() ?? '';
      const select = selectField(field.getOptions().map(option => ({ value: option, label: option })), current);
      input = select;
      apply = () => {
        const value = field.getSelected() ?? '';
        if (value === select.value) return;
        if (select.value) field.select(select.value);
        else field.clear();
      };
    } else {
      skipped.push({ name, reason: 'unsupported control type' });
      continue;
    }
    names.add(name);
    const control = document.createElement('div');
    control.className = 'fill-control';
    input.id = `fillable-field-${bindings.length}`;
    // Labelling assistance: prefer the author's alternate (tooltip) name,
    // fall back to a humanized internal name, and always keep the raw name
    // visible so side-panel fields map to the page unambiguously.
    const friendly = tooltip(field) ?? humanize(name);
    label.htmlFor = input.id;
    label.textContent = friendly;
    label.title = `PDF field: ${name}`;
    control.append(label, input);
    if (friendly !== name) {
      const mapping = document.createElement('small');
      mapping.className = 'fill-field-name';
      mapping.textContent = `PDF field: ${name}`;
      control.append(mapping);
    }
    bindings.push({ control, apply });
  }
  if (!bindings.length) throw new ToolError('This PDF has no supported editable fields.');
  if (bindings.length > 200) throw new ToolError('Choose a PDF with no more than 200 supported fields.');
  return { bindings, skipped };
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
  const startOver = root.querySelector<HTMLButtonElement>('[data-start-over]')!;
  const skipped = root.querySelector<HTMLElement>('[data-skipped]')!;
  const isApp = document.body.classList.contains('app-shell');
  let session = new AbortController();
  let documentForm: { file: File; pdf: PDFDocument; bindings: { apply: () => void }[] } | undefined;
  let artifact: ToolResult | undefined;
  let url: string | undefined;

  const exportActions = attachEditorExportActions({
    container: result,
    anchor: download,
    status,
    error,
    isBusy: () => fields.disabled,
    onDelete: () => {
      reset(true);
      choose.focus();
    },
  });

  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    artifact = undefined;
    exportActions.clear();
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
    skipped.textContent = '';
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
      const { bindings, skipped: unsupported } = await formControls(pdf);
      signal.throwIfAborted();
      clearResult();
      pickError.textContent = error.textContent = status.textContent = '';
      fields.querySelectorAll('.fill-control').forEach((control) => control.remove());
      fields.append(...bindings.map(({ control }) => control));
      if (unsupported.length) {
        const details = unsupported.map(({ name, reason }) => `${name} (${reason})`).join('; ');
        skipped.textContent = `${unsupported.length} unsupported ${unsupported.length === 1 ? 'field was' : 'fields were'} skipped and left unchanged: ${details}.`;
      } else {
        skipped.textContent = '';
      }
      documentForm = { file, pdf, bindings };
      workspace.hidden = false;
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      void renderFilePreview(preview, meta, [file], locale);
      root.querySelector<HTMLElement>('[data-title]')?.focus({ preventScroll: true });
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
      result.hidden = false;
      status.textContent = '';
      download.title = artifact.filename;
      result.querySelector('[data-summary]')!.textContent = `Form saved · ${fileSize(artifact.blob.size, locale)}`;
      exportActions.setResult(artifact.blob, artifact.filename);
      void renderFilePreview(preview, meta, [new File([artifact.blob], artifact.filename, { type: 'application/pdf' })], locale);
      download.focus();
    } catch {
      if (!signal.aborted) {
        status.textContent = '';
        error.textContent = 'The form could not be saved. Check the values for unsupported characters or choose a different PDF.';
      }
    } finally {
      if (!signal.aborted) fields.disabled = false;
    }
  });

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
  startOver.addEventListener('click', () => { reset(true); choose.focus(); });
  document.querySelector('[data-app-reset]')?.addEventListener('click', () => { reset(true); choose.focus(); });
  window.addEventListener('pagehide', () => reset());
}
