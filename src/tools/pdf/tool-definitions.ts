import { defineTool, type BrowserToolCopy, type ToolCopy, type ToolField } from '../types';
import { pdfLimits } from './limits';

export type PageEditMode = 'extract' | 'delete' | 'organize' | 'rotate' | 'crop';
export type WorkspaceMode = PageEditMode | 'merge' | 'view' | 'images' | 'scan';
export const workspaceSlugs: Record<WorkspaceMode, string> = {
  merge: 'merge-pdf',
  view: 'pdf-viewer',
  images: 'images-to-pdf',
  scan: 'scan-to-pdf',
  extract: 'extract-pdf-pages',
  delete: 'delete-pdf-pages',
  organize: 'organize-pdf',
  rotate: 'rotate-pdf-pages',
  crop: 'crop-pdf-pages',
};
export const workspaceActions: Record<WorkspaceMode, string> = {
  merge: 'Merge PDFs',
  view: 'Print PDF',
  images: 'Create PDF',
  scan: 'Save scanned PDF',
  extract: 'Extract selected pages',
  delete: 'Delete selected pages',
  organize: 'Save page order',
  rotate: 'Save rotations',
  crop: 'Crop selected pages',
};
export const localNote = 'This tool processes files on your device.';
export const unlockedNote = 'Use an unlocked PDF. Password-protected files need to be unlocked first.';
export const copiesNote = 'Document-level features such as bookmarks, interactive forms and digital signatures may not carry over.';

export function pdfWorkspace(mode: WorkspaceMode, copy: Omit<ToolCopy, 'processingNote'>) {
  return defineTool({
    slug: workspaceSlugs[mode],
    category: 'pdf',
    workflow: 'custom',
    copy: { en: { ...copy, processingNote: localNote } },
  });
}

export function pdfForm(slug: string, copy: Omit<BrowserToolCopy, 'processingNote' | 'files' | 'download' | 'success'>, fields: readonly ToolField[] = [], output = 'PDF') {
  return defineTool({
    slug,
    category: 'pdf',
    workflow: 'browser',
    inputs: [{ id: 'pdf', accept: ['.pdf', 'application/pdf'], minFiles: 1, maxFiles: 1, maxFileBytes: pdfLimits.fileBytes }],
    maxTotalBytes: pdfLimits.fileBytes,
    fields,
    copy: {
      en: {
        ...copy,
        processingNote: localNote,
        files: { pdf: { label: 'PDF document', choose: 'Choose PDF', formats: 'PDF (.pdf)' } },
        download: `Download ${output}`,
        success: `Your ${output} output is ready to download.`,
      },
    },
  });
}
