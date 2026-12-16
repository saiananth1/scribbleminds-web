import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Solid Image Background — Transparent PNG',
      description: 'Clear solid or uniform backdrops using corner flood fill and Color tolerance (%) from 0% to 100%, up to 4 megapixels, into a transparent PNG.',
    },
    marketing: {
      subtitle: 'Select a clear background corner, set Color tolerance (%) from 0% to 100%, and export a transparent PNG cutout.',
      howToHeading: 'Clear a solid background to PNG',
      howToSteps: [
        'Choose one image up to 4 megapixels and 16 MiB.',
        'Pick Top left corner, Top right corner, Bottom left corner, or Bottom right corner and set Color tolerance (%).',
        'Select Remove image background, inspect the checkerboard cutout edges, and download the PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: '4-connected corner flood fill',
          body: 'Reads the pixel color at your chosen corner and clears connected neighbors matching within your Color tolerance (%) channel distance.',
        },
        {
          icon: 'sliders',
          title: 'Adjustable 0% to 100% tolerance',
          body: 'Use 0% for flat digital vectors or 15% to 30% to clear soft drop shadows and subtle JPG gradients.',
        },
        {
          icon: 'layers',
          title: 'Alpha PNG with EXIF cleanup',
          body: 'Outputs an 8-bit sRGB PNG with genuine alpha transparency and embedded EXIF location or camera tags removed.',
        },
      ],
      faqsHeading: 'Remove Image Background questions',
      faqs: [
        {
          question: 'Why did the inside of a ring or letter "O" stay opaque?',
          answer: 'Corner flood fill only spreads through connected pixels starting from the chosen corner. Enclosed areas separated by a solid outline stay untouched because the fill cannot cross the subject.',
        },
        {
          question: 'Why was my photo rejected for exceeding 4 megapixels?',
          answer: 'Background removal caps images at 4,000,000 pixels, such as 2,000 × 2,000 px, to keep flood fill fast in memory. Shrink larger camera photos first with Resize image.',
        },
        {
          question: 'What if the background has white holes inside lettering or a green screen?',
          answer: 'For disconnected white backgrounds inside text, use Remove White Background. For studio green or blue backdrops, use Green Screen Remover.',
        },
      ],
      relatedSlugs: ['remove-white-background', 'green-screen-remover', 'resize-image'],
    },
  },
};

export default editorial;
