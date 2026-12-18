import { csvPdf } from '../../documents/csv-pdf';
import { htmlPdf } from '../../documents/html-pdf';
import { DocumentError, decodeText, textPdf } from '../../documents/text-pdf';
import { type InputFormat } from '../../image/formats';
import { imageProcessor } from '../../image/process-image';
import {
  OfficeConvertError,
  convertOfficeBytes,
  officeInputFor,
  pdfFilename,
} from '../../office/convert-office';
import { ZipReadError, readZipEntries, zipEntryBytes } from '../../office/zip-entries';
import { imagesToPdf } from '../../pdf/image-pdf';
import { ToolError, type ToolJob, type ToolResult } from '../../types';

const supportedLabel = '.doc, .docx, .xlsx, .pptx, .odt, .ods, .odp, .rtf, .txt, .csv, .html, .jpg, .png, .webp, .bmp, .gif, .tiff, .avif, .heic, .svg';

const directImageExtensions = new Set(['jpg', 'jpeg', 'png']);

const convertibleImageFormats: Record<string, InputFormat> = {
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

const mimeByExtension: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  bmp: 'image/bmp',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  heic: 'image/heic',
  heif: 'image/heif',
  svg: 'image/svg+xml',
  psd: 'image/vnd.adobe.photoshop',
  cr2: 'image/x-canon-cr2',
  dng: 'image/x-adobe-dng',
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function isZipEntrySupported(filename: string): boolean {
  if (officeInputFor(filename)) return true;
  const ext = extensionOf(filename);
  return ext === 'txt' || ext === 'csv' || ext === 'html' || ext === 'htm'
    || directImageExtensions.has(ext)
    || ext in convertibleImageFormats;
}

/** Make result filenames unique: repeated stems become `stem-2.pdf`. */
function uniqueName(taken: Set<string>, entryName: string): string {
  const wanted = pdfFilename(entryName);
  if (!taken.has(wanted.toLowerCase())) {
    taken.add(wanted.toLowerCase());
    return wanted;
  }
  const stem = wanted.replace(/\.pdf$/i, '');
  let index = 2;
  while (taken.has(`${stem}-${index}.pdf`.toLowerCase())) index += 1;
  const name = `${stem}-${index}.pdf`;
  taken.add(name.toLowerCase());
  return name;
}

async function convertNonOfficeEntry(
  data: Uint8Array,
  filename: string,
  job: ToolJob,
): Promise<Blob> {
  const ext = extensionOf(filename);

  if (ext === 'txt') {
    const output = await textPdf(decodeText(data), job.signal);
    return new Blob([Uint8Array.from(output)], { type: 'application/pdf' });
  }

  if (ext === 'csv') {
    const output = await csvPdf(decodeText(data, zipEntryBytes), job.signal);
    return new Blob([Uint8Array.from(output)], { type: 'application/pdf' });
  }

  if (ext === 'html' || ext === 'htm') {
    const output = await htmlPdf(data, job.signal);
    return new Blob([Uint8Array.from(output)], { type: 'application/pdf' });
  }

  const rawBytes = Uint8Array.from(data);
  let prepared = new File([rawBytes], filename, { type: mimeByExtension[ext] ?? 'application/octet-stream' });
  if (!directImageExtensions.has(ext)) {
    const from = convertibleImageFormats[ext];
    if (!from) throw new DocumentError('invalid');
    const convertImage = imageProcessor({ from, to: 'jpg' });
    const [converted] = await convertImage({ ...job, files: { image: [prepared] }, fields: {} });
    prepared = new File([converted.blob], converted.filename, { type: 'image/jpeg' });
  }
  const [pdfResult] = await imagesToPdf([prepared], [0], 'a4', false, job.signal, () => {}, {
    fitMargin: 'none',
    orientation: 'portrait',
  });
  return pdfResult.blob;
}

export const process = async (job: ToolJob): Promise<readonly ToolResult[]> => {
  const [file] = job.files.archive ?? [];
  if (!file) throw new ToolError(job.messages.missing ?? 'Choose a file to continue.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  job.signal.throwIfAborted();

  let entries;
  try {
    entries = await readZipEntries(bytes, job.signal);
  } catch (error) {
    if (error instanceof ZipReadError) {
      if (error.kind === 'too-many') throw new ToolError(job.messages.tooMany ?? job.messages.invalid);
      if (error.kind === 'too-large') throw new ToolError(job.messages.tooLarge ?? job.messages.invalid);
      if (error.kind === 'encrypted') throw new ToolError(job.messages.encrypted ?? job.messages.invalid);
      throw new ToolError(job.messages.invalid);
    }
    throw error;
  }
  if (!entries.length) throw new ToolError(job.messages.invalid);

  const convertible = entries.filter(({ filename }) => isZipEntrySupported(filename));
  const skipped = entries.filter(({ filename }) => !isZipEntrySupported(filename));
  if (skipped.length) {
    job.onWarning?.(
      `Skipped ${skipped.length} unsupported ${skipped.length === 1 ? 'file' : 'files'}: ${skipped.map(({ filename }) => filename).join(', ')}. Supported: ${supportedLabel}.`,
    );
  }
  if (!convertible.length) {
    throw new ToolError(
      job.messages.unsupported
      ?? `This ZIP contains none of the supported documents (${supportedLabel}).`,
    );
  }

  const taken = new Set<string>();
  const outputs: ToolResult[] = [];
  for (const entry of convertible) {
    job.signal.throwIfAborted();
    try {
      if (officeInputFor(entry.filename)) {
        const pdf = await convertOfficeBytes(entry.data, entry.filename, job.signal);
        const data = Uint8Array.from(pdf);
        outputs.push({
          blob: new Blob([data.buffer], { type: 'application/pdf' }),
          filename: uniqueName(taken, entry.filename),
        });
      } else {
        const blob = await convertNonOfficeEntry(entry.data, entry.filename, job);
        outputs.push({
          blob,
          filename: uniqueName(taken, entry.filename),
        });
      }
    } catch (error) {
      if (error instanceof OfficeConvertError) {
        // An engine boot failure aborts the batch; per-file problems skip
        // the file so one bad entry cannot sink the other documents.
        if (error.kind === 'engine') throw new ToolError(job.messages.engine);
        job.onWarning?.(
          error.kind === 'encrypted'
            ? `Skipped password-protected “${entry.filename}”. Remove the password and try again.`
            : `Skipped “${entry.filename}”: it could not be converted.`,
        );
        continue;
      }
      if (error instanceof DocumentError || error instanceof ToolError) {
        job.onWarning?.(`Skipped “${entry.filename}”: it could not be converted.`);
        continue;
      }
      throw error;
    }
  }
  if (!outputs.length) throw new ToolError(job.messages.invalid);
  return outputs;
};
