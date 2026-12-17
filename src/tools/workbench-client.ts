import { loadWorkbenchSuite } from './suite/loader';
import type { WorkbenchOutput, WorkbenchSuiteId } from './types';

interface WorkbenchConfig {
  slug: string;
  suite: WorkbenchSuiteId;
  action: string;
  liveRun: boolean;
  heroMode?: 'file' | 'text' | 'launch';
}

type WorkbenchStage = 'landing' | 'app-empty' | 'workspace';

const PREVIEW_MAX_LINES = 600;
const PREVIEW_MAX_CHARS = 120_000;

export function mountWorkbench(form: HTMLFormElement): void {
  const rawConfig = form.dataset.workbenchTool;
  if (!rawConfig) return;
  const config = JSON.parse(rawConfig) as WorkbenchConfig;

  const statusEl = form.querySelector<HTMLElement>('[data-wb-status]')!;
  const errorEl = form.querySelector<HTMLElement>('[data-wb-error]')!;
  const runBtn = form.querySelector<HTMLButtonElement>('[data-wb-run]')!;
  const clearBtn = form.querySelector<HTMLButtonElement>('[data-wb-clear]')!;
  const outputMetaEl = form.querySelector<HTMLElement>('[data-wb-meta]')!;
  const outputStageEl = form.querySelector<HTMLElement>('[data-wb-output]')!;
  const outputActionsEl = form.querySelector<HTMLElement>('[data-wb-actions]')!;
  const inputPanel = form.querySelector<HTMLElement>('.wb-input-panel');
  const fileInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-file]');
  const fileDrop = form.querySelector<HTMLElement>('[data-wb-drop]');
  const fileLabel = form.querySelector<HTMLElement>('[data-wb-file-label]');
  const importInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-import]');
  const shell = form.closest<HTMLElement>('.wb-shell');
  const appMode = form.dataset.wbApp === 'true';
  const developerTool = form.dataset.wbCategory === 'developer';

  let stage: WorkbenchStage = appMode ? 'workspace' : 'landing';
  let selectedFiles: File[] = [];
  let objectUrls: string[] = [];
  let timer = 0;
  let running = false;
  let rerunQueued = false;
  let queuedSilent = true;
  let runId = 0;
  let editVersion = 0;

  const setStage = (next: WorkbenchStage, focusWorkspace = false) => {
    stage = next;
    form.dataset.wbStage = next;
    if (shell) shell.dataset.wbStage = next;
    if (next === 'workspace') {
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      if (focusWorkspace && !appMode) {
        form.querySelector<HTMLElement>('[data-wb-title]')?.focus();
      }
    } else if (next === 'app-empty') {
      document.body.classList.add('tool-workspace-active', 'app-empty');
    } else {
      document.body.classList.remove('tool-workspace-active', 'app-empty');
    }
  };

  const revokeUrls = () => {
    for (const url of objectUrls.splice(0)) URL.revokeObjectURL(url);
  };

  const setStatus = (text: string) => {
    statusEl.textContent = text;
  };

  const showError = (msg: string, targetFields?: HTMLElement[]) => {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
    const fields = [...form.querySelectorAll<HTMLElement>('[data-wb-field]')];
    let invalidFields = targetFields;
    if (msg && !invalidFields) {
      const emptyRequired = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-wb-field][required]')].filter((el) => !el.value.trim());
      if (/clipboard/i.test(msg)) invalidFields = [];
      else if (emptyRequired.length) invalidFields = emptyRequired;
      else if (/\bheader/i.test(msg)) invalidFields = fields.filter((field) => field.matches('[name="headers"]'));
      else if (/\burl\b/i.test(msg)) invalidFields = fields.filter((field) => field.matches('[name="url"], [name="input"]'));
      else {
        const primary = form.querySelector<HTMLElement>('[name="input"]') ?? form.querySelector<HTMLElement>('[data-wb-field]:is(input[type="text"], input[type="number"], textarea)');
        invalidFields = primary ? [primary] : [];
      }
    }
    const invalidSet = new Set(invalidFields ?? []);
    fields.forEach((field) => {
      if (msg && invalidSet.has(field)) {
        field.setAttribute('aria-invalid', 'true');
        const ids = new Set((field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
        if (errorEl.id) ids.add(errorEl.id);
        if (ids.size) field.setAttribute('aria-describedby', [...ids].join(' '));
      } else {
        field.removeAttribute('aria-invalid');
        const ids = (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id && id !== errorEl.id);
        if (ids.length) field.setAttribute('aria-describedby', ids.join(' ')); else field.removeAttribute('aria-describedby');
      }
    });
  };

  const updateFileSelection = (files: File[]) => {
    invalidateOutput();
    showError('');
    form.dispatchEvent(new CustomEvent('tool-files', { detail: [...files] }));
    if (!fileLabel) return;
    if (!files.length) {
      fileLabel.textContent = fileLabel.dataset.defaultLabel ?? 'No file chosen';
      return;
    }
    const total = files.reduce((sum, f) => sum + f.size, 0);
    const sizeText = total < 1024 ? `${total} B` : total < 1048576 ? `${(total / 1024).toFixed(1)} KB` : `${(total / 1048576).toFixed(2)} MB`;
    fileLabel.textContent = files.length === 1 ? `${files[0].name} (${sizeText})` : `${files.length} files (${sizeText})`;
  };

  const collectValues = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    const elements = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-wb-field]');
    elements.forEach((el) => {
      const name = el.name;
      if (!name) return;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        out[name] = el.checked;
      } else if (el instanceof HTMLInputElement && el.type === 'radio') {
        if (el.checked) out[name] = el.value;
      } else if (el instanceof HTMLInputElement && el.type === 'number') {
        out[name] = el.value === '' ? null : Number(el.value);
      } else {
        out[name] = el.value;
      }
    });
    return out;
  };
  let lastValuesKey = JSON.stringify(collectValues());

  const renderOutput = (res: WorkbenchOutput) => {
    revokeUrls();
    outputMetaEl.textContent = res.meta ?? '';
    outputMetaEl.hidden = !res.meta;
    outputStageEl.replaceChildren();
    outputActionsEl.replaceChildren();

    if (res.swatchStyle) {
      const swatch = document.createElement('div');
      swatch.className = 'wb-swatch';
      Object.assign(swatch.style, res.swatchStyle);
      outputStageEl.append(swatch);
    }

    if (res.text !== undefined) {
      const full = String(res.text);
      const lines = full.split('\n');
      const truncated = lines.length > PREVIEW_MAX_LINES || full.length > PREVIEW_MAX_CHARS;
      const preview = truncated
        ? `${lines.slice(0, PREVIEW_MAX_LINES).join('\n').slice(0, PREVIEW_MAX_CHARS)}\n…`
        : full;

      if (truncated) {
        const note = document.createElement('p');
        note.className = 'wb-truncate-note';
        note.textContent = `Preview truncated (${lines.length.toLocaleString()} lines total). Copy or Download includes 100% of the output.`;
        outputStageEl.append(note);
      }

      const pre = document.createElement('pre');
      pre.className = res.format === 'json' || res.format === 'code' ? 'wb-pre wb-code' : 'wb-pre';
      pre.textContent = preview;
      outputStageEl.append(pre);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'button secondary wb-action-btn';
      copyBtn.textContent = 'Copy output';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(full);
          copyBtn.textContent = 'Copied';
          setTimeout(() => { copyBtn.textContent = 'Copy output'; }, 1600);
        } catch {
          showError('Clipboard access is blocked. Select the output text and copy manually.');
        }
      });
      outputActionsEl.append(copyBtn);
    }

    if (res.rows?.length) {
      const wrap = document.createElement('div');
      wrap.className = 'wb-table-wrap';
      const table = document.createElement('table');
      table.className = 'wb-table';
      res.rows.forEach((row, rowIdx) => {
        const tr = table.insertRow();
        row.forEach((cell) => {
          const el = document.createElement(rowIdx === 0 ? 'th' : 'td');
          el.textContent = cell;
          tr.append(el);
        });
      });
      wrap.append(table);
      outputStageEl.append(wrap);
    }

    if (res.downloads?.length) {
      for (const item of res.downloads) {
        const url = URL.createObjectURL(item.blob);
        objectUrls.push(url);
        const link = document.createElement('a');
        link.href = url;
        link.download = item.filename;
        link.className = 'button wb-action-btn';
        link.setAttribute('aria-label', `Download ${item.filename}`);
        link.title = item.filename;
        link.textContent = res.downloads.length === 1 ? 'Download' : `Download ${item.filename}`;
        outputActionsEl.append(link);

        if (item.previewKind === 'img') {
          const img = document.createElement('img');
          img.src = url;
          img.alt = `Preview of ${item.filename}`;
          img.className = 'wb-img-preview';
          outputStageEl.append(img);
        } else if (item.previewKind === 'audio') {
          const audio = document.createElement('audio');
          audio.src = url;
          audio.controls = true;
          audio.className = 'wb-media-preview';
          outputStageEl.append(audio);
        } else if (item.previewKind === 'video') {
          const video = document.createElement('video');
          video.src = url;
          video.controls = true;
          video.playsInline = true;
          video.className = 'wb-media-preview';
          outputStageEl.append(video);
        }
      }
    }

    if (res.document) {
      const docPre = document.createElement('pre');
      docPre.className = 'wb-pre wb-doc-preview';
      docPre.textContent = res.document;
      outputStageEl.append(docPre);

      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'button secondary wb-action-btn';
      printBtn.textContent = 'Print / Save as PDF';
      printBtn.addEventListener('click', () => window.print());
      outputActionsEl.append(printBtn);
    }
  };

  const invalidateOutput = () => {
    runId += 1;
    editVersion += 1;
    revokeUrls();
    outputMetaEl.textContent = '';
    outputMetaEl.hidden = true;
    outputActionsEl.replaceChildren();
    outputStageEl.replaceChildren();
    if (developerTool) outputStageEl.closest('.wb-output-panel')?.setAttribute('hidden', '');
  };

  const execute = async (silent = false) => {
    if (stage !== 'workspace') return;
    if (running) {
      rerunQueued = true;
      if (!silent) queuedSilent = false;
      return;
    }
    const currentId = ++runId;
    const versionAtStart = editVersion;
    running = true;
    showError('');
    runBtn.disabled = true;
    setStatus('Processing…');

    try {
      const processor = await loadWorkbenchSuite(config.suite);
      if (currentId !== runId || versionAtStart !== editVersion) return;
      const result = await processor(config.slug, collectValues(), selectedFiles);
      if (currentId !== runId || versionAtStart !== editVersion) return;
      renderOutput(result);
      if (developerTool) outputStageEl.closest('.wb-output-panel')?.removeAttribute('hidden');
      const resultText = String(result.text ?? '').trim();
      const isHeaderOnlyTable = Boolean(result.rows && result.rows.length <= 1 && !resultText && !result.downloads?.length && !result.document && !result.swatchStyle);
      const explicitStatus = result.status === 'done' ? 'Done'
        : result.status === 'warning' ? 'Review result'
          : result.status === 'empty' ? 'No matches'
            : result.status === 'error' ? 'Check input' : undefined;
      const outcome = /^(error|invalid|failed|unclosed tag|mismatched closing tag)\b/i.test(resultText)
        || /\b(best-effort|warnings?:|with warnings)\b/i.test(String(result.meta ?? ''));
      const noMatch = isHeaderOnlyTable || /^(no matches|no match|not found|\(no matches\))$/i.test(resultText) || /^no \w+ match\b/i.test(resultText);
      const isEmpty = !resultText && !result.rows?.length && !result.downloads?.length && !result.document && !result.swatchStyle;
      setStatus(explicitStatus ?? (outcome ? 'Review result' : noMatch ? 'No matches' : isEmpty ? 'No result' : 'Done'));
    } catch (err) {
      if (currentId !== runId || versionAtStart !== editVersion) return;
      invalidateOutput();
      if (!silent) {
        const rawMsg = (err as Error)?.message || 'Could not process input.';
        const hasGuidance = /\b(check|verify|enter|use|choose|include|add|try|fix|provide)\b/i.test(rawMsg);
        showError(hasGuidance ? rawMsg : `${rawMsg} Check the highlighted fields, correct the value, then run again.`);
        setStatus('Check input');
        const emptyRequired = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-wb-field][required]')]
          .find((el) => !el.value.trim());
        emptyRequired?.focus();
      } else {
        setStatus('');
      }
    } finally {
      running = false;
      runBtn.disabled = false;
      if (rerunQueued) {
        const nextSilent = queuedSilent;
        rerunQueued = false;
        queuedSilent = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { void execute(nextSilent); }, 80);
      }
    }
  };

  const scheduleRun = (delay = 220) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { void execute(true); }, delay);
  };

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      selectedFiles = fileInput.files ? [...fileInput.files] : [];
      updateFileSelection(selectedFiles);
      if (selectedFiles.length) {
        const entering = stage !== 'workspace';
        if (entering) setStage('workspace', false);
        if (config.liveRun) scheduleRun(entering ? 0 : 60);
        else setStatus('');
      }
    });
  }

  if (fileDrop && fileInput) {
    fileDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileDrop.classList.add('is-dragging');
    });
    fileDrop.addEventListener('dragleave', () => fileDrop.classList.remove('is-dragging'));
    fileDrop.addEventListener('drop', (e) => {
      e.preventDefault();
      fileDrop.classList.remove('is-dragging');
      if (e.dataTransfer?.files?.length) {
        selectedFiles = fileInput.multiple ? [...e.dataTransfer.files] : [e.dataTransfer.files[0]];
        updateFileSelection(selectedFiles);
        const entering = stage !== 'workspace';
        if (entering) setStage('workspace', false);
        if (config.liveRun) scheduleRun(entering ? 0 : 60);
        else setStatus('');
      }
    });
  }

  if (importInput) {
    const loadImportedText = async (file: File) => {
      const targetTextarea = form.querySelector<HTMLTextAreaElement>('textarea[data-wb-field]');
      if (!targetTextarea) return;
      window.clearTimeout(timer);
      rerunQueued = false;
      invalidateOutput();
      showError('');
      if (stage !== 'workspace') setStage('workspace', true);
      const startEditVersion = editVersion;
      try {
        const text = await file.text();
        if (startEditVersion !== editVersion) return;
        targetTextarea.value = text;
        lastValuesKey = JSON.stringify(collectValues());
        void execute(false);
      } catch {
        if (startEditVersion === editVersion) { invalidateOutput(); showError('Could not read this file. Choose another file or paste the text.', []); }
      }
    };
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      await loadImportedText(file);
    });
    if (inputPanel && !fileInput) {
      inputPanel.addEventListener('dragover', (e) => {
        if (!e.dataTransfer?.types.includes('Files')) return;
        e.preventDefault();
        inputPanel.classList.add('is-dragging');
      });
      inputPanel.addEventListener('dragleave', () => inputPanel.classList.remove('is-dragging'));
      inputPanel.addEventListener('drop', async (e) => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        inputPanel.classList.remove('is-dragging');
        await loadImportedText(e.dataTransfer.files[0]);
      });
    }
  }

  form.addEventListener('input', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.matches('[data-wb-field]')) {
      const nextKey = JSON.stringify(collectValues());
      if (nextKey === lastValuesKey) return;
      lastValuesKey = nextKey;
      invalidateOutput(); showError(''); setStatus('');
    }
    if (stage === 'workspace' && target?.matches('[data-wb-field]') && config.liveRun) scheduleRun(220);
  });

  form.addEventListener('change', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.matches('[data-wb-field]')) {
      const nextKey = JSON.stringify(collectValues());
      if (nextKey === lastValuesKey) return;
      lastValuesKey = nextKey;
      invalidateOutput(); showError(''); setStatus('');
    }
    if (stage === 'workspace' && target?.matches('select[data-wb-field], input[type="checkbox"][data-wb-field], input[type="radio"][data-wb-field]') && config.liveRun) {
      scheduleRun(80);
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    window.clearTimeout(timer);
    if (stage !== 'workspace') {
      setStage('workspace', true);
      if (config.heroMode === 'launch' && form.querySelector('[data-wb-field]')) return;
    }
    void execute(false);
  });

  const resetFormState = () => {
    window.clearTimeout(timer);
    runId += 1;
    rerunQueued = false;
    form.reset();
    lastValuesKey = JSON.stringify(collectValues());
    invalidateOutput();
    selectedFiles = [];
    updateFileSelection([]);
    revokeUrls();
    showError('');
    outputMetaEl.textContent = '';
    outputMetaEl.hidden = true;
    outputActionsEl.replaceChildren();
    renderOutput({});
    setStatus('');
  };

  clearBtn.addEventListener('click', resetFormState);

  document.querySelector<HTMLButtonElement>('[data-app-reset]')?.addEventListener('click', () => {
    resetFormState();
    setStage('app-empty', false);
    const firstInput = form.querySelector<HTMLElement>('[data-wb-primary] :is(textarea, input:not([type=hidden])), [data-wb-run]');
    firstInput?.focus();
  });

  window.addEventListener('pagehide', revokeUrls, { once: true });

  // Direct /app/ pages need the active workspace header and Reset button, too.
  if (appMode) setStage('workspace');

  // Auto-run only inside the active Screen 2 workspace (never inline on SEO landing pages).
  const hasPrefilledInput = Boolean(
    form.querySelector<HTMLInputElement | HTMLTextAreaElement>('input[data-wb-field][value], textarea[data-wb-field]')?.value,
  );
  const sensitiveOrGenerated = new Set(['key-pair-generator','ssh-key-generator','rsa-key-generator','secret-generator','javascript-playground','gitignore-generator','mock-json','nanoid-generator','git-branch-name','semver-calculator']).has(config.slug);
  if ((!developerTool || config.liveRun) && !sensitiveOrGenerated && stage === 'workspace' && !fileInput && (hasPrefilledInput || !form.querySelector('textarea[data-wb-field]'))) {
    scheduleRun(50);
  }
}

export function initWorkbenches(): void {
  document.querySelectorAll<HTMLFormElement>('form[data-workbench-tool]').forEach((form) => {
    mountWorkbench(form);
  });
}
