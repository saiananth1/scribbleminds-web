import { convertDocument } from '../../documents/browser-convert';
import { csvPdf } from '../../documents/csv-pdf';
import { htmlPdf } from '../../documents/html-pdf';
import { DocumentError, pdfFilename, textPdf } from '../../documents/text-pdf';
import { type InputFormat } from '../../image/formats';
import { imageProcessor } from '../../image/process-image';
import { exportPages } from '../../pdf/export-pages';
import { imagesToPdf, type Paper } from '../../pdf/image-pdf';
import { ToolError, type ToolJob } from '../../types';

function extensionOf(name: string) {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

const extensionToInputFormat: Record<string, InputFormat> = {
  bmp: 'bmp',
  webp: 'webp',
  avif: 'avif',
  gif: 'gif',
  tif: 'tiff',
  tiff: 'tiff',
  heic: 'heic',
  heif: 'heic',
  svg: 'svg',
  psd: 'psd',
  cr2: 'cr2',
  dng: 'dng',
};

const mimeToInputFormat: Record<string, InputFormat> = {
  'image/bmp': 'bmp',
  'image/x-bmp': 'bmp',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/tiff': 'tiff',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'image/svg+xml': 'svg',
  'image/vnd.adobe.photoshop': 'psd',
  'image/x-canon-cr2': 'cr2',
  'image/x-adobe-dng': 'dng',
};

export async function process(job: ToolJob) {
  const [file] = job.files.file;
  const ext = extensionOf(file.name);
  const type = file.type.toLowerCase();

  if (ext === 'pdf' || type === 'application/pdf') {
    const format = job.fields['pdf-output'] === 'png' ? 'png' : 'jpg';
    return exportPages({ ...job, files: { pdf: [file] }, fields: { pages: '' } }, format);
  }

  if (ext === 'txt' || (type === 'text/plain' && ext !== 'csv')) {
    return convertDocument({ ...job, files: { document: [file] } }, textPdf);
  }

  if (ext === 'csv' || type === 'text/csv') {
    return convertDocument({ ...job, files: { document: [file] } }, csvPdf, Infinity);
  }

  if (ext === 'html' || ext === 'htm' || type === 'text/html') {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      job.signal.throwIfAborted();
      const output = await htmlPdf(bytes, job.signal);
      return [{ blob: new Blob([new Uint8Array(output)], { type: 'application/pdf' }), filename: pdfFilename(file.name) }];
    } catch (error) {
      if (error instanceof DocumentError) throw new ToolError(job.messages[error.key] ?? job.messages.invalid);
      throw error;
    }
  }

  const rawPaper = job.fields['paper-size'];
  const paper: Paper = rawPaper === 'letter' || rawPaper === 'fit' ? rawPaper : 'a4';
  const rawOrientation = job.fields['image-orientation'];
  const orientation = rawOrientation === 'landscape' ? 'landscape' : 'portrait';
  const rawMargin = job.fields['image-margin'];
  const fitMargin = rawMargin === 'small' || rawMargin === 'large' ? rawMargin : 'none';
  const directImage = ext === 'jpg' || ext === 'jpeg' || ext === 'png' || type === 'image/jpeg' || type === 'image/png';
  let prepared = file;
  if (!directImage) {
    const from = extensionToInputFormat[ext] ?? mimeToInputFormat[type];
    if (!from) throw new ToolError(job.messages.invalid);
    const convertImage = imageProcessor({ from, to: 'jpg' });
    const [converted] = await convertImage({ ...job, files: { image: [file] }, fields: {} });
    prepared = new File([converted.blob], converted.filename, { type: 'image/jpeg' });
  }
  const [pdfResult] = await imagesToPdf([prepared], [0], paper, false, job.signal, () => {}, { fitMargin, orientation });
  return [{ ...pdfResult, filename: pdfFilename(file.name) }];
}
