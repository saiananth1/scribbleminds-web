import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TIFF to AVIF Converter — Shrink Scans for Web',
      description: 'Turn a print TIFF into a compact AVIF for fast web pages. Keep full size or fit smaller, tune quality, and carry transparency through.',
    },
    marketing: {
      subtitle: 'Save the first page of a TIFF scan as a compact AVIF image for fast web pages, keeping transparency intact.',
      howToHeading: 'Convert a TIFF scan to AVIF',
      howToSteps: [
        'Choose one TIFF scan to convert.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original look, or type smaller values.',
        'Select Convert TIFF to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Much smaller than the TIFF',
          body: 'TIFF stores a full lossless page. AVIF re-encodes the picture with modern compression for far lighter web delivery.',
        },
        {
          icon: 'layers',
          title: 'Transparency carries over',
          body: 'See-through areas in the TIFF stay transparent in the AVIF. Opaque scans export fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep the display size. Blank AVIF quality uses the default before you tune it.',
        },
      ],
      faqsHeading: 'TIFF to AVIF questions',
      faqs: [
        {
          question: 'Does the AVIF keep transparency?',
          answer: 'Yes. AVIF supports full transparency, so see-through areas in the TIFF stay see-through in the download. JPG would flatten them onto white instead.',
        },
        {
          question: 'Which page of a multi-page TIFF is converted?',
          answer: 'Only the first page is exported. Extra pages in the file are omitted from the download.',
        },
        {
          question: 'Why did my TIFF refuse to convert?',
          answer: 'The tool reads 8-bit RGB or RGBA TIFF files. Files using 16-bit depth, grayscale, or CMYK color need conversion to 8-bit RGB first.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one TIFF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Blank size fields keep the source display size.',
        },
      ],
      relatedSlugs: ['tiff-to-png', 'tiff-to-jpg', 'tiff-to-webp'],
    },
  },
};

export default editorial;
