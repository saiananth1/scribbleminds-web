import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to TIFF — Lossless Copy for Print Layouts',
      description: 'Convert a still PNG into a single-page lossless TIFF for print layouts and archives. Keep full size or fit smaller, with transparency preserved.',
    },
    marketing: {
      subtitle: 'Turn a still PNG graphic into a lossless single-page TIFF for print layouts and archives, at full size or fitted smaller.',
      howToHeading: 'Convert a PNG to a print-ready TIFF',
      howToSteps: [
        'Choose a PNG with Choose PNG; files can be up to 16 MB, 4,096 px per side and 12.5 MP.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert PNG to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'PNG pixels are re-encoded without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'eye',
          title: 'Transparency carries over',
          body: 'See-through areas in the PNG stay transparent in the TIFF, while opaque art exports fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'PNG to TIFF questions',
      faqs: [
        {
          question: 'Will converting PNG to TIFF lose quality?',
          answer: 'No. The decoded pixels are stored without another lossy pass, so the TIFF matches the source exactly. Later edits in a desktop tool start from full data rather than compressed leftovers.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes, when the PNG carries it. See-through areas stay transparent in the TIFF, while art without transparency exports fully opaque.',
        },
        {
          question: 'What does the exported TIFF look like in other programs?',
          answer: 'It arrives as one page with lossless compression, so print and archiving tools open it cleanly. Display size stays the same unless smaller bounds were typed before converting.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that cannot be read as a still PNG, or one that breaks the size ceilings, is refused with a notice and no download. Save the art again as a fresh PNG, or shrink an oversized one before retrying.',
        },
      ],
      relatedSlugs: ['png-to-jpg', 'png-to-webp', 'png-to-avif'],
    },
  },
};

export default editorial;
