import { attachOfficeExport } from './office-export-workspace';

/** Ticket 10 entry point kept stable: same behavior, same strings. */
export function attachPdfToWord(root: HTMLElement) {
  attachOfficeExport(root, {
    kindLabel: 'Word',
    extension: '.docx',
    readyNote: 'Your editable Word file is ready to download.',
    direction: 'pdf-to-word',
  });
}
