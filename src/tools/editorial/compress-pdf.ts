import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compress PDF — Compare Three Compression Levels',
      description: 'Shrink an unlocked PDF up to 10 MB and 100 pages. Keep selectable text with Basic, or shrink scans with Moderate or Strong to fit upload caps.',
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
          title: 'Three ways to shrink a PDF',
          body: 'Basic cleans up the PDF structure. Moderate and Strong also compress photos and scans.',
        },
        {
          icon: 'eye',
          title: 'Compare file sizes',
          body: 'Check the size and percentage saved for each level before downloading.',
        },
      ],
      faqsHeading: 'Compress PDF',
      faqs: [
        {
          question: 'Can I compress to a specific size, such as 500 KB?',
          answer: 'You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Try another level” to switch levels without selecting the file again.',
        },
        {
          question: 'What does “Already optimized” mean?',
          answer: 'The selected level would save less than 1%. You get the original file unchanged. If it contains photos, try another level.',
        },
        {
          question: 'What changes between Basic, Moderate, and Strong?',
          answer: 'All three levels keep selectable text and page dimensions. Basic preserves image quality. Moderate and Strong reduce the resolution of large photos and scans.',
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
