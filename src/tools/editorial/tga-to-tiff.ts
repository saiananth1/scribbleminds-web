import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to TIFF — Lossless Print-Ready Archive',
      description: 'Turn an uncompressed Targa image into a single-page lossless TIFF for print and archives. Keep display size or fit smaller, with alpha carried through.',
      heading: 'Convert TGA to TIFF',
    },
    marketing: {
      subtitle: 'Save an uncompressed Targa image as a lossless single-page TIFF for print layouts and archives, at full size or fitted smaller.',
      howToHeading: 'Convert a Targa image to a print-ready TIFF',
      howToSteps: [
        'Choose a TGA image with Choose TGA; files up to 16 MB are accepted.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert TGA to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'Targa pixels are stored without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'eye',
          title: 'Transparency carries over',
          body: 'See-through areas in the Targa stay transparent in the TIFF, while opaque art exports fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'TGA to TIFF questions',
      faqs: [
        {
          question: 'Will converting TGA to TIFF lose quality?',
          answer: 'No. The decoded Targa pixels are stored without another lossy pass, so the TIFF matches the source exactly. Later edits in a desktop tool start from full data.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes, when the Targa carries it. See-through areas stay transparent in the single TIFF page, while art without transparency exports fully opaque.',
        },
        {
          question: 'What does the exported TIFF look like in other programs?',
          answer: 'It arrives as one page with lossless compression, so print and archiving tools open it cleanly. Display size stays the same unless smaller bounds were typed before converting.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that is not a readable uncompressed Targa is refused with a notice and no download. Save it again as an uncompressed true-color Targa before retrying.',
        },
      ],
      relatedSlugs: ['tga-to-png', 'tga-to-jpg', 'tga-to-webp'],
    },
  },
};

export default editorial;
