import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PSD to AVIF Converter — Compact Web Images',
      description: 'Turn a Photoshop PSD into a compact AVIF in your browser. Keep full size or set smaller dimensions, tune quality, and keep transparency.',
    },
    marketing: {
      subtitle: 'Save the flat preview of a Photoshop file as a compact AVIF image for faster pages, keeping transparency intact.',
      howToHeading: 'Convert a PSD file to AVIF',
      howToSteps: [
        'Choose one PSD file.',
        'Leave Width (px), Height (px), and AVIF quality blank for the saved size, or type smaller values.',
        'Select Convert PSD to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Flat preview export',
          body: 'Reads the saved preview inside the PSD. Layers and effects merge into one still picture.',
        },
        {
          icon: 'compress',
          title: 'Compact AVIF delivery',
          body: 'AVIF re-encodes the preview with quality-controlled compression for much smaller files that keep transparency.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep the saved size, and blank AVIF quality uses the default before you tune it.',
        },
      ],
      faqsHeading: 'PSD to AVIF questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable in the AVIF?',
          answer: 'No. The download is a single flat picture made from the saved preview, so layers and effects do not stay editable. Keep the PSD as your editing original.',
        },
        {
          question: 'What if the PSD cannot be read?',
          answer: 'Re-save the file as an 8-bit RGB image with Maximize Compatibility enabled, then try again. Files saved without the preview cannot be converted.',
        },
        {
          question: 'Does the AVIF keep transparency?',
          answer: 'Yes. AVIF supports full transparency, so see-through areas in the preview stay see-through in the download. JPG would flatten them onto white instead.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one PSD up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Blank size fields keep the saved size, and blank AVIF quality uses the default of 85.',
        },
      ],
      relatedSlugs: ['psd-to-png', 'psd-to-webp', 'psd-to-jpg'],
    },
  },
};

export default editorial;
