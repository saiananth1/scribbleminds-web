import { AnnotationFlags, PDFDict, PDFDocument, PDFName, PDFSignature } from 'pdf-lib';
import { loadEditablePdf, savePdf } from '../../pdf/edit-pdf';
import { openLocalPdf } from '../../pdf/local-pdf';
import { addResult, checkPageCount, pdfStem } from '../../pdf/pdf-files';
import { addRasterPage } from '../../pdf/raster-pdf';
import { ToolError, type ToolProcessor, type ToolResult } from '../../types';

const maxPages = 30;
const formKey = PDFName.of('AcroForm');

export const process: ToolProcessor = async ({ files, fields, signal }) => {
  const [file] = files.pdf;
  const source = await loadEditablePdf(file, signal);
  checkPageCount(source.getPageCount(), maxPages);
  if (source.catalog.lookupMaybe(formKey, PDFDict)?.has(PDFName.of('XFA'))) {
    throw new ToolError('Dynamic XFA forms are unsupported. Export a standard PDF from your form reader first.');
  }

  let output = source;
  if (fields.mode === 'form') {
    const form = source.getForm();
    const entries = form.getFields();
    if (!entries.length) {
      throw new ToolError('This PDF has no standard form fields. Choose Render pages as images for a static copy.');
    }
    if (entries.some((entry) => entry instanceof PDFSignature || entry.acroField.getWidgets().some((widget) =>
      [AnnotationFlags.Invisible, AnnotationFlags.Hidden, AnnotationFlags.NoView]
        .some((flag) => widget.hasFlag(flag)),
    ))) {
      throw new ToolError('This form contains signature fields or hidden controls. Choose Render pages as images for a static copy.');
    }
    try {
      form.flatten({ updateFieldAppearances: false });
    } catch {
      throw new ToolError('Some form entries have no saved appearance. Save the completed form in a PDF reader, then try again.');
    }
    for (const page of source.getPages()) {
      const annotations = page.node.Annots()?.asArray() ?? [];
      if (annotations.some((annotation) =>
        source.context.lookupMaybe(annotation, PDFDict)?.get(PDFName.of('Subtype')) === PDFName.of('Widget'),
      )) {
        throw new ToolError('Some form controls could not be flattened. Choose Render pages as images for a static copy.');
      }
    }
    source.catalog.delete(formKey);
  } else {
    const local = await openLocalPdf(file, { signal, maxPages });
    try {
      output = await PDFDocument.create();
      for (let page = 1; page <= local.pageCount; page += 1) {
        await addRasterPage(output, local, page, signal);
      }
    } finally {
      await local.close();
    }
  }

  const pageCount = source.getPageCount();
  const artifacts: ToolResult[] = [];
  const saved = await savePdf(output, `${pdfStem(file.name)}-flattened.pdf`, signal);
  saved.note = fields.mode === 'form'
    ? `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} · form entries permanent, text still searchable`
    : `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} · rendered as images, no selectable text`;
  addResult(artifacts, saved);
  return artifacts;
};
