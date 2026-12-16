import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to TIFF — Lossless Copy for Print Use',
      description: 'Convert a JPG photo into a single-page lossless TIFF for print layouts and archives. Keep display size or fit smaller, with orientation corrected.',
      heading: 'Convert JPG to TIFF',
    },
    marketing: {
      subtitle: 'Save a JPG photo as a lossless single-page TIFF for print layouts and archives, at the same display size.',
      howToHeading: 'Convert a JPG to a print-ready TIFF',
      howToSteps: [
        'Choose a JPG with Choose JPG; files can be up to 16 MB, 4,096 px per side and 12.5 MP.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert JPG to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'Decoded photo pixels are stored without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'eye',
          title: 'Orientation corrected on export',
          body: 'Phone photos saved sideways by an orientation tag export upright, matching how they appear in a gallery.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'JPG to TIFF questions',
      faqs: [
        {
          question: 'Will converting JPG to TIFF improve photo quality?',
          answer: 'No. The photo is decoded once and its pixels are stored losslessly, so the TIFF looks exactly like the decoded JPG, including any compression marks already present. Later edits in a desktop tool start from full data rather than adding another lossy pass.',
        },
        {
          question: 'Does the TIFF gain transparency?',
          answer: 'No. JPG photos carry no transparency, so the TIFF exports fully opaque. To clear a background into see-through areas, remove it as a separate step instead of relying on format conversion.',
        },
        {
          question: 'What does the exported TIFF look like in other programs?',
          answer: 'It arrives as one page with lossless compression, so print and archiving tools open it cleanly. Display size stays the same unless smaller bounds were typed before converting.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that cannot be read as a JPG, or one that breaks the size ceilings, is refused with a notice and no download. Re-save damaged art as a fresh JPG, or shrink an oversized photo before retrying.',
        },
      ],
      relatedSlugs: ['jpg-to-png', 'jpg-to-webp', 'jpg-to-avif'],
    },
  },
};

export default editorial;
