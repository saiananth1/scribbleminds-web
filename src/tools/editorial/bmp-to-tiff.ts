import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to TIFF — Lossless Print-Ready Archive Copy',
      description: 'Convert a BMP bitmap into a single-page lossless TIFF for print layouts and archives. Keep display size or fit smaller, with bitmap alpha preserved.',
      heading: 'Convert BMP to TIFF',
    },
    marketing: {
      subtitle: 'Turn a bulky BMP bitmap into a lossless single-page TIFF for print layouts and archives, at the same display size.',
      howToHeading: 'Convert a BMP to a print-ready TIFF',
      howToSteps: [
        'Choose a BMP with Choose BMP; files can be up to 16 MB, 4,096 px per side and 12.5 MP.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert BMP to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'Bitmap pixels are re-encoded without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'eye',
          title: 'Transparency carries over',
          body: 'Bitmaps carrying see-through areas keep them in the TIFF, while opaque art exports fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'BMP to TIFF questions',
      faqs: [
        {
          question: 'Will converting BMP to TIFF lose quality?',
          answer: 'No. The decoded bitmap pixels are stored without another lossy pass, so the TIFF matches the source exactly. Later edits in a desktop tool start from full data rather than compressed leftovers.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes, when the bitmap carries it. See-through areas from a source with an alpha layer stay transparent in the TIFF, while art without one exports fully opaque.',
        },
        {
          question: 'What does the exported TIFF look like in other programs?',
          answer: 'It arrives as one page with lossless compression, so print and archiving tools open it cleanly. Display size stays the same unless smaller bounds were typed before converting.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that is not a readable bitmap, or one that breaks the size ceilings, is refused with a notice and no download. Re-save damaged art as a fresh bitmap, or shrink an oversized one before retrying.',
        },
      ],
      relatedSlugs: ['bmp-to-png', 'bmp-to-jpg', 'bmp-to-webp'],
    },
  },
};

export default editorial;
