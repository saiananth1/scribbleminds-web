import { fileSize, type Locale } from '../../i18n';
import { deltaPercent } from '../result-summary';
import { parseCompressLevel, type CompressLevel } from './compress-levels';

const estimateTimeoutMs = 15_000;

// Measure the same candidate used by export. A slow preview never blocks a run.
export function attachCompressWorkspace(form: HTMLFormElement) {
  const estimate = form.querySelector<HTMLElement>('[data-compress-estimate]');
  if (!estimate) return;
  const label = estimate.querySelector<HTMLElement>('[data-estimate-label]')!;
  const size = estimate.querySelector<HTMLElement>('[data-estimate-size]')!;
  const source = estimate.querySelector<HTMLElement>('[data-estimate-original]')!;
  const delta = estimate.querySelector<HTMLElement>('[data-estimate-delta]')!;
  const bar = estimate.querySelector<HTMLElement>('[data-estimate-bar]')!;
  const locale = (JSON.parse(form.dataset.browserTool!) as { locale: Locale }).locale;
  const radios = [...form.querySelectorAll<HTMLInputElement>('input[name="level"]')];
  if (!radios.length) return;

  let files: File[] = [];
  let probe: AbortController | undefined;

  const selectedLevel = (): CompressLevel =>
    parseCompressLevel(radios.find((radio) => radio.checked)?.value);

  const hideEstimate = () => {
    estimate.hidden = true;
    estimate.removeAttribute('aria-busy');
  };

  const showEstimate = (original: number, predicted: number, sameAsBasic: boolean) => {
    if (original <= 0 || !Number.isFinite(predicted) || predicted <= 0) {
      hideEstimate();
      return;
    }
    const change = deltaPercent(original, predicted);
    const reduced = predicted < original;
    label.textContent = !reduced
      ? 'Already optimized'
      : sameAsBasic
        ? 'Same as Basic · no extra image savings'
        : 'Estimated size';
    size.textContent = fileSize(predicted, locale);
    source.textContent = reduced ? fileSize(original, locale) : '';
    delta.textContent = change;
    estimate.toggleAttribute('data-reduced', reduced);
    bar.style.width = `${Math.min(100, predicted / original * 100)}%`;
    estimate.removeAttribute('aria-busy');
  };

  const update = async () => {
    probe?.abort();
    const [file] = files;
    if (!file) {
      probe = undefined;
      hideEstimate();
      return;
    }
    const level = selectedLevel();
    const controller = new AbortController();
    probe = controller;
    const timer = window.setTimeout(() => {
      controller.abort();
      if (probe === controller) hideEstimate();
    }, estimateTimeoutMs);
    estimate.setAttribute('aria-busy', 'true');
    estimate.removeAttribute('data-reduced');
    label.textContent = 'Estimating size…';
    size.textContent = source.textContent = delta.textContent = '';
    estimate.hidden = false;
    try {
      const { prepareCompression } = await import('../definitions/compress-pdf/processor');
      const { blob, sameAsBasic } = await prepareCompression(file, level, controller.signal);
      if (probe !== controller || controller.signal.aborted) return;
      showEstimate(file.size, blob.size, sameAsBasic);
    } catch {
      if (probe === controller) hideEstimate();
    } finally {
      window.clearTimeout(timer);
      if (probe === controller) probe = undefined;
    }
  };

  window.addEventListener('pagehide', () => probe?.abort());
  form.addEventListener('tool-files', (event) => {
    files = [...((event as CustomEvent<readonly File[]>).detail ?? [])];
    void update();
  });
  form.addEventListener('change', (event) => {
    if (event.target instanceof HTMLElement && event.target.closest('input[name="level"]')) {
      void update();
    }
  });
  form.addEventListener('submit', () => {
    if (probe) hideEstimate();
    probe?.abort();
    probe = undefined;
  });
  form.addEventListener('compress-retry', () => {
    void update();
  });
}
