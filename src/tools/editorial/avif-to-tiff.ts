import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'AVIF to TIFF — Lossless Print Archival Copy',
      description: 'Turn a still AVIF into a single-page lossless TIFF for print and archives. Keep display size, fit smaller, and carry transparency through.',
      heading: 'Convert AVIF to TIFF',
    },
    marketing: {
      subtitle: 'Save a still AVIF as a lossless single-page TIFF for print layouts and archives, at full size or fitted smaller.',
      howToHeading: 'Convert an AVIF to a print-ready TIFF',
      howToSteps: [
        'Choose an AVIF with Choose AVIF; files up to 16 MB are accepted.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert AVIF to TIFF, then download the finished TIFF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'Decoded AVIF pixels are stored without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'eye',
          title: 'Transparency carries over',
          body: 'See-through areas in the AVIF stay transparent in the TIFF, while opaque art exports fully solid.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Typed Width (px) and Height (px) values fit the result inside smaller bounds without cropping anything away.',
        },
      ],
      faqsHeading: 'AVIF to TIFF questions',
      faqs: [
        {
          question: 'Will converting AVIF to TIFF improve quality?',
          answer: 'No. The decoded pixels are stored without a further lossy pass, so the TIFF matches the AVIF exactly. Detail lost when the AVIF was first encoded cannot be restored.',
        },
        {
          question: 'Do vivid colors survive the conversion?',
          answer: 'Not always. The export uses standard 8-bit color, so bright wide-gamut scenes can look duller. Compare the downloaded TIFF against the AVIF before sending it to print.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes, when the AVIF carries it. See-through areas stay transparent in the single TIFF page, while art without transparency exports fully opaque.',
        },
        {
          question: 'Why did my file refuse to convert?',
          answer: 'A file that cannot be read as a still AVIF is refused with a notice and no download. Re-save damaged art as a fresh AVIF before retrying.',
        },
      ],
      relatedSlugs: ['avif-to-jpg', 'avif-to-png', 'avif-to-webp'],
    },
  },
};

export default editorial;
