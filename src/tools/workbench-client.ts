import { loadWorkbenchSuite } from './suite/loader';
import { generateSampleForSlug } from './suite/samples';
import type { WorkbenchOutput, WorkbenchSuiteId } from './types';

interface WorkbenchConfig {
  slug: string;
  suite: WorkbenchSuiteId;
  action: string;
  liveRun: boolean;
}

const PREVIEW_MAX_LINES = 600;
const PREVIEW_MAX_CHARS = 120_000;

export function mountWorkbench(form: HTMLFormElement): void {
  const rawConfig = form.dataset.workbenchTool;
  if (!rawConfig) return;
  const config = JSON.parse(rawConfig) as WorkbenchConfig;

  const statusEl = form.querySelector<HTMLElement>('[data-wb-status]')!;
  const errorEl = form.querySelector<HTMLElement>('[data-wb-error]')!;
  const runBtn = form.querySelector<HTMLButtonElement>('[data-wb-run]')!;
  const sampleBtn = form.querySelector<HTMLButtonElement>('[data-wb-sample]')!;
  const clearBtn = form.querySelector<HTMLButtonElement>('[data-wb-clear]')!;
  const outputMetaEl = form.querySelector<HTMLElement>('[data-wb-meta]')!;
  const outputStageEl = form.querySelector<HTMLElement>('[data-wb-output]')!;
  const outputActionsEl = form.querySelector<HTMLElement>('[data-wb-actions]')!;
  const fileInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-file]');
  const fileDrop = form.querySelector<HTMLElement>('[data-wb-drop]');
  const fileLabel = form.querySelector<HTMLElement>('[data-wb-file-label]');
  const importInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-import]');

  let selectedFiles: File[] = [];
  let objectUrls: string[] = [];
  let timer = 0;
  let running = false;
  let rerunQueued = false;
  let runId = 0;

  const revokeUrls = () => {
    for (const url of objectUrls.splice(0)) URL.revokeObjectURL(url);
  };

  const setStatus = (text: string) => {
    statusEl.textContent = text;
  };

  const showError = (msg: string) => {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  };

  const updateFileLabel = (files: File[]) => {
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
        link.textContent = `Download ${item.filename}`;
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

    if (!outputStageEl.children.length) {
      const empty = document.createElement('p');
      empty.className = 'wb-placeholder';
      empty.textContent = 'Run the tool or click Try sample to inspect results here.';
      outputStageEl.append(empty);
    }
  };

  const execute = async (silent = false) => {
    if (running) {
      rerunQueued = true;
      return;
    }
    const currentId = ++runId;
    running = true;
    showError('');
    runBtn.disabled = true;
    setStatus('Processing locally…');

    try {
      const processor = await loadWorkbenchSuite(config.suite);
      const result = await processor(config.slug, collectValues(), selectedFiles);
      if (currentId !== runId) return;
      renderOutput(result);
      setStatus('Done · 100% local');
    } catch (err) {
      if (currentId !== runId) return;
      if (!silent) {
        showError((err as Error)?.message || 'Could not process input.');
        setStatus('Check input');
      } else {
        setStatus('Ready');
      }
    } finally {
      running = false;
      runBtn.disabled = false;
      if (rerunQueued) {
        rerunQueued = false;
        scheduleRun(80);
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
      updateFileLabel(selectedFiles);
      if (selectedFiles.length && config.liveRun) scheduleRun(60);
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
        updateFileLabel(selectedFiles);
        if (config.liveRun) scheduleRun(60);
      }
    });
  }

  if (importInput) {
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      const targetTextarea = form.querySelector<HTMLTextAreaElement>('textarea[data-wb-field]');
      if (targetTextarea) {
        targetTextarea.value = await file.text();
        scheduleRun(60);
      }
    });
  }

  form.addEventListener('input', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.matches('[data-wb-field]') && config.liveRun) scheduleRun(220);
  });

  form.addEventListener('change', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.matches('select[data-wb-field], input[type="checkbox"][data-wb-field], input[type="radio"][data-wb-field]') && config.liveRun) {
      scheduleRun(80);
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    window.clearTimeout(timer);
    void execute(false);
  });

  sampleBtn.addEventListener('click', async () => {
    showError('');
    try {
      const sample = await generateSampleForSlug(config.slug);
      if (sample.files?.length) {
        selectedFiles = sample.files;
        updateFileLabel(selectedFiles);
      }
      if (sample.values) {
        for (const [key, val] of Object.entries(sample.values)) {
          const el = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[data-wb-field][name="${key}"]`);
          if (el) el.value = val;
        }
      }
      await execute(false);
    } catch (err) {
      showError((err as Error)?.message || 'Could not generate sample.');
    }
  });

  clearBtn.addEventListener('click', () => {
    window.clearTimeout(timer);
    runId += 1;
    form.reset();
    selectedFiles = [];
    updateFileLabel([]);
    revokeUrls();
    showError('');
    outputMetaEl.textContent = '';
    outputMetaEl.hidden = true;
    outputActionsEl.replaceChildren();
    renderOutput({});
    setStatus('Ready');
  });

  window.addEventListener('pagehide', revokeUrls, { once: true });

  // Run generators or pre-filled tools automatically on mount
  const hasPrefilledInput = Boolean(
    form.querySelector<HTMLInputElement | HTMLTextAreaElement>('input[data-wb-field][value], textarea[data-wb-field]')?.value,
  );
  if (!fileInput && (hasPrefilledInput || !form.querySelector('textarea[data-wb-field]'))) {
    scheduleRun(50);
  }
}

export function initWorkbenches(): void {
  document.querySelectorAll<HTMLFormElement>('form[data-workbench-tool]').forEach((form) => {
    mountWorkbench(form);
  });
}
