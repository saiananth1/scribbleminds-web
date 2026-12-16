import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TIFF to JPG Converter — Share Scans Anywhere',
      description: 'Convert a TIFF scan into a widely accepted JPG for uploads and sharing. Keep full size or resize first, tune quality, and flatten transparency onto white.',
    },
    marketing: {
      subtitle: 'Save the first page of a TIFF scan as a widely accepted JPG for uploads, sharing, and printing, keeping full size or resizing first.',
      howToHeading: 'Convert a TIFF scan to JPG',
      howToSteps: [
        'Choose one TIFF scan to convert.',
        'Leave Width (px), Height (px), and JPG quality blank for the original look, or type smaller values.',
        'Select Convert TIFF to JPG, then download the JPG image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Much smaller than the TIFF',
          body: 'TIFF stores a full lossless page. JPG re-encodes the picture with compact compression for easy uploads and sharing.',
        },
        {
          icon: 'layers',
          title: 'Transparency becomes white',
          body: 'JPG has no transparency layer. See-through areas in the TIFF export against a solid white backdrop.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep the display size. Blank JPG quality uses the default before you tune it.',
        },
      ],
      faqsHeading: 'TIFF to JPG questions',
      faqs: [
        {
          question: 'What happens to transparency in the JPG?',
          answer: 'JPG cannot store transparency. Any see-through area in the TIFF is flattened onto solid white in the download. Convert to PNG instead when the background must stay clear.',
        },
        {
          question: 'Which page of a multi-page TIFF is converted?',
          answer: 'Only the first page is exported. Extra pages in the file are omitted from the download.',
        },
        {
          question: 'Why did my TIFF refuse to convert?',
          answer: 'The tool reads 8-bit RGB or RGBA TIFF files. Files with other depths or color modes need conversion to 8-bit RGB first.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one TIFF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Blank size fields keep the source display size. Blank JPG quality uses 92.',
        },
      ],
      relatedSlugs: ['tiff-to-png', 'tiff-to-webp', 'tiff-to-avif'],
    },
  },
};

export default editorial;
