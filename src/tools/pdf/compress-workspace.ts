import { fileSize, type Locale } from '../../i18n';
import type { ToolJob } from '../types';
import { encodeCanvas } from './canvas';
import { COMPRESS_LEVELS, parseCompressLevel, type CompressLevel } from './compress-levels';
import { openLocalPdf } from './local-pdf';
import { runQpdf } from './qpdf-client';

const estimateTimeoutMs = 15_000;

/**
 * Approximate pre-run size estimate for the compress strength choice.
 * Basic probes the real structural outcome; Moderate/Strong extrapolate from
 * the first rendered page. A failed or slow probe hides the line silently so
 * it never blocks changing level or starting a run.
 */
export function attachCompressWorkspace(form: HTMLFormElement) {
  const estimate = form.querySelector<HTMLElement>('[data-compress-estimate]');
  if (!estimate) return;
  const line: HTMLElement = estimate;
  const locale = (JSON.parse(form.dataset.browserTool!) as { locale: Locale }).locale;
  const radios = [...form.querySelectorAll<HTMLInputElement>('input[name="level"]')];
  if (!radios.length) return;

  let files: File[] = [];
  let probe: AbortController | undefined;

  const selectedLevel = (): CompressLevel =>
    parseCompressLevel(radios.find((radio) => radio.checked)?.value);

  const hideEstimate = () => {
    line.hidden = true;
    line.textContent = '';
  };

  const showEstimate = (original: number, predicted: number) => {
    if (!Number.isFinite(predicted) || predicted <= 0) {
      hideEstimate();
      return;
    }
    const saving = Math.round(((original - predicted) / original) * 100);
    const delta = saving >= 1 ? `save ~${saving}%` : 'about the same size';
    line.hidden = false;
    line.textContent = `Estimate ~${fileSize(predicted, locale)} · ${delta}. Approximate — actual size appears after compression.`;
  };

  async function probeBasic(file: File, signal: AbortSignal): Promise<number> {
    const bytes = await file.arrayBuffer();
    signal.throwIfAborted();
    const disposers: Array<() => void> = [];
    try {
      const output = await runQpdf(
        { operation: 'compress', bytes },
        { signal, onDispose: (release) => { disposers.push(release); } } as ToolJob,
      );
      return output.byteLength;
    } finally {
      for (const dispose of disposers) dispose();
    }
  }

  async function probeRaster(file: File, level: 'moderate' | 'strong', signal: AbortSignal): Promise<number> {
    const settings = COMPRESS_LEVELS[level];
    const local = await openLocalPdf(file, { signal, maxPages: 100 });
    try {
      const size = await local.pageSize(1);
      signal.throwIfAborted();
      const rendered = await local.renderPage(1, {
        scale: Math.min(4, settings.maxSide / Math.max(size.width, size.height)),
        maxSide: settings.maxSide,
        maxPixels: 16_000_000,
        signal,
      });
      try {
        signal.throwIfAborted();
        const blob = await encodeCanvas(rendered.canvas, 'image/jpeg', settings.quality);
        return Math.max(1, Math.round(blob.size * local.pageCount + local.pageCount * 1200));
      } finally {
        rendered.release();
      }
    } finally {
      await local.close().catch(() => {});
    }
  }

  async function update() {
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
    const timer = window.setTimeout(() => controller.abort(), estimateTimeoutMs);
    line.hidden = false;
    line.textContent = 'Estimating approximate size…';
    try {
      const predicted = level === 'basic'
        ? await probeBasic(file, controller.signal)
        : await probeRaster(file, level, controller.signal);
      if (probe !== controller || controller.signal.aborted) return;
      showEstimate(file.size, predicted);
    } catch {
      if (probe === controller) hideEstimate();
    } finally {
      window.clearTimeout(timer);
      if (probe === controller) probe = undefined;
    }
  }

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
    probe?.abort();
    probe = undefined;
  });
  form.addEventListener('compress-retry', () => {
    void update();
  });
}
