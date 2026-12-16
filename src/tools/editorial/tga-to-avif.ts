import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to AVIF Converter — Shrink Targa Files',
      description: 'Convert a TGA Targa image to AVIF in your browser. Keep full size or set smaller dimensions, tune quality, and keep transparency for web use.',
    },
    marketing: {
      subtitle: 'Turn a bulky TGA game texture or render into a compact AVIF image that loads fast online while keeping transparency.',
      howToHeading: 'Convert a TGA texture to AVIF',
      howToSteps: [
        'Choose one TGA image.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original size, or type smaller values.',
        'Select Convert TGA to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Much smaller than the TGA',
          body: 'TGA stores every pixel with no compression. AVIF re-encodes the same picture into far fewer bytes for web delivery.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep full size. AVIF quality trades bytes for detail at your chosen setting.',
        },
        {
          icon: 'layers',
          title: 'Transparency carries over',
          body: 'AVIF keeps full transparency. See-through areas in a 32-bit TGA stay see-through in the downloaded image.',
        },
      ],
      faqsHeading: 'TGA to AVIF questions',
      faqs: [
        {
          question: 'Why are TGA files so large?',
          answer: 'TGA stores pixels with no compression, so game textures and renders run far larger than the same picture in a modern format. Converting re-encodes the exact same pixels, and AVIF applies quality-controlled compression to shrink them for web delivery.',
        },
        {
          question: 'Does the AVIF keep transparency?',
          answer: 'Yes. AVIF supports full transparency, so see-through areas in a 32-bit TGA stay see-through in the downloaded image. JPG would flatten them onto white instead.',
        },
        {
          question: 'What size and quality does a blank form use?',
          answer: 'Blank Width (px) and Height (px) keep the original display size. Blank AVIF quality uses the default of 85, and typed values from 1 to 100 trade file size against detail.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one TGA up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Files beyond those ceilings are refused, so reduce the picture in an editor first and try again.',
        },
      ],
      relatedSlugs: ['tga-to-jpg', 'tga-to-png', 'tga-to-webp'],
    },
  },
};

export default editorial;
