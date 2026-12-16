import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF to WebP — Small Page Images at 1.5×',
      description: 'Render the first pages of a PDF as WebP images at quality 0.9 on your device. Set Max pages up to 30 and Scale from 0.5 to 3.',
      heading: 'Convert PDF to WebP',
    },
    marketing: {
      subtitle: 'Turn the opening pages of a PDF into lightweight WebP images for slides, chats, and galleries.',
      howToHeading: 'Render PDF pages as WebP',
      howToSteps: [
        'Choose a PDF file to convert.',
        'Set Max pages (up to 30) and Scale (0.5 to 3, starting at 1.5).',
        'Select PDF To WebP, then download the single WebP or the ZIP bundle.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'First N pages at your scale',
          body: 'Max pages keeps 1 to 30 opening pages; Scale runs 0.5 to 3 from 1.5. One page downloads alone, more arrive as a ZIP.',
        },
        {
          icon: 'compress',
          title: 'WebP quality without the bloat',
          body: 'Pages encode at WebP quality 0.9 with a 2,600 px side cap, so decks and galleries stay sharp while weighing less than PNG.',
        },
        {
          icon: 'info',
          title: 'Know the browser fallback',
          body: 'If the browser cannot write WebP, the run reports it directly. Render the same pages with PDF to PNG instead.',
        },
      ],
      faqsHeading: 'PDF to WebP questions',
      faqs: [
        {
          question: 'Which pages export when I set Max pages to 5?',
          answer: 'The first five pages, 1 through 5. This tool takes no page ranges — to export later pages, use PDF to PNG or PDF to JPG with a Pages to export range.',
        },
        {
          question: 'What do I download for one page versus many?',
          answer: 'One page downloads on its own as report-page-01.webp. Two or more arrive bundled in a report-webp.zip with one numbered WebP per page.',
        },
        {
          question: 'What does the Scale number change?',
          answer: 'Scale multiplies the render size from 0.5 to 3, starting at 1.5. Larger values sharpen small text but grow each file; every page stays within a 2,600 px side and 16 megapixels.',
        },
        {
          question: 'Why did the export point me at PNG?',
          answer: 'Some browsers cannot encode WebP from a canvas. When that happens the run fails with a message pointing at PDF to PNG, which every modern browser supports.',
        },
      ],
      relatedSlugs: ['pdf-to-png', 'pdf-to-jpg', 'compress-pdf'],
    },
  },
};

export default editorial;
