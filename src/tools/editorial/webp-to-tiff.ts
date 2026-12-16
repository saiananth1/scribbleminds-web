import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to TIFF — Still Frame for Print Archives',
      description: 'Convert a still WebP or the opening frame of an animation into a lossless TIFF. Transparency survives, with resize for print and archive use.',
    },
    marketing: {
      subtitle: 'Save a still WebP or the opening frame of an animation as a lossless single-page TIFF, at full size or fitted smaller.',
      howToHeading: 'Convert a WebP to a print-ready TIFF',
      howToSteps: [
        'Choose a WebP with Choose WebP. Sources up to 16 MB are accepted.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert WebP to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Animation becomes one still page',
          body: 'Only the first displayed frame of an animated WebP is saved. Timing and later frames are discarded.',
        },
        {
          icon: 'eye',
          title: 'Transparency carries over',
          body: 'See-through areas from WebP images with transparency stay transparent in the TIFF, while opaque art exports fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'WebP to TIFF questions',
      faqs: [
        {
          question: 'What happens to an animated WebP?',
          answer: 'Only the first displayed frame is exported as a single-page TIFF. Frame timing and later frames are discarded.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes, when the WebP carries it. See-through areas stay transparent in the TIFF, while art without transparency exports fully opaque.',
        },
        {
          question: 'What does the exported TIFF look like in other programs?',
          answer: 'It arrives as one losslessly compressed page, so print and archiving tools open it cleanly. Display size stays the same unless smaller bounds were typed.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that cannot be read as a WebP is refused with a notice and no download. Re-save damaged art as a fresh WebP before retrying.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'webp-to-jpg', 'webp-to-gif'],
    },
  },
};

export default editorial;
