import type { Locale } from '../i18n';
import { continueTargetsFor, headerFooterContinueTargets } from './continue-links';
import { attachEditorExportActions, type EditorExportActions } from './pdf/editor-export-actions';
import { loadWorkbenchSuite } from './suite/loader';
import { appendWorkbenchContinue } from './workbench-continue';
import { defaultZoomIndexFor, releaseFilePreview, renderFilePreview, showAppWorkspaceUrl } from './tool-workspace';
import type { WorkbenchOutput, WorkbenchSuiteId } from './types';

interface WorkbenchConfig {
  slug: string;
  suite: WorkbenchSuiteId;
  action: string;
  liveRun: boolean;
  heroMode?: 'file' | 'text' | 'launch';
  locale: Locale;
}

type WorkbenchStage = 'landing' | 'app-empty' | 'workspace';

const PREVIEW_MAX_LINES = 600;
const PREVIEW_MAX_CHARS = 120_000;

async function attachSimpleStampPreview(
  slug: 'pdf-bates' | 'pdf-add-date',
  stage: HTMLElement,
  form: HTMLFormElement,
  collectValues: () => Record<string, unknown>,
): Promise<void> {
  const [{ StandardFonts }, { stampLabelText, textUnits }, { textLayer, addLine }] = await Promise.all([
    import('pdf-lib'),
    import('./pdf/page-layout'),
    import('./pdf/preview-text'),
  ]);
  const bates = slug === 'pdf-bates';
  const attr = bates ? 'data-bates-stamp-preview' : 'data-date-stamp-preview';
  const fill = bates ? '#262626' : '#333333';

  const paintPaper = (paper: HTMLElement, fallbackIndex: number) => {
    const width = Number(paper.dataset.width);
    const height = Number(paper.dataset.height);
    if (!width || !height) return;
    const values = collectValues();
    const prefix = stampLabelText(values.text || (bates ? 'DOC' : new Date().toISOString().slice(0, 10)));
    const pageNumber = Number(paper.dataset.pageNumber) || fallbackIndex + 1;
    const text = bates ? `${prefix}-${String(pageNumber).padStart(5, '0')}` : prefix;
    const existing = paper.querySelector<SVGSVGElement>(`[${attr}]`);
    if (!text.trim()) {
      existing?.remove();
      return;
    }
    if (existing && existing.textContent === text) return;
    const inset = Math.min(20, width * 0.1);
    const units = Math.max(textUnits(text, StandardFonts.HelveticaBold), 0.001);
    const size = Math.min(10, (width - 2 * inset) / units, height * 0.15);
    const length = units * size;
    const x = Math.max(inset, Math.min(width - (bates ? 160 : 120), width - inset - length));
    const y = bates ? Math.min(20, height * 0.2) : height - Math.min(28, height * 0.3);
    const svg = existing ?? textLayer({ width, height });
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute(attr, '');
    svg.replaceChildren();
    const label = addLine(svg, text, x, height - y, size, length);
    label.setAttribute('fill', fill);
    label.setAttribute('font-weight', '700');
    if (!existing) paper.append(svg);
  };

  const repaint = () => {
    const papers = [...stage.querySelectorAll<HTMLElement>('.preview-paper')];
    papers.forEach((paper, idx) => paintPaper(paper, idx));
  };

  form.addEventListener('input', repaint);
  form.addEventListener('change', repaint);
  form.addEventListener('reset', () => queueMicrotask(repaint));

  new MutationObserver((records) => {
    for (const { target, addedNodes } of records) {
      if (!(target instanceof Element) || !target.matches('.preview-pages')) continue;
      const papers = [...stage.querySelectorAll<HTMLElement>('.preview-paper')];
      for (const node of addedNodes) {
        const paper = node instanceof Element ? node.querySelector<HTMLElement>('.preview-paper') : null;
        if (paper) paintPaper(paper, Math.max(0, papers.indexOf(paper)));
      }
    }
  }).observe(stage, { childList: true, subtree: true });

  repaint();
}

export function mountWorkbench(form: HTMLFormElement): void {
  const rawConfig = form.dataset.workbenchTool;
  if (!rawConfig) return;
  const config = JSON.parse(rawConfig) as WorkbenchConfig;

  const statusEl = form.querySelector<HTMLElement>('[data-wb-status]')!;
  const errorEl = form.querySelector<HTMLElement>('[data-wb-error]')!;
  const runBtn = form.querySelector<HTMLButtonElement>('[data-wb-run]')!;
  const clearBtn = form.querySelector<HTMLButtonElement>('[data-wb-clear]');
  const outputMetaEl = form.querySelector<HTMLElement>('[data-wb-meta]')!;
  const outputStageEl = form.querySelector<HTMLElement>('[data-wb-output]')!;
  const outputActionsEl = form.querySelector<HTMLElement>('[data-wb-actions]')!;
  const inputPanel = form.querySelector<HTMLElement>('.wb-input-panel');
  const fileInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-file]');
  const fileDrop = form.querySelector<HTMLElement>('[data-wb-drop]');
  const fileLabel = form.querySelector<HTMLElement>('[data-wb-file-label]');
  const pdfPreview = form.querySelector<HTMLElement>('[data-wb-preview]');
  const previewMeta = pdfPreview?.querySelector<HTMLElement>('[data-generic-meta]');
  const fileTabs = form.querySelector<HTMLElement>('[data-wb-file-tabs]');
  const importInput = form.querySelector<HTMLInputElement>('input[type="file"][data-wb-import]');
  const shell = form.closest<HTMLElement>('.wb-shell');
  const appMode = form.dataset.wbApp === 'true';
  const developerTool = form.dataset.wbCategory === 'developer';
  const pdfTool = form.dataset.wbCategory === 'pdf';
  const pdfResultHost = outputActionsEl.closest<HTMLElement>('.wb-pdf-result');

  let stage: WorkbenchStage = appMode ? (form.dataset.wbStage === 'app-empty' ? 'app-empty' : 'workspace') : 'landing';
  let selectedFiles: File[] = [];
  const needsPair = config.slug === 'pdf-compare' || config.slug === 'pdf-interleave';
  const autoInspect = ['pdf-page-counter', 'pdf-word-counter', 'pdf-page-dimensions'].includes(config.slug);
  const addSecond = document.createElement('button');
  if (needsPair && fileInput) {
    addSecond.type = 'button';
    addSecond.className = 'button secondary wb-add-second';
    addSecond.textContent = 'Add second PDF';
    addSecond.hidden = true;
    runBtn.parentElement!.before(addSecond);
    const second = document.createElement('input');
    second.type = 'file';
    second.accept = '.pdf,application/pdf';
    addSecond.addEventListener('click', () => {
      second.value = '';
      second.click();
    });
    second.addEventListener('change', () => {
      const file = second.files?.[0];
      if (file && selectedFiles.length === 1) selectFiles([selectedFiles[0], file]);
    });
  }
  let objectUrls: string[] = [];
  let timer = 0;
  let running = false;
  let rerunQueued = false;
  let queuedSilent = true;
  let runId = 0;
  let editVersion = 0;
  let stampPreviewReady: Promise<void> | undefined;
  let exportActions: EditorExportActions | undefined;

  const setStage = (next: WorkbenchStage, focusWorkspace = false) => {
    stage = next;
    form.dataset.wbStage = next;
    if (shell) shell.dataset.wbStage = next;
    if (next === 'workspace') {
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      if (focusWorkspace) {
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
      else if (config.slug === 'pdf-header-footer' && msg.startsWith('Enter page number')) invalidFields = fields.filter(field => field.matches('[name="customPages"]'));
      else if (config.slug === 'pdf-header-footer' && msg.includes('Apply to')) invalidFields = fields.filter(field => field.matches('[name="applyTo"]'));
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
    exportActions?.clear();
    const readyTitle = outputMetaEl.closest('.wb-stamp-confirmation')?.querySelector('.wb-stamp-title');
    if (readyTitle) {
      readyTitle.textContent = res.downloads?.some(item => /\.pdf$/i.test(item.filename)) ? 'PDF ready' : 'Result ready';
    }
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

        if (readyTitle && res.downloads.length === 1 && /\.pdf$/i.test(item.filename)) link.textContent = 'Download PDF';
        else if (readyTitle && res.downloads.length === 1 && /\.zip$/i.test(item.filename)) link.textContent = 'Download all (.zip)';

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
      const pdfDownload = res.downloads.find(
        (item) => item.blob.type === 'application/pdf' || /\.pdf$/i.test(item.filename),
      );
      if (exportActions && pdfDownload) {
        exportActions.setResult(pdfDownload.blob, pdfDownload.filename);
      }
      if (pdfDownload && pdfResultHost && !pdfResultHost.querySelector('[data-compress-continue]')) {
        const targets = config.slug === 'pdf-header-footer'
          ? headerFooterContinueTargets
          : continueTargetsFor([pdfDownload]).filter((t) => t.slug !== config.slug);
        if (targets.length) appendWorkbenchContinue(pdfResultHost, targets, appMode);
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
    exportActions?.clear();
    outputMetaEl.textContent = '';
    outputMetaEl.hidden = true;
    outputActionsEl.replaceChildren();
    outputStageEl.replaceChildren();
    form.querySelector('[data-compress-continue]')?.remove();
    if (developerTool) outputStageEl.closest('.wb-output-panel')?.setAttribute('hidden', '');
  };

  const execute = async (silent = false) => {
    if (needsPair && selectedFiles.length !== 2) return;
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
      if (autoInspect && window.matchMedia('(max-width: 899px)').matches) {
        pdfResultHost?.scrollIntoView({ block: 'start' });
      }
      if (pdfPreview && result.downloads?.length) {
        setStatus('');
        const resultBlock = form.querySelector<HTMLElement>('.wb-pdf-result');
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const narrow = window.matchMedia('(max-width: 899px)').matches;
        if (resultBlock && narrow) {
          resultBlock.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
        }
        resultBlock?.querySelector<HTMLElement>('[data-wb-actions] a')?.focus({ preventScroll: true });
        return;
      }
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
      const status = explicitStatus ?? (outcome ? 'Review result' : noMatch ? 'No matches' : isEmpty ? 'No result' : 'Done');
      const hasConfirmation = !outputMetaEl.hidden && outputMetaEl.closest('.wb-stamp-confirmation');
      setStatus(hasConfirmation && status === 'Done' ? '' : status);
    } catch (err) {
      if (currentId !== runId || versionAtStart !== editVersion) return;
      invalidateOutput();
      if (!silent) {
        const rawMsg = (err as Error)?.message || 'Could not process input.';
        const hasGuidance = /\b(check|verify|enter|use|choose|include|add|try|fix|provide)\b/i.test(rawMsg);
        showError(config.suite === 'pdf' || hasGuidance ? rawMsg : `${rawMsg} Check the highlighted fields, correct the value, then run again.`);
        setStatus('Check input');
        const emptyRequired = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-wb-field][required]')]
          .find((el) => !el.value.trim());
        emptyRequired?.focus();
        if (pdfTool && !emptyRequired) errorEl.scrollIntoView({ block: 'center' });
      } else {
        setStatus('');
      }
    } finally {
      running = false;
      runBtn.disabled = needsPair && selectedFiles.length !== 2;
      if (rerunQueued) {
        const nextSilent = queuedSilent;
        rerunQueued = false;
        queuedSilent = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { void execute(nextSilent); }, 80);
      }
    }
  };

  const scheduleRun = (delay = 220, silent = true) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { void execute(silent); }, delay);
  };

  const invalidateResult = () => {
    runId += 1;
    rerunQueued = false;
    showError('');
    renderOutput({});
    setStatus('');
  };

  const selectFiles = (files: File[]) => {
    if (needsPair && files.length > 2) {
      const message = 'Choose exactly two PDFs.';
      if (stage !== 'workspace' && fileLabel) fileLabel.textContent = message;
      else showError(message);
      if (fileInput) fileInput.value = '';
      return;
    }
    selectedFiles = files;
    if (needsPair) {
      addSecond.hidden = files.length !== 1;
      runBtn.disabled = running || files.length !== 2;
    }
    updateFileSelection(files);
    if (pdfPreview) invalidateResult();
    if (!files.length) return;
    const entering = stage !== 'workspace';
    if (entering) setStage('workspace', stage === 'app-empty' || Boolean(pdfPreview));
    if (pdfPreview && previewMeta) {
      showAppWorkspaceUrl(config.slug, config.locale);
      if (config.slug === 'pdf-header-footer') {
        stampPreviewReady ??= import('./pdf/stamp-preview')
          .then(({ attachHeaderFooterPreview }) => attachHeaderFooterPreview(pdfPreview, form, collectValues))
          .catch(() => {
            stampPreviewReady = undefined;
            if (stage === 'workspace' && !running) setStatus('Could not load the live stamp preview.');
          });
      } else if (config.slug === 'pdf-bates' || config.slug === 'pdf-add-date') {
        stampPreviewReady ??= attachSimpleStampPreview(config.slug, pdfPreview, form, collectValues)
          .catch(() => {
            stampPreviewReady = undefined;
            if (stage === 'workspace' && !running) setStatus('Could not load the live stamp preview.');
          });
      }
      const isStampTool = config.slug === 'pdf-header-footer' || config.slug === 'pdf-bates' || config.slug === 'pdf-add-date';
      const isNarrow = window.matchMedia('(max-width: 899px)').matches;
      const previewOptions = {
        initialZoomIndex: isStampTool && !isNarrow ? defaultZoomIndexFor(2) : undefined,
        zoomStorageKey: `preview-zoom:${config.slug}`,
      };
      const showPreviewAt = (index: number) => {
        const target = files[index] ?? files[0];
        if (!target) return;
        void renderFilePreview(pdfPreview, previewMeta, [target], config.locale, previewOptions).then(() => {
          if (files.length > 1) {
            previewMeta.title = files.map((item, i) => `${i + 1}. ${item.name}`).join('\n');
            previewMeta.textContent = `${index + 1}/${files.length} · ${target.name}`;
          }
        });
      };
      if (fileTabs) {
        fileTabs.replaceChildren();
        if (files.length > 1) {
          files.forEach((f, idx) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'wb-file-tab';
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-selected', String(idx === 0));
            tab.textContent = `${idx + 1}. ${f.name}`;
            tab.title = f.name;
            tab.addEventListener('click', () => {
              fileTabs.querySelectorAll<HTMLButtonElement>('.wb-file-tab').forEach((el, i) => {
                el.setAttribute('aria-selected', String(i === idx));
              });
              showPreviewAt(idx);
            });
            fileTabs.append(tab);
          });
          fileTabs.hidden = false;
        } else {
          fileTabs.hidden = true;
        }
      }
      showPreviewAt(0);
    }
    // A newly chosen file should surface its error (encrypted, corrupt, limits).
    if (config.liveRun || autoInspect) scheduleRun(entering ? 0 : 60, false);
    else setStatus('');
  };

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const files = fileInput.files ? [...fileInput.files] : [];
      // Cancelling a replacement should leave the existing document open.
      if (pdfPreview && !files.length) return;
      selectFiles(files);
    });
    pdfPreview?.querySelector('[data-upload-again]')?.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });
  }

  if (fileDrop && fileInput && inputPanel) {
    const dropTarget = (event: DragEvent) => {
      if (stage === 'app-empty') return inputPanel;
      return event.target instanceof Node && fileDrop.contains(event.target) ? fileDrop : null;
    };
    inputPanel.addEventListener('dragover', (e) => {
      const target = dropTarget(e);
      if (!target || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      target.classList.add('is-dragging');
    });
    inputPanel.addEventListener('dragleave', (e) => {
      const target = dropTarget(e);
      if (target && !(e.relatedTarget instanceof Node && target.contains(e.relatedTarget))) {
        target.classList.remove('is-dragging');
      }
    });
    inputPanel.addEventListener('drop', (e) => {
      const target = dropTarget(e);
      if (!target) return;
      e.preventDefault();
      target.classList.remove('is-dragging');
      if (e.dataTransfer?.files?.length) {
        selectFiles(fileInput.multiple ? [...e.dataTransfer.files] : [e.dataTransfer.files[0]]);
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
    form.reset();
    lastValuesKey = JSON.stringify(collectValues());
    invalidateOutput();
    selectedFiles = [];
    addSecond.hidden = true;
    updateFileSelection([]);
    if (pdfPreview) releaseFilePreview(pdfPreview);
    if (fileTabs) {
      fileTabs.replaceChildren();
      fileTabs.hidden = true;
    }
    invalidateResult();
  };

  if (pdfTool && pdfResultHost) {
    new MutationObserver(() => {
      errorEl.hidden = !errorEl.textContent?.trim();
    }).observe(errorEl, { childList: true, characterData: true, subtree: true });
    exportActions = attachEditorExportActions({
      container: pdfResultHost,
      anchor: outputActionsEl,
      status: statusEl,
      error: errorEl,
      isBusy: () => running,
      onDelete: () => {
        resetFormState();
        if (fileInput) {
          setStage('app-empty', false);
          const firstInput = form.querySelector<HTMLElement>('[data-wb-primary] :is(textarea, input:not([type=hidden])), [data-wb-run]');
          firstInput?.focus();
        } else {
          form.querySelector<HTMLElement>('[data-wb-field]')?.focus();
        }
      },
    });
  }

  clearBtn?.addEventListener('click', resetFormState);

  const mdLaunch = form.querySelector<HTMLAnchorElement>('[data-md-launch]');
  mdLaunch?.addEventListener('click', (e) => {
    if (stage === 'app-empty') {
      e.preventDefault();
      setStage('workspace', false);
      form.querySelector<HTMLElement>('textarea[data-wb-field]')?.focus();
    }
  });

  document.querySelector<HTMLButtonElement>('[data-app-reset]')?.addEventListener('click', () => {
    resetFormState();
    setStage('app-empty', false);
    const firstInput = form.querySelector<HTMLElement>('[data-wb-primary] :is(textarea, input:not([type=hidden])), [data-wb-run]');
    firstInput?.focus();
  });

  window.addEventListener('pagehide', () => {
    revokeUrls();
    exportActions?.clear();
    if (pdfPreview) releaseFilePreview(pdfPreview);
    if (fileTabs) {
      fileTabs.replaceChildren();
      fileTabs.hidden = true;
    }
  }, { once: true });

  // Direct /app/ pages need the active workspace header and Reset button, too.
  if (appMode) setStage(stage);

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
