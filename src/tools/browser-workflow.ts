import { fileSize, messages, type Locale } from '../i18n';
import { loadProcessor } from './processor-loader';
import { clearPreviewComparison, hideGenericWorkspace, renderFilePreview, setPreviewComparison, showGenericWorkspace } from './tool-workspace';
import { ToolError, type FieldValue, type FileGroup, type ToolResult } from './types';
import { describeGroup, pageNumbers } from './pdf/page-ranges';
import { splitEveryN, splitPerFileError } from './pdf/split-groups';
import { createZipArchive, zipFilename } from './zip';
import { compressContinueTargets, continueHref, continueTargetsFor, isThumbnailRenderable } from './continue-links';
import { renderCompressContinue, renderCompressResult, renderStandardResult } from './pdf/compress-result';
import { deltaPercent, fileStem, summarizeResults } from './result-summary';

interface WorkflowConfig {
  slug: string;
  locale: Locale;
  groups: readonly (FileGroup & { formats: string })[];
  maxTotalBytes: number;
  download: string;
  success: string;
  processorMessages: Record<string, string>;
}

interface ValidationIssue {
  control: HTMLElement;
  label: string;
}

const passwordMismatchMessage = 'Passwords do not match. Re-enter the same password in both fields.';

function passwordPair(form: HTMLFormElement) {
  const password = form.querySelector<HTMLInputElement>('input[name="password"]');
  const confirm = form.querySelector<HTMLInputElement>('input[name="confirm-password"]');
  return password && confirm ? { password, confirm } : undefined;
}

function passwordsMatch(pair: { password: HTMLInputElement; confirm: HTMLInputElement }) {
  return !pair.password.value || !pair.confirm.value || pair.password.value === pair.confirm.value;
}

function matchesAccept(file: File, accept: readonly string[]) {
  return accept.some((value) => {
    const token = value.toLowerCase();
    if (token.startsWith('.')) return file.name.toLowerCase().endsWith(token);
    if (token.endsWith('/*')) return file.type.toLowerCase().startsWith(token.slice(0, -1));
    return file.type.toLowerCase() === token;
  });
}

function createJob() {
  const controller = new AbortController();
  const callbacks = new Set<() => void>();
  let disposed = false;

  const cleanup = (release: () => void) => {
    try {
      release();
    } catch (error) {
      console.error('Failed to release processing resources', error);
    }
  };

  return {
    signal: controller.signal,
    onDispose(release: () => void) {
      if (disposed) cleanup(release);
      else callbacks.add(release);
    },
    abort() { controller.abort(); },
    dispose() {
      disposed = true;
      for (const release of callbacks) cleanup(release);
      callbacks.clear();
    },
  };
}

function sizedFile(filename: string, size: number, locale: Locale, exactSize = false) {
  const name = document.createElement('span');
  name.textContent = filename;
  const metadata = document.createElement('small');
  metadata.textContent = exactSize
    ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'byte', unitDisplay: 'long' }).format(size)
    : fileSize(size, locale);
  const file = document.createElement('div');
  file.append(name, ' · ', metadata);
  return file;
}

function showUnlockedPreview(form: HTMLFormElement, outputs: readonly ToolResult[], locale: Locale) {
  const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
  const meta = form.querySelector<HTMLElement>('[data-generic-meta]');
  const [first] = outputs;
  if (!stage || !meta || !first) return;
  const file = new File([first.blob], first.filename, { type: first.blob.type || 'application/pdf' });
  void renderFilePreview(stage, meta, [file], locale).catch(() => {
    // Keep the downloaded result even if the preview cannot render.
  });
}

export function attachBrowserWorkflow(form: HTMLFormElement) {
  const config: WorkflowConfig = JSON.parse(form.dataset.browserTool!);
  const copy = messages(config.locale);
  const text = copy.tool;
  const status = form.querySelector<HTMLElement>('[data-status]')!;
  const errorSummary = form.querySelector<HTMLElement>('[data-error-summary]')!;
  const error = form.querySelector<HTMLElement>('[data-error]')!;
  const errorLinks = form.querySelector<HTMLUListElement>('[data-error-links]')!;
  const controls = form.querySelector<HTMLFieldSetElement>('[data-controls]')!;
  const run = form.querySelector<HTMLButtonElement>('[data-run]')!;
  const result = form.querySelector<HTMLElement>('[data-results]')!;
  const ready = result.querySelector<HTMLElement>('[data-pdf-ready]');
  const resultList = form.querySelector<HTMLUListElement>('[data-result-list]')!;
  const summary = document.createElement('p');
  summary.className = 'result-summary';
  summary.setAttribute('data-result-summary', '');
  summary.hidden = true;
  result.insertBefore(summary, resultList);
  const zipRow = document.createElement('div');
  zipRow.className = 'result-zip';
  zipRow.hidden = true;
  const zipButton = document.createElement('button');
  zipButton.type = 'button';
  zipButton.className = 'button secondary';
  zipButton.textContent = text.downloadAll;
  zipButton.setAttribute('aria-label', text.downloadAll);
  zipRow.append(zipButton);
  result.insertBefore(zipRow, resultList);
  const resetRow = document.createElement('div');
  resetRow.className = 'result-reset';
  resetRow.hidden = true;
  const startOver = document.createElement('button');
  startOver.type = 'button';
  startOver.className = 'button secondary';
  startOver.textContent = text.startOver;
  resetRow.append(startOver);
  const continueNav = document.createElement('nav');
  continueNav.className = 'result-continue';
  continueNav.setAttribute('data-result-continue', '');
  continueNav.setAttribute('aria-label', text.continueHeading);
  continueNav.hidden = true;
  result.append(continueNav);
  result.append(resetRow);
  const preview = form.querySelector('image-preview');
  const idleRunLabel = run.textContent;
  const options = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-option] input, [data-option] select')];

  const splitAssist = config.slug === 'split-pdf' ? form.querySelector<HTMLElement>('[data-split-assist]') : undefined;
  const modeSelect = splitAssist ? form.querySelector<HTMLSelectElement>('[name="mode"]') : undefined;
  const rangesInput = splitAssist ? form.querySelector<HTMLInputElement>('[name="ranges"]') : undefined;
  const perInput = splitAssist ? form.querySelector<HTMLInputElement>('[name="per"]') : undefined;
  const splitPreview = splitAssist?.querySelector<HTMLElement>('[data-split-preview]');
  const splitBreaks = splitAssist?.querySelector<HTMLElement>('[data-split-breaks]');
  const splitBreaksNote = splitAssist?.querySelector<HTMLElement>('[data-split-breaks-note]');
  const rangesOption = rangesInput?.closest<HTMLElement>('[data-option]');
  const perOption = perInput?.closest<HTMLElement>('[data-option]');
  let splitPageCount = 0;
  let splitBreaksState: boolean[] = [];
  let splitGeneration = 0;
  let splitSyncing = false;
  // Ticket 14 conditional fields: watermark text vs logo mode, and blur extra
  // boxes gated by their include boxes. Disabled controls skip HTML validation
  // but their values are still collected; the processor ignores the inactive set.
  const watermarkMode = form.querySelector<HTMLSelectElement>('select[name="watermark-mode"]');
  const logoGroup = form.querySelector<HTMLElement>('[data-group="logo"]');
  const watermarkTextNames = ['text', 'position', 'text-color', 'text-size'];
  const watermarkLogoNames = ['logo-corner', 'logo-size'];
  const blurToggles = [...form.querySelectorAll<HTMLInputElement>('input[name="include-second"], input[name="include-third"]')];
  function syncConditionalFields() {
    if (watermarkMode) {
      const logo = watermarkMode.value === 'logo';
      for (const name of watermarkTextNames) {
        form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.toggleAttribute('disabled', logo);
      }
      for (const name of watermarkLogoNames) {
        form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.toggleAttribute('disabled', !logo);
      }
      if (logoGroup) logoGroup.hidden = !logo;
    }
    for (const toggle of blurToggles) {
      const suffix = toggle.name === 'include-second' ? '-2' : '-3';
      for (const name of [`left${suffix}`, `top${suffix}`, `area-width${suffix}`, `area-height${suffix}`]) {
        form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.toggleAttribute('disabled', !toggle.checked);
      }
    }
  }
  syncConditionalFields();
  watermarkMode?.addEventListener('input', syncConditionalFields);
  for (const toggle of blurToggles) toggle.addEventListener('input', syncConditionalFields);

  const fileGroups = config.groups.map((schema) => {
    const root = form.querySelector<HTMLFieldSetElement>(`[data-group="${schema.id}"]`)!;
    return {
      schema,
      files: [] as File[],
      label: root.querySelector('legend')!.textContent ?? '',
      zone: root.querySelector<HTMLElement>('[data-drop-zone]')!,
      input: root.querySelector<HTMLInputElement>('[data-file]')!,
      choose: root.querySelector<HTMLButtonElement>('[data-choose]')!,
      error: root.querySelector<HTMLElement>('[data-group-error]')!,
      selection: root.querySelector<HTMLElement>('[data-selection]')!,
      list: root.querySelector<HTMLUListElement>('[data-files]')!,
      clear: root.querySelector<HTMLButtonElement>('[data-clear]')!,
    };
  });

  let active: ReturnType<typeof createJob> | undefined;
  const urls = new Set<string>();
  let resultsReady = false;
  let lastOutputs: ToolResult[] = [];
  let lastInputs: { name: string; size: number }[] = [];

  function clearResult() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    resultList.replaceChildren();
    result.hidden = true;
    summary.hidden = true;
    zipRow.hidden = true;
    zipButton.className = 'button secondary';
    continueNav.replaceChildren();
    continueNav.classList.remove('compress-continue');
    continueNav.hidden = true;
    resetRow.hidden = true;
    resultsReady = false;
    lastOutputs = [];
    lastInputs = [];
    run.removeAttribute('data-converted');
    status.textContent = '';
    const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
    if (stage) clearPreviewComparison(stage);
  }

  function clearSummary() {
    error.textContent = '';
    errorLinks.replaceChildren();
    errorLinks.hidden = true;
    errorSummary.removeAttribute('data-visible');
  }

  function reportError(message: string, issues: ValidationIssue[] = []) {
    errorSummary.setAttribute('data-visible', '');
    error.textContent = message;
    for (const issue of issues) {
      const line = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${issue.control.id}`;
      link.textContent = issue.label;
      link.addEventListener('click', () => issue.control.focus());
      line.append(link);
      errorLinks.append(line);
    }
    if (issues.length) {
      errorLinks.hidden = false;
      errorSummary.focus();
    }
  }

  function setBusy(busy: boolean) {
    controls.disabled = busy;
    run.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
    if (idleRunLabel) run.textContent = busy ? text.processing : idleRunLabel;
  }

  // The mixed converter retains its upload limit for images and PDFs.
  function uncappedCsv(file: File) {
    return config.slug === 'pdf-converter' && /\.csv$/i.test(file.name) && file.type !== 'application/pdf';
  }

  function totalWith(group: (typeof fileGroups)[number], files: readonly File[]) {
    if (files.length === 1 && uncappedCsv(files[0])) return '';
    const total = fileGroups.flatMap((item) => item === group ? [...files] : item.files)
      .reduce((sum, file) => sum + file.size, 0);
    return total > config.maxTotalBytes ? text.totalTooLarge(fileSize(config.maxTotalBytes, config.locale)) : '';
  }

  // The hero (and its Clear button) is hidden inside the workspace; keep Clear reachable.
  function syncClearPlacement() {
    const toolbar = form.querySelector<HTMLElement>('.preview-toolbar');
    const workspace = document.body.classList.contains('tool-workspace-active')
      && !document.body.classList.contains('app-empty');
    for (const group of fileGroups) {
      if (group.files.length && workspace && toolbar) {
        group.clear.classList.add('workspace-clear');
        if (group.clear.parentElement !== toolbar) toolbar.append(group.clear);
      } else if (group.clear.parentElement !== group.selection) {
        group.clear.classList.remove('workspace-clear');
        group.selection.append(group.clear);
      }
    }
  }

  function selectFiles(group: (typeof fileGroups)[number], files: File[]) {
    clearSummary();
    clearResult();

    const { schema } = group;
    let issue = files.length > schema.maxFiles ? text.maxFiles(schema.maxFiles) : '';
    for (const file of files) {
      if (issue) break;
      if (!matchesAccept(file, schema.accept)) issue = text.wrongType(file.name, schema.formats);
      else if (!file.size) issue = text.empty(file.name);
      else if (file.size > schema.maxFileBytes && !uncappedCsv(file)) issue = text.fileTooLarge(file.name, fileSize(schema.maxFileBytes, config.locale));
    }
    issue ||= totalWith(group, files);
    group.error.textContent = issue;
    if (issue) {
      group.choose.setAttribute('aria-invalid', 'true');
      form.dispatchEvent(new CustomEvent('tool-files', { detail: [...group.files] }));
      if (document.body.classList.contains('tool-workspace-active')) reportError(issue);
      return;
    }
    group.choose.removeAttribute('aria-invalid');

    group.files = files;
    group.list.replaceChildren(...files.map((file) => {
      const row = document.createElement('li');
      row.append(sizedFile(file.name, file.size, config.locale));
      return row;
    }));
    group.selection.hidden = !files.length;
    if (group.schema.id === 'image') preview?.dispatchEvent(new CustomEvent('image-selection', { detail: files[0] }));
    form.dispatchEvent(new CustomEvent('tool-files', { detail: [...files] }));
    status.textContent = files.length > 1 ? text.selectedCount(files.length) : '';

    if (form.hasAttribute('data-converter-workspace')) {
      void import('./converter-workspace').then(({ hideConverterWorkspace, showConverterWorkspace }) => {
        if (files.length) void showConverterWorkspace(form, files[0]);
        else hideConverterWorkspace(form);
        syncClearPlacement();
      });
    } else {
      const populated = fileGroups.find((item) => item.files.length);
      if (populated) showGenericWorkspace(form, populated.files);
      else hideGenericWorkspace(form);
      syncClearPlacement();
    }
    if (splitAssist) {
      splitGeneration += 1;
      splitPageCount = 0;
      splitBreaksState = [];
      if (splitPreview) {
        splitPreview.textContent = '';
        splitPreview.removeAttribute('data-error');
      }
      if (files.length) {
        splitAssist.hidden = false;
        updateSplitUI();
        void refreshSplitCount(files[0]);
      } else {
        splitAssist.hidden = true;
        updateSplitUI();
      }
    }
  }

  function markOption(control: HTMLInputElement | HTMLSelectElement, message: string) {
    const inline = control.closest('[data-option]')!.querySelector<HTMLElement>('[data-option-error]')!;
    inline.hidden = !message;
    inline.textContent = message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }

  function splitGroupsFor(mode: string, raw: string, perValue: string, count: number): { groups: number[][]; error?: string } {
    if (mode === 'every-n') {
      const typed = Number(perValue);
      const per = Math.floor(typed);
      if (!Number.isSafeInteger(per) || per < 1 || typed !== per) {
        return { groups: [], error: splitPerFileError };
      }
      return { groups: splitEveryN(count, per) };
    }
    if (mode !== 'ranges') {
      return { groups: Array.from({ length: count }, (_, index) => [index + 1]) };
    }
    if (!raw.trim()) return { groups: [] };
    try {
      return { groups: raw.split(';').map((group) => pageNumbers(group, count)) };
    } catch (cause) {
      return { groups: [], error: cause instanceof ToolError ? cause.message : text.failed };
    }
  }

  function splitBreaksToRanges(): string {
    const groups: number[][] = [];
    let start = 1;
    for (const [index, pressed] of splitBreaksState.entries()) {
      if (pressed) {
        groups.push(Array.from({ length: index + 2 - start }, (_, offset) => start + offset));
        start = index + 2;
      }
    }
    groups.push(Array.from({ length: splitPageCount - start + 1 }, (_, offset) => start + offset));
    return groups.map((group) => (group.length === 1 ? String(group[0]) : `${group[0]}–${group[group.length - 1]}`)).join('; ');
  }

  function paintSplitBreaks() {
    if (!splitBreaks || !modeSelect || !rangesInput) return;
    splitBreaks.replaceChildren(...splitBreaksState.map((pressed, index) => {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'button secondary';
      toggle.textContent = `${pressed ? '✓ ' : ''}Break after page ${index + 1}`;
      toggle.setAttribute('aria-pressed', String(pressed));
      toggle.setAttribute('aria-label', `Break after page ${index + 1}`);
      toggle.addEventListener('click', () => {
        splitBreaksState[index] = !splitBreaksState[index];
        splitSyncing = true;
        modeSelect.value = 'ranges';
        rangesInput.value = splitBreaksToRanges();
        // Run the normal option-input path so stale results and the run button reset.
        rangesInput.dispatchEvent(new Event('input', { bubbles: true }));
        splitSyncing = false;
        paintSplitBreaks();
        updateSplitUI();
      });
      return toggle;
    }));
  }

  function renderSplitBreaks() {
    if (!splitBreaks || !splitBreaksNote) return;
    splitBreaks.replaceChildren();
    splitBreaksNote.hidden = true;
    if (!splitPageCount) {
      splitBreaksNote.textContent = 'Preview unavailable. Check that the PDF is readable or password-protected.';
      splitBreaksNote.hidden = false;
      return;
    }
    if (splitPageCount < 2) {
      splitBreaksNote.textContent = 'This file has 1 page.';
      splitBreaksNote.hidden = false;
      return;
    }
    if (splitPageCount > 30) {
      splitBreaksNote.textContent = 'This PDF has more than 30 previewed pages — type custom ranges instead.';
      splitBreaksNote.hidden = false;
      return;
    }
    splitBreaksState = Array.from({ length: splitPageCount - 1 }, () => false);
    paintSplitBreaks();
  }

  function updateSplitUI() {
    if (!splitAssist || !modeSelect || !rangesInput || !perInput || !splitPreview) return;
    const mode = modeSelect.value;
    if (rangesOption) rangesOption.hidden = mode !== 'ranges';
    if (perOption) perOption.hidden = mode !== 'every-n';
    splitPreview.removeAttribute('data-error');
    if (!splitPageCount) {
      splitPreview.textContent = '';
      return;
    }
    const { groups, error } = splitGroupsFor(mode, rangesInput.value, perInput.value, splitPageCount);
    if (error) {
      splitPreview.textContent = error;
      splitPreview.setAttribute('data-error', '');
      markOption(mode === 'ranges' ? rangesInput : perInput, error);
      if (mode !== 'ranges') markOption(rangesInput, '');
      if (mode !== 'every-n') markOption(perInput, '');
      return;
    }
    markOption(rangesInput, '');
    markOption(perInput, '');
    if (!groups.length) {
      splitPreview.textContent = 'Enter ranges like 1–3; 6 to preview each output file.';
      return;
    }
    const shown = groups.slice(0, 6).map((numbers, index) => `File ${index + 1}: ${describeGroup(numbers)}`);
    const rest = groups.length > 6 ? ` … and ${groups.length - 6} more` : '';
    const total = `${groups.length} ${groups.length === 1 ? 'file' : 'files'}`;
    splitPreview.textContent = `Outputs: ${total} — ${shown.join(' · ')}${rest}`;
  }

  async function refreshSplitCount(file: File) {
    const generation = ++splitGeneration;
    try {
      const { openLocalPdf } = await import('./pdf/local-pdf');
      const doc = await openLocalPdf(file);
      try {
        if (generation !== splitGeneration) return;
        splitPageCount = doc.pageCount;
      } finally {
        await doc.close().catch(() => {});
      }
    } catch {
      if (generation !== splitGeneration) return;
      splitPageCount = 0;
    }
    if (generation !== splitGeneration) return;
    renderSplitBreaks();
    updateSplitUI();
  }

  if (splitAssist && modeSelect && rangesInput && perInput) {
    for (const control of [modeSelect, rangesInput, perInput]) {
      control.addEventListener('input', () => {
        if (!splitSyncing) {
          if (control === rangesInput || (control === modeSelect && modeSelect.value !== 'ranges')) {
            if (splitBreaksState.some(Boolean)) {
              splitBreaksState = splitBreaksState.map(() => false);
              paintSplitBreaks();
            }
          }
        }
        updateSplitUI();
      });
    }
    updateSplitUI();
  }

  function renderResults(outputs: readonly ToolResult[]) {
    if (!outputs.length || outputs.some(({ blob, filename }) =>
      !(blob instanceof Blob) || !blob.size || !filename.trim() || /[/\\\x00-\x1f]/.test(filename)
    )) throw new Error('Invalid tool result');

    lastOutputs = outputs.map((output) => ({ ...output }));
    lastInputs = fileGroups.flatMap((group) => group.files.map((file) => ({ name: file.name, size: file.size })));
    if (ready) {
      const allPdf = outputs.every(item => /\.pdf$/i.test(item.filename));
      ready.querySelector('.wb-stamp-title')!.textContent = allPdf
        ? outputs.length === 1 ? 'PDF ready' : 'PDFs ready'
        : outputs.length === 1 ? 'File ready' : 'Files ready';
      const total = outputs.reduce((bytes, item) => bytes + item.blob.size, 0);
      ready.querySelector('[data-output-size]')!.textContent = outputs.length > 1
        ? `${outputs.length} files · ${fileSize(total, config.locale)}`
        : config.slug === 'compress-pdf' ? '' : fileSize(total, config.locale);
    }
    const singleInSingleOut = lastOutputs.length === 1 && lastInputs.length === 1;
    const isCompressSingle = config.slug === 'compress-pdf' && singleInSingleOut;
    if (isCompressSingle) {
      renderCompressResult(
        resultList,
        {
          form,
          locale: config.locale,
          downloadLabel: config.download,
          isApp: window.location.pathname.startsWith('/app/') || document.body.classList.contains('app-shell'),
          status,
          urls,
          isBusy: () => Boolean(active),
          clearSummary,
          clearStaleResult: clearResult,
          invokeStartOver: () => startOver.click(),
          reportError: (message) => reportError(message),
        },
        lastInputs[0],
        lastOutputs[0],
      );
      // Fall through to generic summary/zip/continue/reset so existing
      // compress contracts (Start over, etc.) stay intact.
    }
    if (singleInSingleOut && config.slug !== 'compress-pdf' && config.slug !== 'compress-image' && config.slug !== 'pdf-converter' && config.slug !== 'split-pdf') {
      const [single] = lastOutputs;
      const isPdfOutput = single.blob.type === 'application/pdf' || single.filename.toLowerCase().endsWith('.pdf');
      if (isPdfOutput) {
      renderStandardResult(
        resultList,
        {
          form,
          locale: config.locale,
          downloadLabel: config.download,
          isApp: window.location.pathname.startsWith('/app/') || document.body.classList.contains('app-shell'),
          status,
          urls,
          isBusy: () => Boolean(active),
          clearSummary,
          clearStaleResult: clearResult,
          invokeStartOver: () => startOver.click(),
          reportError: (message) => reportError(message),
        },
        lastInputs[0],
        lastOutputs[0],
      );
      // Rich card owns the summary + continue list; keep the generic
      // Start over row visible so existing tests/keyboard flows keep working.
      summary.hidden = true;
      zipRow.hidden = true;
      continueNav.replaceChildren();
      continueNav.hidden = true;
      resetRow.hidden = false;
      result.hidden = false;
      resultsReady = true;
      run.setAttribute('data-converted', 'true');
      status.textContent = ready ? '' : config.success;
      if (config.slug === 'unlock-pdf' || form.querySelector('[data-generic-preview] .converter-preview-placeholder')) {
        showUnlockedPreview(form, lastOutputs, config.locale);
      }
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
      }
    }
    if (!isCompressSingle) {
    const isMultiPdf = Boolean(ready && outputs.length > 1);
    for (const { blob, filename, exactSize, dimensions, note, notice } of outputs) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.className = isMultiPdf ? 'button secondary' : 'button';
      link.textContent = config.download;
      link.setAttribute('aria-label', `${config.download} ${filename}`);
      const url = URL.createObjectURL(blob);
      urls.add(url);
      link.href = url;
      link.download = filename;
      const file = sizedFile(filename, blob.size, config.locale, exactSize);
      if (dimensions) {
        const detail = document.createElement('small');
        const number = new Intl.NumberFormat(config.locale);
        detail.textContent = copy.imagePreview.dimensions(
          number.format(dimensions.width), number.format(dimensions.height),
        );
        file.append(' · ', detail);
      }
      if (config.slug === 'compress-image' && lastInputs.length === 1 && outputs.length === 1) {
        const inputSize = lastInputs[0].size;
        const signed = deltaPercent(inputSize, blob.size);
        const ratio = inputSize > 0 ? blob.size / inputSize : 1;
        const fill = Math.min(100, Math.max(2, Math.round(ratio * 100)));
        const card = document.createElement('div');
        card.className = 'compress-card';
        const sizes = document.createElement('p');
        sizes.className = 'compress-sizes';
        const label = document.createElement('span');
        label.className = 'compress-label';
        label.textContent = 'Compressed';
        const measured = document.createElement('strong');
        measured.textContent = fileSize(blob.size, config.locale);
        const struck = document.createElement('s');
        struck.textContent = fileSize(inputSize, config.locale);
        struck.setAttribute('aria-label', `Original size ${fileSize(inputSize, config.locale)}`);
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
        file.append(card);
      }
      if (isThumbnailRenderable(blob.type)) {
        const image = document.createElement('img');
        image.className = 'result-image';
        image.alt = copy.imagePreview.resultAlt;
        image.src = url;
        file.append(image);
        const stage = form.querySelector<HTMLElement>('[data-generic-preview]');
        const original = fileGroups[0]?.files[0];
        if (stage && lastInputs.length === 1 && outputs.length === 1) {
          const beforeUrl = original && isThumbnailRenderable(original.type) ? URL.createObjectURL(original) : undefined;
          if (beforeUrl) urls.add(beforeUrl);
          setPreviewComparison(stage, {
            beforeUrl,
            afterUrl: url,
            beforeAlt: original?.name ?? copy.imagePreview.originalAlt,
            afterAlt: 'Main preview of the finished image',
          });
        }
      }
      if (note) {
        const line = document.createElement('p');
        line.className = 'result-note';
        line.textContent = note;
        file.append(line);
      }
      if (notice) {
        const callout = document.createElement('p');
        callout.className = 'result-notice';
        const message = document.createElement('span');
        message.textContent = notice;
        const dismiss = document.createElement('button');
        dismiss.type = 'button';
        dismiss.className = 'button secondary result-notice-dismiss';
        dismiss.textContent = text.dismiss;
        dismiss.addEventListener('click', () => callout.remove());
        callout.append(message, dismiss);
        file.append(callout);
      }
      const actions = document.createElement('div');
      actions.className = 'result-actions';
      actions.append(link);
      link.title = filename;
      if (!ready || outputs.length > 1 || note || notice || dimensions || isThumbnailRenderable(blob.type)) row.append(file);
      row.append(actions);
      resultList.append(row);
    }
    }
    summary.hidden = !!ready || lastOutputs.length === 1;
    if (!summary.hidden) {
      summary.textContent = summarizeResults(
        config.locale, lastInputs,
        lastOutputs.map(({ blob, filename }) => ({ name: filename, size: blob.size })),
      );
    }
    if (lastOutputs.length > 1) {
      zipButton.className = ready ? 'button' : 'button secondary';
      const suffix = config.slug === 'split-pdf' ? 'split' : 'pages';
      zipButton.onclick = () => void (async () => {
        zipButton.disabled = true;
        status.textContent = text.preparingZip;
        try {
          const entries = [];
          for (const { blob, filename } of lastOutputs) {
            entries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
          }
          const archive = createZipArchive(entries);
          const url = URL.createObjectURL(archive);
          urls.add(url);
          const stem = fileStem(lastInputs[0]?.name ?? lastOutputs[0].filename);
          const link = document.createElement('a');
          link.href = url;
          link.download = zipFilename(stem, suffix);
          document.body.append(link);
          link.click();
          link.remove();
          status.textContent = text.zipReady(lastOutputs.length);
        } catch {
          reportError(text.zipFailed);
          status.textContent = ready ? '' : config.success;
        } finally {
          zipButton.disabled = false;
        }
      })();
      zipRow.hidden = false;
    } else {
      zipRow.hidden = true;
    }
    const isApp = window.location.pathname.startsWith('/app/') || document.body.classList.contains('app-shell');
    // Compress renders its own spec'd "Or continue in" list inside the
    // result row (first five + Show more/less over every implemented PDF
    // tool with glyph tiles), so the generic nav stays hidden for it.
    if (config.slug === 'compress-pdf') {
      continueNav.replaceChildren();
      continueNav.classList.remove('compress-continue');
      continueNav.hidden = true;
    } else if (ready) {
      const targets = continueTargetsFor(lastOutputs).filter((target) => target.slug !== config.slug);
      const isImageOutput = Boolean(lastOutputs[0]?.blob.type.startsWith('image/'));
      const primarySlugs = new Set(targets.map((target) => target.slug));
      const more = isImageOutput
        ? []
        : compressContinueTargets.filter((target) => !primarySlugs.has(target.slug) && target.slug !== config.slug);
      renderCompressContinue(result, isApp, { nav: continueNav, primary: targets, more, exclude: config.slug });
      continueNav.hidden = false;
    } else {
      const targets = continueTargetsFor(lastOutputs).filter((target) => target.slug !== config.slug);
      continueNav.classList.remove('compress-continue');
      continueNav.replaceChildren();
      const heading = document.createElement('p');
      heading.className = 'result-continue-heading';
      heading.textContent = text.continueHeading;
      const links = document.createElement('ul');
      links.className = 'result-continue-list';
      for (const target of targets) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'button secondary';
        link.href = continueHref(target, isApp);
        link.textContent = target.label;
        link.setAttribute('aria-label', text.continueIn(target.label));
        item.append(link);
        links.append(item);
      }
      continueNav.append(heading, links);
      continueNav.hidden = false;
    }
    resetRow.hidden = false;
    result.hidden = false;
    resultsReady = true;
    run.setAttribute('data-converted', 'true');
    status.textContent = ready ? '' : config.success;
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  startOver.addEventListener('click', () => {
    if (active) return;
    form.reset();
    syncConditionalFields();
    for (const group of fileGroups) selectFiles(group, []);
    for (const option of options) markOption(option, '');
    clearSummary();
    clearResult();
    status.textContent = text.startOverDone;
    fileGroups[0]?.choose.focus();
  });

  for (const group of fileGroups) {
    group.choose.disabled = false;
    group.choose.addEventListener('click', () => group.input.click());
    group.input.addEventListener('change', () => {
      const files = [...(group.input.files ?? [])];
      group.input.value = '';
      if (!active && files.length) selectFiles(group, files);
    });
    group.clear.addEventListener('click', () => {
      selectFiles(group, []);
      group.choose.focus();
    });
    group.zone.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = active ? 'none' : 'copy';
      if (!active) group.zone.setAttribute('data-over', '');
    });
    group.zone.addEventListener('dragleave', (event) => {
      if (!(event.relatedTarget instanceof Node) || !group.zone.contains(event.relatedTarget)) {
        group.zone.removeAttribute('data-over');
      }
    });
    group.zone.addEventListener('drop', (event) => {
      event.preventDefault();
      group.zone.removeAttribute('data-over');
      if (!active && event.dataTransfer?.files.length) selectFiles(group, [...event.dataTransfer.files]);
    });
  }

  function handleOptionInput(event: Event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    clearSummary();
    clearResult();
    // The split preview already validates these fields on input.
    if (target !== rangesInput && target !== perInput) markOption(target, '');
    const pair = passwordPair(form);
    if (pair) markOption(pair.confirm, passwordsMatch(pair) ? '' : passwordMismatchMessage);
  }

  for (const option of options) {
    option.addEventListener('input', handleOptionInput);
    option.addEventListener('change', handleOptionInput);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (active) return;
    if (resultsReady) {
      status.textContent = text.resultsCurrent;
      return;
    }
    clearResult();
    clearSummary();

    // Reject invalid ranges before starting an async job. Otherwise a late
    // error can shift the submit button while the corrected range loses focus.
    if (splitPageCount && modeSelect && rangesInput && perInput) {
      const { error } = splitGroupsFor(modeSelect.value, rangesInput.value, perInput.value, splitPageCount);
      if (error) {
        const control = modeSelect.value === 'ranges' ? rangesInput : perInput;
        markOption(control, error);
        control.focus();
        return;
      }
    }

    const issues: ValidationIssue[] = [];
    for (const group of fileGroups) {
      const message = group.files.length < group.schema.minFiles ? text.minFiles(group.schema.minFiles) : '';
      group.error.textContent = message;
      if (message) {
        group.choose.setAttribute('aria-invalid', 'true');
        issues.push({ control: group.choose, label: group.label });
      } else group.choose.removeAttribute('aria-invalid');
    }
    for (const option of options) {
      if (option instanceof HTMLInputElement && option.type === 'radio' && !option.checked) continue;
      const message = option.validity.valid ? '' : option.validationMessage;
      markOption(option, message);
      if (message) issues.push({ control: option, label: option.labels?.[0]?.textContent?.trim() || option.name });
    }
    const pair = passwordPair(form);
    if (pair && !passwordsMatch(pair)) {
      markOption(pair.confirm, passwordMismatchMessage);
      issues.push({
        control: pair.confirm,
        label: pair.confirm.labels?.[0]?.textContent?.trim() || pair.confirm.name,
      });
    }
    if (issues.length) {
      reportError(text.fixFields, issues);
      return;
    }

    const files = Object.fromEntries(fileGroups.map(({ schema, files }) => [schema.id, [...files]]));
    const entries: [string, FieldValue][] = [];
    for (const option of options) {
      if (option instanceof HTMLInputElement) {
        if (option.type === 'checkbox') entries.push([option.name, option.checked]);
        else if (option.type === 'radio') { if (option.checked) entries.push([option.name, option.value]); }
        else if (option.type === 'number' || option.type === 'range') entries.push([option.name, option.value === '' ? null : option.valueAsNumber]);
        else entries.push([option.name, option.value]);
      } else entries.push([option.name, option.value]);
    }
    const fields = Object.fromEntries<FieldValue>(entries);

    const job = createJob();
    active = job;
    setBusy(true);
    preview?.dispatchEvent(new Event('image-processing'));
    status.textContent = config.slug === 'pdf-converter' ? 'Working…' : text.processing;

    try {
      const process = await loadProcessor(config.slug);
      job.signal.throwIfAborted();
      const warnings: string[] = [];
      const outputs = await process({
        ...job, files, fields, messages: config.processorMessages,
        onWarning: (message) => warnings.push(message),
      });
      if (!job.signal.aborted) {
        renderResults(outputs);
        if (config.slug === 'unlock-pdf') showUnlockedPreview(form, outputs, config.locale);
        if (warnings.length) {
          // Warnings accompany a successful result; keep them out of the error box.
          const note = document.createElement('li');
          note.className = 'result-notice';
          note.setAttribute('role', 'status');
          note.textContent = warnings.join(' ');
          resultList.append(note);
        }
      }
    } catch (failure) {
      if (!job.signal.aborted) {
        clearResult();
        reportError(failure instanceof ToolError ? failure.message : text.failed);
      }
    } finally {
      job.dispose();
      if (active === job) {
        active = undefined;
        setBusy(false);
        preview?.dispatchEvent(new Event('image-idle'));
      }
    }
  });

  window.addEventListener('pagehide', () => {
    active?.abort();
    active?.dispose();
    active = undefined;
    setBusy(false);
    clearResult();
  });
  run.disabled = false;
}
