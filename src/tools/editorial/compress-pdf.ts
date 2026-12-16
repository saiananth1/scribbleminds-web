import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compress PDF — Compare Three Compression Levels',
      description: 'Shrink an unlocked PDF up to 10 MB and 100 pages. Keep selectable text with Basic, or rebuild scans with Moderate or Strong to fit upload caps.',
      heading: 'Compress PDF',
    },
    marketing: {
      subtitle: 'Keep text searchable in reports and forms, or shrink scanned pages to fit an upload limit.',
      howToHeading: 'How to compress a PDF',
      howToSteps: [
        'Choose an unlocked PDF up to 10 MB and 100 pages.',
        'Pick a compression strength, check the live size estimate, and select Compress PDF.',
        'Download the PDF and check the file size and fine print.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Lossless Basic vs. image rebuilds',
          body: 'Basic runs qpdf stream compression to keep fonts sharp, while Moderate and Strong rebuild pages as capped JPEGs.',
        },
        {
          icon: 'eye',
          title: 'Live first-page size estimate',
          body: 'Previews an approximate byte size before running and shows the measured before-and-after delta on the Done card.',
        },
      ],
      faqsHeading: 'Compress PDF',
      faqs: [
        {
          question: 'Can I compress to a specific size, such as 500 KB?',
          answer: 'You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Not what you need? Try another compress option” to switch levels without selecting the file again.',
        },
        {
          question: 'Why did my PDF get bigger after compression?',
          answer: 'Basic can add a few bytes to an already compact file. With Moderate or Strong, a JPEG picture of a text-only page can take up more space than the original vector text.',
        },
        {
          question: 'What changes between Basic, Moderate, and Strong?',
          answer: 'All three levels keep the same page dimensions. Basic preserves selectable text and links, Moderate rebuilds pages as 78% JPEGs up to 1,700 px on the long edge, and Strong uses 62% quality up to 1,100 px.',
        },
        {
          question: 'Can I compress a password-protected PDF or export page images?',
          answer: 'Open password-protected files in Unlock PDF first and choose the unlocked copy here. After compressing, use Export As to save pages up to 30 pages as JPG or PNG images.',
        },
      ],
      relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'unlock-pdf'],
    },
  },
};

export default editorial;
