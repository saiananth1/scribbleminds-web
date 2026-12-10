import { ToolError, type ToolProcessor, type ToolResult } from '../types';
import { maxDimension, maxPixels } from './formats';
import type { ImageTask, WorkerRequest, WorkerResponse } from './protocol';

function hasRemoteAssets(xml: string) {
  const scrubbed = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\sxmlns(?::[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g, '');
  return /https?:\/\//i.test(scrubbed)
    || /\bhref\s*=\s*("|')(?!data:|#)/i.test(scrubbed)
    || /url\(\s*("|')?(?!data:|#)/i.test(scrubbed)
    || /@import\b/i.test(scrubbed);
}

async function rasterizeSvg(file: File, invalid: string, dimensions: string, signal: AbortSignal) {
  const xml = await file.text();
  signal.throwIfAborted();
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ToolError(invalid);
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg' || root.querySelector('parsererror')) {
    throw new ToolError(invalid);
  }

  const viewBox = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const length = (name: string, viewBoxIndex: number) => {
    const value = root.getAttribute(name)?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[viewBoxIndex];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) throw new ToolError(invalid);
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) throw new ToolError(dimensions);

  const svg = root as unknown as SVGSVGElement;
  svg.style.setProperty('width', `${width}px`, 'important');
  svg.style.setProperty('height', `${height}px`, 'important');
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  // SVG in image context disables scripts and external document requests in the browser.
  for (const animation of root.querySelectorAll('animate, animateMotion, animateTransform, set')) animation.remove();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }));
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    image.src = url;
    await image.decode().catch(() => { throw new ToolError(invalid); });
    signal.throwIfAborted();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new ToolError(invalid);
    context.drawImage(image, 0, 0, width, height);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new ToolError(invalid);
    return { file: new File([png], file.name, { type: png.type }), remoteAssets: hasRemoteAssets(xml) };
  } finally {
    URL.revokeObjectURL(url);
    image.removeAttribute('src');
    canvas.width = canvas.height = 0;
  }
}

function runFile(worker: Worker, request: WorkerRequest, signal: AbortSignal, messages: Readonly<Record<string, string>>) {
  return new Promise<WorkerResponse>((resolve, reject) => {
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
    }
    function abort() {
      finish();
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      finish();
      reject(new ToolError(messages.timeout));
    }, 35_000);
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      finish();
      resolve(event.data);
    };
    worker.onerror = worker.onmessageerror = () => {
      finish();
      reject(new ToolError(messages.worker));
    };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    else worker.postMessage(request);
  });
}

export function imageProcessor(task: ImageTask): ToolProcessor {
  return async ({ files, fields, messages, signal, onDispose, onWarning }) => {
    const worker = new Worker(new URL('./image-worker.ts', import.meta.url), { type: 'module' });
    onDispose(() => worker.terminate());
    const outputs: ToolResult[] = [];
    const warnings: string[] = [];
    const exactSize = 'edit' in task && task.edit === 'compress';
    let resultBytes = 0;
    for (const original of files.image) {
      signal.throwIfAborted();
      const logoMode = 'edit' in task && task.edit === 'watermark' && fields['watermark-mode'] === 'logo';
      const logoFile = logoMode ? files.logo?.[0] : undefined;
      if (logoMode && !logoFile) throw new ToolError(messages.settings);
      const svg = 'from' in task && task.from === 'svg';
      const raster = svg ? await rasterizeSvg(original, messages.invalid, messages.dimensions, signal) : undefined;
      const file = raster?.file ?? original;
      const reply = await runFile(worker, { file, task: svg ? { ...task, from: 'png' } : task, fields, ...(logoFile ? { logo: logoFile } : {}) }, signal, messages);
      if ('error' in reply) {
        const message = messages[reply.error] ?? messages.invalid;
        if (!onWarning || files.image.length === 1 || reply.error === 'settings' || reply.error === 'worker') {
          throw new ToolError(message);
        }
        warnings.push(`${original.name} could not be included. ${message}`);
        continue;
      }

      const { blob, extension, width, height } = reply;
      const pageCount = 'pageCount' in reply ? reply.pageCount : undefined;
      if (files.image.length > 1 && resultBytes + blob.size > 48 * 1024 * 1024) {
        warnings.push(`${original.name} could not be included. ${messages.batchOutput}`);
        continue;
      }
      const base = original.name.replace(/\.[^.]+$/, '').replace(/[/\\\x00-\x1f]/g, '_').trim() || 'image';
      const suffix = 'edit' in task ? `-${task.edit}` : '';
      let filename = `${base}${suffix}.${extension}`;
      for (let duplicate = 2; outputs.some((output) => output.filename === filename); duplicate++) {
        filename = `${base}${suffix}-${duplicate}.${extension}`;
      }
      outputs.push({
        blob,
        filename,
        exactSize,
        dimensions: { width, height },
        ...(raster?.remoteAssets && messages.svgRemote ? { notice: messages.svgRemote } : {}),
        ...('from' in task && task.from === 'tiff' && (pageCount ?? 1) > 1
          ? { note: `Exported page 1 of ${pageCount} — extra pages were omitted.` } : {}),
      });
      resultBytes += blob.size;
    }
    if (!outputs.length) throw new ToolError(warnings.join(' '));
    warnings.forEach((warning) => onWarning?.(warning));
    return outputs;
  };
}
