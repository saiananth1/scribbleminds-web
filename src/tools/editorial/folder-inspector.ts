import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Folder Overview — Count Files by Folder & Type',
      description: 'Group chosen files by folder path and extension, rank each group by bytes, and read the largest-file summary line.',
    },
    marketing: {
      subtitle: 'Select a batch of files to tally folder totals, extension breakdowns, and the largest file in one read-only summary table.',
      howToHeading: 'Group files by folder and extension',
      howToSteps: [
        'Select Choose file(s) or drop multiple files into the area.',
        'Select Folder Overview to count the selection by folder path and extension.',
        'Read the folder rows, extension breakdown, and largest-file summary line.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Subfolder totals sorted by bytes',
          body: 'Splits each folder path at the last slash, totals files and bytes per folder, and ranks the heaviest folders first.',
        },
        {
          icon: 'grid',
          title: 'Extension rollup beside folder rows',
          body: 'Groups suffixes after the last dot in lowercase, so holiday.JPG and holiday.jpg share one combined row.',
        },
        {
          icon: 'shield',
          title: 'Read-only count with no cleanup risk',
          body: 'Reports names, counts, and sizes only; files are never renamed, moved, or deleted, and picking again replaces the set.',
        },
      ],
      faqsHeading: 'Folder Overview questions',
      faqs: [
        {
          question: 'Why do my files all group under one root row?',
          answer: 'Picker files arrive with an empty folder path, so they group under (root / no folder path) with a tip to drop a folder instead. Folder drops supply real paths like project-tree/photos, which then appear as separate rows.',
        },
        {
          question: 'How are rows ordered when totals tie?',
          answer: 'Folder rows and extension rows each sort by total bytes from heaviest to lightest, keeping selection order for equal totals. The single largest file is named in the summary line, with the first file winning exact size ties.',
        },
        {
          question: 'Does Folder Overview delete files or free space?',
          answer: 'No. It only counts and measures the current selection, with no downloads, no delete button, and no deduplication. Choosing new files replaces the previous set rather than adding to it.',
        },
      ],
      relatedSlugs: ['file-size-analyzer', 'duplicate-files', 'file-compare'],
    },
  },
};

export default editorial;
