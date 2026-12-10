import { shareFormats, shareMaxBytes, shareMaxMiB } from './contracts';
import { formatExpiry } from './display';
import type { ToolResult } from '../tools/types';

let selectedResult: ToolResult | undefined;

export function canShareResult({ blob, filename }: ToolResult) {
  if (!blob.size || blob.size > shareMaxBytes) return false;
  const name = filename.toLowerCase();
  return Object.entries(shareFormats).some(([mime, extensions]) =>
    (!blob.type || blob.type === mime) && extensions.some((extension) => name.endsWith(extension)),
  );
}

export function openShareResult(result: ToolResult) {
  const dialog = document.querySelector<HTMLDialogElement>('[data-share-dialog]');
  if (!dialog || dialog.open || !canShareResult(result)) return;
  selectedResult = result;
  dialog.dispatchEvent(new Event('share-result'));
  dialog.showModal();
}

export async function hasSharingSession() {
  const response = await fetch('/api/sharing/session/', { cache: 'no-store' });
  if (!response.ok) throw new Error('Session unavailable');
  const { signedIn } = await response.json() as { signedIn: boolean };
  return signedIn;
}

export function attachShareForm(form: HTMLFormElement) {
  const fields = form.querySelector<HTMLFieldSetElement>('[data-share-fields]')!;
  const submit = form.querySelector<HTMLButtonElement>('[data-share-submit]')!;
  const status = form.querySelector<HTMLElement>('[data-share-status]')!;
  const error = form.querySelector<HTMLElement>('[data-share-error]')!;
  const linkBox = form.querySelector<HTMLElement>('[data-share-link]');
  const isResult = form.dataset.shareForm === 'result';
  let request: AbortController | undefined;

  form.addEventListener('share-reset', () => {
    request?.abort();
    selectedResult = undefined;
    form.reset();
    fields.hidden = false;
    fields.disabled = false;
    linkBox!.hidden = true;
    status.textContent = '';
    error.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (request) return;
    const body = new FormData(form);
    const result = selectedResult;
    if (isResult && !result) return;
    if (result && isResult) body.set('file', result.blob, result.filename);
    const file = body.get('file');
    error.textContent = '';
    if (file instanceof File && file.size > shareMaxBytes) {
      error.textContent = `Choose a file up to ${shareMaxMiB} MB.`;
      return;
    }
    request = new AbortController();
    const { signal } = request;
    fields.disabled = true;
    status.textContent = 'Uploading the file…';
    try {
      const response = await fetch(form.action, { method: 'POST', body, signal, redirect: 'error' });
      const payload = await response.json() as { id: string; link: string; expiresAt: string; error?: string };
      if (!response.ok) {
        error.textContent = payload.error ?? 'The file could not be shared. Try again.';
        if (isResult && response.status === 401) form.closest('dialog')?.dispatchEvent(new Event('share-result'));
        return;
      }
      if (!isResult) {
        const base = window.location.pathname.startsWith('/app/') ? '/app/documents/' : '/shared-files/';
        window.location.assign(`${base}?created=${encodeURIComponent(payload.id)}#new-share`);
        return;
      }
      const input = linkBox!.querySelector<HTMLInputElement>('[data-share-url]')!;
      const time = linkBox!.querySelector<HTMLTimeElement>('[data-share-expiry]')!;
      input.value = payload.link;
      time.dateTime = payload.expiresAt;
      time.textContent = formatExpiry(payload.expiresAt);
      linkBox!.hidden = false;
      fields.hidden = true;
      input.focus();
    } catch {
      if (!signal.aborted) error.textContent = 'The file could not be shared. Check your connection and try again.';
    } finally {
      fields.disabled = false;
      status.textContent = '';
      request = undefined;
    }
  });
  submit.disabled = false;
}

export function attachResultDialog(dialog: HTMLDialogElement) {
  const form = dialog.querySelector<HTMLFormElement>('[data-share-form]')!;
  const gate = dialog.querySelector<HTMLElement>('[data-share-gate]')!;
  const checking = dialog.querySelector<HTMLElement>('[data-share-checking]')!;
  const file = dialog.querySelector<HTMLElement>('[data-share-filename]')!;
  let check = 0;

  async function refresh() {
    const request = ++check;
    form.hidden = true;
    gate.hidden = true;
    checking.hidden = false;
    try {
      const signedIn = await hasSharingSession();
      if (request !== check) return;
      form.hidden = !signedIn;
      gate.hidden = signedIn;
    } catch {
      if (request === check) gate.hidden = false;
    } finally {
      if (request === check) checking.hidden = true;
    }
  }

  dialog.addEventListener('share-result', () => {
    file.textContent = selectedResult?.filename ?? '';
    void refresh();
  });
  dialog.addEventListener('close', () => {
    ++check;
    form.dispatchEvent(new Event('share-reset'));
  });
  gate.querySelector('button')!.addEventListener('click', () => void refresh());
}

export function attachShareCopy(root: HTMLElement) {
  const input = root.querySelector<HTMLInputElement>('[data-share-url]')!;
  const feedback = root.querySelector<HTMLElement>('[data-copy-status]')!;
  root.querySelector<HTMLButtonElement>('[data-copy-link]')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      feedback.textContent = 'Link copied.';
    } catch {
      input.focus();
      input.select();
      feedback.textContent = 'Link selected. Use your device’s copy action.';
    }
  });
}
