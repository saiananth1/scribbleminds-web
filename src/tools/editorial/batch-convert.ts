import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Batch Convert Images — PNG, JPG & WebP to ZIP',
      description: 'Convert many images to one PNG, JPG, or WebP format at a shared Quality. One file downloads alone; a batch arrives as a ZIP.',
    },
    marketing: {
      subtitle: 'Load the batch once, choose Format and Quality, and export every file in the same output format.',
      howToHeading: 'Convert a batch to one format',
      howToSteps: [
        'Choose the image files to convert in one run.',
        'Set Format to PNG, JPG, or WebP and Quality, 85 by default.',
        'Select Batch Convert and download the single file or the ZIP.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'One format across the batch',
          body: 'Every file leaves with the same extension, such as sunset.webp, while dimensions and alpha channels stay intact.',
        },
        {
          icon: 'shield',
          title: 'Whole batch guarded at once',
          body: 'An undecodable file or a picture past the 40-megapixel canvas cap stops the run before any partial download.',
        },
        {
          icon: 'sliders',
          title: 'Quality rounds and clamps',
          body: 'Quality rounds to whole numbers between 1 and 100, matching the JPG, WebP, and PNG encoders behind each format.',
        },
      ],
      faqsHeading: 'Batch Convert questions',
      faqs: [
        {
          question: 'What is the difference from Batch Compress?',
          answer: 'Both convert formats, but Batch Compress defaults to JPG at Quality 70 with a per-file savings table, while Batch Convert defaults to PNG at Quality 85. Use Compress to shrink photos and Convert to normalize formats.',
        },
        {
          question: 'Why did my 21-file batch fail?',
          answer: 'Only the first 20 files decode, so a 21st file breaks the run instead of being skipped. Split the set into smaller groups and convert each separately.',
        },
        {
          question: 'Does transparency survive conversion?',
          answer: 'Yes when the target supports it. A transparent PNG corner stays transparent in WebP and PNG output, while JPG has no alpha channel and fills transparent areas.',
        },
      ],
      relatedSlugs: ['image-convert', 'batch-compress', 'png-to-jpg'],
    },
  },
};

export default editorial;
