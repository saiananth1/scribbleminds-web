import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'File Size Analyzer — Largest Files & Share',
      description: 'Rank chosen files from largest to smallest, check percentage shares of total space, and group combined sizes by lowercase file extension.',
    },
    marketing: {
      subtitle: 'Sort selected files largest-first to spot space hogs, check percentage shares, and roll up totals by lowercase extension.',
      howToHeading: 'Measure file and extension sizes',
      howToSteps: [
        'Select Choose files or drop multiple files into the area.',
        'Select File Size Analyzer to sort by byte size and group extensions.',
        'Read the summary line, per-file rows, and trailing extension totals.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Largest-first size ranking',
          body: 'Orders individual files from heaviest to lightest while keeping tied sizes in selection order and showing each file’s percentage share.',
        },
        {
          icon: 'layers',
          title: 'Case-insensitive extension rollups',
          body: 'Merges uppercase and lowercase suffixes such as .JPG and .jpg into one combined *.jpg row with file count.',
        },
        {
          icon: 'zap',
          title: 'Metadata-only size check',
          body: 'Reads only file names and byte lengths without reading contents, so even large media selections summarize promptly.',
        },
      ],
      faqsHeading: 'File Size Analyzer questions',
      faqs: [
        {
          question: 'Does it use 1,000-byte or 1,024-byte kilobytes?',
          answer: 'Sizes use 1,024-byte units labeled B, KB (to one decimal place), and MB (to two decimal places). Share percentages divide each file or extension group by the exact total bytes.',
        },
        {
          question: 'How are uppercase or double extensions grouped?',
          answer: 'Grouping splits at the last dot and converts to lowercase, so .JPG and .jpg merge under *.jpg, and archive.tar.gz groups under *.gz. Extensionless filenames like README appear under their lowercase name.',
        },
        {
          question: 'Why does a zero-byte selection show a dash for Share?',
          answer: 'When every selected file is 0 B, the total is zero, so the Share column displays — instead of dividing by zero. Selecting a new batch replaces the previous file list rather than appending.',
        },
      ],
      relatedSlugs: ['folder-inspector', 'duplicate-files', 'zip-tool'],
    },
  },
};

export default editorial;
