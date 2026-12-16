import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF to WebP Converter — Render Pages for Web',
      description: 'Convert PDF pages 1 to 30 into 90%-quality WebP images at 0.5× to 3× scale (max 2,600 px), and download one image or a ZIP bundle.',
    },
    marketing: {
      subtitle: 'Render the opening pages of a PDF as compact WebP images with configurable scale for web docs and previews.',
      howToHeading: 'Render PDF pages to WebP',
      howToSteps: [
        'Pick an unlocked PDF up to 20 MB and 100 pages using Choose file.',
        'Set Max pages (1–30, within your document’s page count) and Scale (0.5–3).',
        'Select PDF To WebP, then save the WebP or ZIP archive with Download.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Adjustable 0.5× to 3× page scale',
          body: 'Default 1.5× turns US Letter into 918 × 1,188 px WebP, while 3× outputs up to 2,600 px per side.',
        },
        {
          icon: 'compress',
          title: '90%-quality WebP encoding on white',
          body: 'Encodes pages at 0.9 WebP quality on a solid white canvas, giving smaller web payloads than lossless PNG.',
        },
        {
          icon: 'download',
          title: 'Direct image preview or ZIP export',
          body: 'Exports a single page directly as page-01.webp with preview, or packages two to 30 pages into one ZIP.',
        },
      ],
      faqsHeading: 'PDF to WebP questions',
      faqs: [
        {
          question: 'What should I set Max pages to for a short PDF?',
          answer: 'Set Max pages to the number of pages you want exported, starting from page 1 and capped at 30. If your PDF has only four pages, lower Max pages from the default 10 to 4 so rendering stops at the end of the file.',
        },
        {
          question: 'Can I export a middle page range like pages 5–8?',
          answer: 'No. This tool always exports sequentially from page 1 up to Max pages. To extract specific non-contiguous pages or ranges such as 5–8, use Convert PDF to JPG or Convert PDF to PNG instead.',
        },
        {
          question: 'How does Scale affect WebP pixel dimensions?',
          answer: 'A 595 × 842 pt A4 page renders at 892 × 1,263 px at the default 1.5× scale, or 1,785 × 2,526 px at 3× scale. Any side above 2,600 px or 16 megapixels is capped automatically.',
        },
        {
          question: 'What happens if my browser cannot encode WebP?',
          answer: 'Canvas WebP encoding depends on browser support; if WebP export fails, use Convert PDF to PNG or Convert PDF to JPG for universal canvas rendering.',
        },
      ],
      relatedSlugs: ['pdf-to-png', 'pdf-to-jpg', 'pdf-screenshot'],
    },
  },
};

export default editorial;
