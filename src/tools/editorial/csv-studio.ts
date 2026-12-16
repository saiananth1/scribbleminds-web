import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Studio — Trim Cells & Drop Duplicates',
      description: 'Clean pasted CSV or TSV by trimming cell edges and dropping exact repeat rows. Review the counts line and copy the result or download cleaned.csv.',
    },
    marketing: {
      subtitle: 'Trim cell edges, drop exact repeat rows keeping the first copy, and download the cleaned comma-separated file.',
      howToHeading: 'Trim cells and drop repeat rows',
      howToSteps: [
        'Paste rows into Input text, or use Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Studio to trim every cell edge and drop exact repeats, keeping the first copy.',
        'Read the counts line, then copy the result or download cleaned.csv.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Edge trimming without collapsing',
          body: 'Removes leading and trailing spaces from each cell while keeping inner spacing exactly, so triple-spaced names never merge.',
        },
        {
          icon: 'copy',
          title: 'First copy kept, later repeats dropped',
          body: 'Compares trimmed rows case-sensitively and keeps the first occurrence, so Ana, ana, and ANA all survive as separate records.',
        },
        {
          icon: 'download',
          title: 'Counts line plus cleaned.csv',
          body: 'Shows Studio clean counts such as 4 to 3 data rows, and offers Copy output plus a cleaned.csv download of the full text.',
        },
      ],
      faqsHeading: 'CSV Studio questions',
      faqs: [
        {
          question: 'How is CSV Studio different from CSV Cleaner?',
          answer: 'Studio trims cell edges and always drops repeats, while Cleaner also collapses inner whitespace and lets you switch duplicate removal off. Use Studio for quick trims and Cleaner when padded variants should merge.',
        },
        {
          question: 'Why did my blank lines disappear?',
          answer: 'Lines with no visible characters are dropped by the parser before cleaning, and comma-only lines parse to zero rows. The counts line only covers rows that remain.',
        },
        {
          question: 'Does Studio change my delimiter?',
          answer: 'The delimiter is detected from the first line and output is always comma-separated CSV. Semicolon or tab input converts automatically with quoting preserved.',
        },
        {
          question: 'Is a repeated header line kept?',
          answer: 'No. There is no header exemption: a repeated header row counts as a duplicate and only the first copy is kept.',
        },
      ],
      relatedSlugs: ['csv-cleaner', 'csv-formatter', 'csv-validator'],
    },
  },
};

export default editorial;
