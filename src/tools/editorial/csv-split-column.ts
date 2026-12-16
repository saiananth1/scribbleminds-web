import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Split Column — Divide One Column',
      description: 'Split one CSV column into two to six new fields named header_1, header_2, and more. Set Column name and Parts, then copy the expanded output.',
    },
    marketing: {
      subtitle: 'Divide a chosen CSV column into numbered fields like full_name_1 and full_name_2, keeping every other column untouched.',
      howToHeading: 'Split one CSV column into several',
      howToSteps: [
        'Paste rows with a header row into Input text.',
        'Select CSV Split Column, then set Column name and Parts.',
        'Read the status line, then select Copy output.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Chunked splits named header_1 on',
          body: 'Divides each cell into non-space chunks of even width and writes them to new columns named after the source field.',
        },
        {
          icon: 'sliders',
          title: 'Parts clamped between two and six',
          body: 'Parts accepts 2 through 6 and rounds decimals, so 2.6 becomes 3; an empty or unknown Column name splits the first column.',
        },
        {
          icon: 'info',
          title: 'Short cells padded, extras dropped',
          body: 'Cells with fewer chunks than Parts gain empty cells, while extra chunks are dropped, so check long values before importing.',
        },
      ],
      faqsHeading: 'CSV Split Column questions',
      faqs: [
        {
          question: 'Why did New York City become New and York with Parts 2?',
          answer: 'Splitting takes chunks of non-whitespace of even width and keeps only the first Parts chunks. Three words with Parts 2 keep the first two chunks and drop City.',
        },
        {
          question: 'What happens to a single word like Madonna?',
          answer: 'It is chopped mid-word at an even width, so Madonna with Parts 2 becomes Mado and nna. This tool suits space-separated values, not substring extraction.',
        },
        {
          question: 'Do punctuation or commas split the cell?',
          answer: 'No. Pipes, hyphens, and slashes stay attached to their chunk, and a quoted comma moves with its piece, which is then quoted on output.',
        },
        {
          question: 'What if my Column name does not match?',
          answer: 'A blank, unknown, or case-mismatched name silently falls back to the first column, and the status line names the column actually split.',
        },
      ],
      relatedSlugs: ['csv-merge-columns', 'csv-validator', 'csv-formatter'],
    },
  },
};

export default editorial;
