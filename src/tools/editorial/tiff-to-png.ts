import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TIFF to PNG Converter — Keep Transparency',
      description: 'Convert a TIFF scan to lossless PNG for wide support. Keep full size or fit smaller, preserve transparency, and export the first page cleanly.',
    },
    marketing: {
      subtitle: 'Turn a TIFF scan into a widely supported PNG image with lossless detail and transparency, ready for sharing and editing.',
      howToHeading: 'Convert a TIFF scan to PNG',
      howToSteps: [
        'Choose one TIFF scan to convert.',
        'Leave Width (px) and Height (px) blank for the original size, or type smaller values.',
        'Select Convert TIFF to PNG, then download the PNG image.',
      ],
      features: [
        {
          icon: 'image',
          title: 'Lossless PNG for everyday use',
          body: 'PNG stores every pixel exactly, so logos and diagrams stay crisp and open in almost any viewer or editor.',
        },
        {
          icon: 'layers',
          title: 'Transparency stays intact',
          body: 'See-through areas in the TIFF remain transparent in the PNG. Solid scans export fully opaque.',
        },
        {
          icon: 'sliders',
          title: 'Size control in one pass',
          body: 'Blank size fields keep the source display size. Smaller values fit the picture down before export.',
        },
      ],
      faqsHeading: 'TIFF to PNG questions',
      faqs: [
        {
          question: 'Does the PNG keep transparency?',
          answer: 'Yes. PNG supports full transparency, so see-through areas in the TIFF stay see-through in the download.',
        },
        {
          question: 'Which page of a multi-page TIFF is converted?',
          answer: 'Only the first page is exported. Extra pages in the file are omitted from the download.',
        },
        {
          question: 'Why did my TIFF refuse to convert?',
          answer: 'The tool reads 8-bit RGB or RGBA TIFF files. Files using other color types or depths need conversion to 8-bit RGB first.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one TIFF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Blank size fields keep the source display size.',
        },
      ],
      relatedSlugs: ['tiff-to-jpg', 'tiff-to-webp', 'tiff-to-avif'],
    },
  },
};

export default editorial;
