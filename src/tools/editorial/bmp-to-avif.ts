import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to AVIF Converter — Shrink Bitmaps Fast',
      description: 'Convert a BMP bitmap to AVIF in your browser. Keep full size or fit smaller dimensions, adjust quality to taste, and keep transparency intact.',
    },
    marketing: {
      subtitle: 'Turn a bulky BMP bitmap into a compact AVIF image for faster web pages, keeping transparency and full detail.',
      howToHeading: 'Convert a BMP bitmap to AVIF',
      howToSteps: [
        'Choose one BMP bitmap.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original size, or type smaller values.',
        'Select Convert BMP to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Much smaller than the BMP',
          body: 'BMP stores pixels with almost no compression. AVIF re-encodes the same picture into far fewer bytes for web delivery.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep full size. AVIF quality trades bytes for detail at your chosen setting.',
        },
        {
          icon: 'layers',
          title: 'Transparency carries over',
          body: 'AVIF keeps full transparency. See-through areas in a 32-bit BMP stay see-through in the downloaded image.',
        },
      ],
      faqsHeading: 'BMP to AVIF questions',
      faqs: [
        {
          question: 'Why is my BMP file so large?',
          answer: 'BMP stores pixels with little or no compression, so files run far larger than the same picture in a modern format. Converting re-encodes the exact same pixels, and AVIF applies quality-controlled compression to shrink them for web delivery.',
        },
        {
          question: 'Does the AVIF keep transparency?',
          answer: 'Yes. AVIF supports full transparency, so see-through areas in a 32-bit BMP stay see-through in the downloaded image. JPG would flatten them onto white instead.',
        },
        {
          question: 'What size and quality does a blank form use?',
          answer: 'Blank Width (px) and Height (px) keep the original display size. Blank AVIF quality uses the default of 85, and typed values from 1 to 100 trade file size against detail.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one BMP up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Files beyond those ceilings are refused, so reduce the picture in an editor first and try again.',
        },
      ],
      relatedSlugs: ['bmp-to-jpg', 'bmp-to-png', 'bmp-to-webp'],
    },
  },
};

export default editorial;
