import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF to JPG Converter — Save Whole Pages',
      description: 'Render up to 30 PDF pages to 2× white-backed JPGs (max 4,000 px per side), preserve custom page order, and download singly or as a ZIP.',
    },
    marketing: {
      subtitle: 'Render selected PDF pages on a white background as 92%-quality JPG images for slides, emails, and uploads.',
      comparison: {
        title: 'Choose between a page image and an embedded photo',
        columns: ['Your goal', 'Use', 'Result'],
        rows: [
          ['Save a page with its text and layout', 'PDF to JPG', 'One rendered JPG per page. The text becomes pixels.'],
          ['Save a photo stored inside the PDF', 'Extract Images from PDF', 'Supported embedded JPEGs at their stored size.'],
          ['Keep text and diagrams perfectly sharp', 'PDF to PNG', 'One lossless PNG per page on white. Larger files, no JPEG artifacts.'],
        ],
      },
      howToHeading: 'Export PDF pages as JPG images',
      howToSteps: [
        'Pick an unlocked PDF up to 20 MB and 100 pages using Choose PDF.',
        'Enter ranges like 1, 3–5 in Pages to export, or leave it blank for 30 pages or fewer.',
        'Select Convert to JPG, then save pages with Download JPG or as a ZIP.',
      ],
      features: [
        {
          icon: 'image',
          title: '2× page rendering up to 4,000 px per side',
          body: 'Renders each page on white at 2× scale (1,224 × 1,584 px for US Letter) within 4,000 px and 16 MP caps.',
        },
        {
          icon: 'sliders',
          title: 'Custom page sequence and duplicate removal',
          body: 'Exports pages in the exact order entered (such as 2, 1) and skips repeated page numbers within a 30-page batch.',
        },
        {
          icon: 'download',
          title: 'Single-page download or multi-page ZIP bundle',
          body: 'One selected page downloads straight as a JPG; two to 30 pages offer individual files plus a combined ZIP archive.',
        },
      ],
      faqsHeading: 'PDF to JPG questions',
      faqs: [
        {
          question: 'How big are the exported JPG images?',
          answer: 'Pages render at 2× scale on white, capped at 4,000 pixels per side and 16 megapixels. A US Letter page (612 × 792 pt) becomes 1,224 × 1,584 px, an A4 page (595 × 842 pt) becomes 1,190 × 1,684 px, and a 2,400 × 1,800 pt sheet caps at 4,000 × 3,000 px.',
        },
        {
          question: 'How do I export a PDF that has more than 30 pages?',
          answer: 'You can open PDFs up to 100 pages and export in batches of 30 pages (and 80 MB total) by entering ranges like 1–30, then 31–60 in Pages to export.',
        },
        {
          question: 'Why does entering 5–3 fail while 2, 1 works?',
          answer: 'Each dash range must go from lower to higher page numbers, so write 3–5 instead of 5–3. Separate comma entries preserve your chosen sequence, so 2, 1 outputs page 2 first.',
        },
        {
          question: 'Can I extract original photos without text, or keep text selectable?',
          answer: 'PDF to JPG rasterizes the whole visible page at fixed 92% quality so text becomes pixels. Use Extract Images from PDF for original embedded JPEGs, or Extract Text from PDF to copy words.',
        },
      ],
      relatedSlugs: ['pdf-to-png', 'extract-pdf-images', 'images-to-pdf'],
    },
  },
};

export default editorial;
