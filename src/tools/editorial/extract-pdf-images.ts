import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Pull Photos from a PDF — Save Each JPEG',
      description: 'Copy each photo stored in a PDF into its own JPG file. Keep the original stored quality, right in your browser, with the PDF left unchanged.',
    },
    marketing: {
      subtitle: 'Save the photos stored inside a PDF as separate JPG files, at the same quality the PDF keeps them.',
      howToHeading: 'Pull out the stored photos',
      howToSteps: [
        'Pick the PDF that holds the photos with Choose PDF.',
        'Select Extract JPEGs to copy out the stored photos.',
        'Download each JPG and check it shows the photo you need.',
      ],
      features: [
        {
          icon: 'image',
          title: 'Keep the stored quality',
          body: 'Each JPG matches the photo stored in the PDF. Nothing is resized or recompressed.',
        },
        {
          icon: 'layers',
          title: 'Repeated pictures save once',
          body: 'A logo reused on five pages downloads once. Each separately stored photo gets its own file.',
        },
      ],
      faqsHeading: 'Extract Images from PDF questions',
      faqs: [
        {
          question: 'Will the JPG keep its original quality?',
          answer: 'Yes, for photos this tool supports. The download matches the stored photo in both content and size.',
        },
        {
          question: 'Why is a picture I can see missing from the downloads?',
          answer: 'That picture is stored in another format or drawn from shapes and lines. This tool copies stored JPEG photos only. PDF to JPG and PDF to PNG save the visible page as a new image instead.',
        },
        {
          question: 'Why did a logo on several pages download only once?',
          answer: 'Those pages share one stored copy. Shared pictures save once, while separately stored photos each get a file.',
        },
        {
          question: 'What can I run through this tool?',
          answer: 'Use one unlocked PDF per run. Each run saves a limited set of JPGs, so split a long file into smaller page sets when there are more photos.',
        },
      ],
      relatedSlugs: ['pdf-to-jpg', 'pdf-to-png', 'split-pdf'],
    },
  },
};

export default editorial;
