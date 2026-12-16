import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF to PNG Converter — Lossless Page Images',
      description: 'Export up to 30 PDF pages to lossless white-backed PNGs at 2× scale (up to 4,000 px), keep custom page order, and download singly or as a ZIP.',
    },
    marketing: {
      subtitle: 'Export selected PDF pages as lossless PNGs on white to keep fine chart lines, tables, and small lettering sharp.',
      howToHeading: 'Export PDF pages as lossless PNGs',
      howToSteps: [
        'Pick an unlocked PDF up to 20 MB and 100 pages using Choose PDF.',
        'Enter ranges like 1, 3–5 in Pages to export, or leave blank for 30 pages or fewer.',
        'Select Convert to PNG, then download individual PNGs or the ZIP bundle.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Lossless PNG storage without JPEG artifacts',
          body: 'Saves every rendered pixel verbatim so table borders, CAD lines, and small footnotes avoid compression blur.',
        },
        {
          icon: 'sliders',
          title: '2× pixel scaling with 4,000 px side cap',
          body: 'Doubles PDF point size to 1,190 × 1,684 px for A4 and clamps wide sheets at 4,000 px or 16 MP.',
        },
        {
          icon: 'layers',
          title: 'Ordered page batches up to 30 pages',
          body: 'Comma-separated picks like 2, 1 export in your entered sequence without repeating duplicate page numbers.',
        },
      ],
      faqsHeading: 'PDF to PNG questions',
      faqs: [
        {
          question: 'Does PDF to PNG keep a transparent background?',
          answer: 'No. Every page is drawn onto a solid white canvas before PNG encoding, matching printed paper. A logo or diagram from a white-page PDF arrives inside an opaque white rectangle.',
        },
        {
          question: 'Why is the PNG much larger than the original PDF or a JPG?',
          answer: 'Vector text and shapes become uncompressed pixel grids before lossless PNG compression, and scanned photos keep every grain detail. If a photo-heavy page creates a huge PNG, export with PDF to JPG or shrink it in Compress Image.',
        },
        {
          question: 'What happens if my PDF has oversized architectural or poster pages?',
          answer: 'Pages normally render at 2× scale (1,224 × 1,584 px for US Letter), but any page whose doubled dimension exceeds 4,000 px or 16 megapixels is scaled down to fit—for example, a 2,400 × 1,800 pt sheet outputs at 4,000 × 3,000 px.',
        },
        {
          question: 'Can I search or copy text from the PNG files?',
          answer: 'No. All text on the page is rasterized into pixels. Keep the source PDF for searching, or use Extract Text from PDF to pull plain Unicode text.',
        },
      ],
      relatedSlugs: ['pdf-to-jpg', 'pdf-to-webp', 'pdf-to-text'],
    },
  },
};

export default editorial;
