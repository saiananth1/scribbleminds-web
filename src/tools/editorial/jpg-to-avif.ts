import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to AVIF Converter — Smaller Web Photos',
      description: 'Convert a JPG photo to a compact AVIF for faster web pages. Keep the size or resize, set AVIF quality, and download a file modern browsers open.',
    },
    marketing: {
      subtitle: 'Turn JPG photos into compact AVIF files for faster pages. Keep the original size or resize before downloading.',
      howToHeading: 'Convert a JPG photo to AVIF',
      howToSteps: [
        'Choose one JPG photo up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the current size, or type smaller bounds to fit a smaller frame. Leave AVIF quality blank for the default, or type a lower value for a smaller file.',
        'Select Convert JPG to AVIF, then download the AVIF and confirm it opens in your browser.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Smaller files for the same photo',
          body: 'Modern AVIF encoding stores the same picture in far fewer bytes than JPG, so gallery and product pages load faster.',
        },
        {
          icon: 'sliders',
          title: 'Quality and size in one pass',
          body: 'Blank AVIF quality uses the default. Type a value from 1 to 100 when a smaller file matters more than fine detail.',
        },
        {
          icon: 'eye',
          title: 'Orientation fixed before export',
          body: 'Phone photos stored sideways with an orientation tag export upright. Metadata such as location details is removed during conversion.',
        },
      ],
      faqsHeading: 'JPG to AVIF questions',
      faqs: [
        {
          question: 'Will converting JPG to AVIF improve photo quality?',
          answer: 'No. The photo is decoded once and re-encoded with modern compression, so it looks like the original JPG in fewer bytes. Detail lost to earlier JPEG compression cannot be restored.',
        },
        {
          question: 'Why do some older programs refuse the AVIF file?',
          answer: 'Current Chrome, Safari, Firefox, and Edge open AVIF files. Some older desktop programs and strict upload forms still accept only JPG or PNG, so convert the same photo to JPG for those destinations.',
        },
        {
          question: 'Does the AVIF gain transparency?',
          answer: 'No. JPG photos carry no transparency, so the AVIF exports fully opaque. Clear a background into transparency as a separate step after converting.',
        },
        {
          question: 'What happens if I type only a width?',
          answer: 'The height scales in proportion to preserve the shape. Type both bounds to fit the picture inside a smaller frame.',
        },
      ],
      relatedSlugs: ['avif-to-jpg', 'jpg-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
