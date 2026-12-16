import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compress PDF — Compare Three Compression Levels',
      description: 'Shrink a PDF in your browser. Keep text selectable with Basic, or try Moderate or Strong for scans. Compare the result with your upload limit.',
    },
    marketing: {
      subtitle: 'Keep text searchable in reports and forms, or shrink scanned pages to fit an upload limit.',
      howToHeading: 'How to compress a PDF',
      howToSteps: [
        'Choose an unlocked PDF up to 10 MB and 100 pages.',
        'Pick a compression level, check the estimate and select Compress PDF.',
        'Download the PDF and check the file size and fine print.',
      ],
      features: [],
      faqsHeading: 'Compress PDF',
      faqs: [
        {
          question: 'Can I compress to a specific size, such as 500 KB?',
          answer: 'You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Try another compress option” to change levels without selecting the file again.',
        },
        {
          question: 'Why did my PDF get bigger after compression?',
          answer: 'Basic can add a few bytes to an already compact file. With Moderate or Strong, a picture of a page of text can take up more space than the text itself.',
        },
        {
          question: 'Will the page size change?',
          answer: 'All three levels keep the same page dimensions. Strong can soften small print, so zoom in to check numbers and footnotes.',
        },
        {
          question: 'Can I compress a password-protected PDF?',
          answer: 'Open it in Unlock PDF and enter its password. Then select the unlocked copy here.',
        },
      ],
      relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'merge-pdf'],
    },
  },
};

export default editorial;
