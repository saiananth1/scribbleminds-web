import { releaseFilePreview, renderFilePreview } from '../tool-workspace';
import {
  officePollMaxMs,
  officePollStartMs,
  officePollTimeoutMs,
  officeServerBytes,
} from './limits';

interface JobPoll {
  id: string;
  status: 'queued' | 'processing' | 'failed' | 'succeeded';
  code?: string;
  message?: string;
  retryable?: boolean;
  uploadDeleted?: boolean;
  downloadUrl?: string;
  pollAfterMs?: number;
}

const pdfMagic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function fileStem(name: string) {
  return name.replace(/\.pdf$/i, '').trim() || 'document';
}

export interface OfficeExportConfig {
  /** Human label used in the download link, for example 'Word'. */
  kindLabel: string;
  /** Result extension with the leading dot, for example '.xlsx'. */
  extension: '.docx' | '.xlsx' | '.pptx';
  /** Fallback result note when the server sends no message. */
  readyNote: string;
  /** Server job direction posted with the upload. */
  direction: 'pdf-to-word' | 'pdf-to-excel' | 'pdf-to-powerpoint';
}

/** Shared custom-workspace driver for the server PDF->editable-Office
 * directions (Ticket 10 Word, Ticket 11 Excel/PowerPoint). Selecting a file
 * never uploads; only the explicit Upload action posts to /api/office-jobs. */
export function attachOfficeExport(root: HTMLElement, config: OfficeExportConfig) {
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const preview = root.querySelector<HTMLElement>('[data-preview]');
  const meta = root.querySelector<HTMLElement>('[data-preview-meta]');
  const selection = root.querySelector<HTMLElement>('[data-selection]')!;
  const upload = root.querySelector<HTMLButtonElement>('[data-upload]')!;
  const retry = root.querySelector<HTMLButtonElement>('[data-retry]')!;
  const replaces = [...root.querySelectorAll<HTMLButtonElement>('[data-replace]')];
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const errorSummary = root.querySelector<HTMLElement>('[data-error-summary]')!;
  const errorText = root.querySelector<HTMLElement>('[data-error]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const resultNote = root.querySelector<HTMLElement>('[data-result-note]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const title = root.querySelector<HTMLElement>('[data-title]')!;

  const appReset = document.querySelector<HTMLButtonElement>('[data-app-reset]');
  let selectionId = 0;
  let file: File | undefined;
  let jobId: string | undefined;
  let polling = false;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  choose.disabled = false;

  function showError(message: string) {
    errorText.textContent = message;
    errorSummary.hidden = false;
    errorSummary.focus();
  }

  function clearMessages() {
    errorText.textContent = '';
    errorSummary.hidden = true;
    result.hidden = true;
  }

  function setBusy(busy: boolean) {
    polling = busy;
    upload.disabled = busy;
    retry.disabled = busy;
    choose.disabled = busy;
    for (const btn of replaces) btn.disabled = busy;
    if (appReset) appReset.disabled = busy;
    root.setAttribute('aria-busy', String(busy));
  }

  function reset() {
    selectionId++;
    if (document.body.classList.contains('tool-workspace-active')) document.body.classList.add('app-empty');
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = undefined;
    setBusy(false);
    file = undefined;
    jobId = undefined;
    picker.value = '';
    if (preview) releaseFilePreview(preview);
    workspace.hidden = true;
    retry.hidden = true;
    upload.hidden = false;
    status.textContent = '';
    selection.textContent = '';
    clearMessages();
  }

  async function validate(candidate: File): Promise<string> {
    if (!/\.pdf$/i.test(candidate.name)) return 'Choose a PDF file (.pdf).';
    if (!candidate.size) return `"${candidate.name}" is empty. Choose a file that contains data.`;
    if (candidate.size > officeServerBytes) {
      return `"${candidate.name}" exceeds the 10 MB limit. Choose a smaller file.`;
    }
    const head = new Uint8Array(await candidate.slice(0, 5).arrayBuffer());
    if (!pdfMagic.every((byte, index) => head[index] === byte)) {
      return 'This file is not a valid PDF. Choose an unlocked .pdf file.';
    }
    return '';
  }

  async function select(candidate: File) {
    pickError.textContent = '';
    reset();
    const id = selectionId;
    const issue = await validate(candidate);
    if (id !== selectionId) return;
    if (issue) {
      pickError.textContent = issue;
      return;
    }
    file = candidate;
    selection.textContent = `${candidate.name} · ${(candidate.size / 1024).toFixed(0)} KB — uploads only when you choose Upload and convert.`;
    document.body.classList.add('tool-workspace-active');
    document.body.classList.remove('app-empty');
    workspace.hidden = false;
    if (preview && meta) void renderFilePreview(preview, meta, [candidate], 'en').catch(() => {});
    title.focus();
  }

  async function pollOnce(id: string): Promise<JobPoll> {
    const response = await fetch(`/api/office-jobs/?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404) throw new Error('Unknown conversion job.');
    if (!response.ok) throw new Error('Conversion is unavailable right now. Try again later.');
    return (await response.json()) as JobPoll;
  }

  function renderTerminal(job: JobPoll) {
    setBusy(false);
    if (job.status === 'succeeded' && job.downloadUrl) {
      resultNote.textContent = job.message ?? config.readyNote;
      download.href = job.downloadUrl;
      download.download = `${fileStem(file?.name ?? 'document')}${config.extension}`;
      download.textContent = `Download ${config.kindLabel} file ${download.download}`;
      result.hidden = false;
      retry.hidden = true;
      status.textContent = 'Conversion finished.';
      download.focus();
      return;
    }
    retry.hidden = !(job.status === 'failed' && job.retryable);
    const deleted = job.uploadDeleted ? ' Your upload was deleted and no file was produced.' : '';
    showError(`${job.message ?? 'Conversion failed.'}${deleted}`);
    status.textContent = job.status === 'failed' ? 'Conversion failed.' : 'Conversion finished.';
  }

  async function pollLoop(id: string, started: number, wait: number) {
    if (jobId !== id) return;
    let job: JobPoll;
    try {
      job = await pollOnce(id);
    } catch (error) {
      if (jobId !== id) return;
      setBusy(false);
      showError(error instanceof Error ? error.message : 'Conversion is unavailable right now.');
      status.textContent = 'Conversion failed.';
      return;
    }
    if (jobId !== id) return;
    if (job.status === 'queued' || job.status === 'processing') {
      status.textContent = job.status === 'queued'
        ? 'Job queued — waiting for the converter…'
        : 'Converting on the server…';
      if (Date.now() - started > officePollTimeoutMs) {
        setBusy(false);
        showError('The job took too long. You can retry it without uploading again.');
        retry.hidden = false;
        return;
      }
      pollTimer = setTimeout(() => void pollLoop(id, started, Math.min(wait * 2, officePollMaxMs)), wait);
      return;
    }
    renderTerminal(job);
  }

  async function start() {
    if (!file || polling) return;
    clearMessages();
    retry.hidden = true;
    setBusy(true);
    status.textContent = 'Uploading and starting the conversion job…';
    const body = new FormData();
    body.append('document', file, file.name);
    body.append('direction', config.direction);
    let created: { id: string };
    try {
      const response = await fetch('/api/office-jobs/', { method: 'POST', body });
      if (response.status === 413) {
        throw new Error('The file exceeds the 10 MB limit. Choose a smaller file.');
      }
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? 'Conversion is unavailable right now. Try again later.');
      }
      created = (await response.json()) as { id: string };
    } catch (error) {
      setBusy(false);
      showError(error instanceof Error ? error.message : 'Conversion is unavailable right now.');
      status.textContent = 'Conversion failed.';
      return;
    }
    jobId = created.id;
    upload.hidden = true;
    void pollLoop(created.id, Date.now(), officePollStartMs);
  }

  async function retryJob() {
    if (!jobId || polling) return;
    clearMessages();
    setBusy(true);
    status.textContent = 'Retrying the conversion job…';
    try {
      const response = await fetch('/api/office-jobs/retry/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: jobId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? 'This job cannot be retried.');
      }
      const next = (await response.json()) as { id: string };
      jobId = next.id;
      upload.hidden = true;
      void pollLoop(next.id, Date.now(), officePollStartMs);
    } catch (error) {
      setBusy(false);
      showError(error instanceof Error ? error.message : 'This job cannot be retried.');
      status.textContent = 'Conversion failed.';
    }
  }

  choose.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const [candidate] = [...(picker.value ? picker.files ?? [] : [])];
    picker.value = '';
    if (candidate) void select(candidate);
  });
  drop.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    drop.setAttribute('data-over', '');
  });
  drop.addEventListener('dragleave', (event) => {
    if (!(event.relatedTarget instanceof Node) || !drop.contains(event.relatedTarget)) {
      drop.removeAttribute('data-over');
    }
  });
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.removeAttribute('data-over');
    const [candidate] = event.dataTransfer?.files ? [...event.dataTransfer.files] : [];
    if (candidate && !polling) void select(candidate);
  });
  upload.addEventListener('click', () => void start());
  retry.addEventListener('click', () => void retryJob());
  function startOver() {
    reset();
    choose.focus();
  }
  for (const btn of replaces) btn.addEventListener('click', startOver);
  appReset?.addEventListener('click', startOver);
}
