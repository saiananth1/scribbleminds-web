import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Folder Overview — Counts by Subfolder & Type',
      description: 'Count files and total byte sizes across folder paths and lowercase file extensions, sorted heaviest-first with the single largest file named upfront.',
    },
    marketing: {
      subtitle: 'Summarize file counts and byte totals by folder path and lowercase extension to spot bloated subfolders and dominant formats.',
      howToHeading: 'Summarize files by folder and type',
      howToSteps: [
        'Drop files or select Choose files to load a selection.',
        'Select Folder Overview to tally folders and extensions.',
        'Read folder totals sorted by size, then check the extension breakdown below.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Subfolder totals sorted by bytes',
          body: 'Groups files sharing a folder path and sorts heaviest directories to the top alongside per-folder file counts.',
        },
        {
          icon: 'layers',
          title: 'Combined extension breakdown',
          body: 'Merges uppercase and lowercase suffixes under one row in the same table and ranks formats from largest to smallest.',
        },
        {
          icon: 'info',
          title: 'Highlights the heaviest single file',
          body: 'Names the largest individual file and total byte count in the summary line without reading file contents.',
        },
      ],
      faqsHeading: 'Folder Overview questions',
      faqs: [
        {
          question: 'Why do all files appear under (root / no folder path)?',
          answer: 'The file input selects individual files without directory mode, so picked files carry no relative folder path and collect under (root / no folder path). Folder rows populate only when the browser supplies relative paths.',
        },
        {
          question: 'Are folders and extensions sorted alphabetically or by size?',
          answer: 'Both sections sort descending by total byte size using 1,024-byte KB and MB units, keeping equal-sized entries in first-seen order.',
        },
        {
          question: 'Can I add a second batch of files to the current totals?',
          answer: 'No. Picking or dropping a new selection replaces the previous set, and there are no depth limits or filename filters.',
        },
      ],
      relatedSlugs: ['file-size-analyzer', 'duplicate-files', 'file-type-detector'],
    },
  },
};

export default editorial;
