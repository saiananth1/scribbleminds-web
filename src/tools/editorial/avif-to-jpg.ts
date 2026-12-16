import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'AVIF to JPG Converter — Share-Ready Photos',
      description: 'Convert a still AVIF picture to JPG in your browser. Keep original dimensions or resize, set JPG quality, and flatten transparency onto white.',
    },
    marketing: {
      subtitle: 'Turn a still AVIF picture into a JPG that opens anywhere. Keep the original size or resize it before downloading.',
      howToHeading: 'Convert an AVIF picture to JPG',
      howToSteps: [
        'Choose one still AVIF picture up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or type new bounds to fit smaller. Leave JPG quality blank for the default, or type a lower value for a smaller file.',
        'Select Convert AVIF to JPG, then download the JPG and check that edges and bright areas look right.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency flattens onto white',
          body: 'JPG has no transparency channel. See-through AVIF backgrounds become solid white while opaque detail stays faithful.',
        },
        {
          icon: 'sliders',
          title: 'Quality and size in one pass',
          body: 'Blank JPG quality encodes at 92. Type a value from 1 to 100 when a smaller file matters more than fine detail.',
        },
        {
          icon: 'eye',
          title: 'Bright color mapped for sharing',
          body: 'Many AVIF files store wide color that everyday screens show differently. Export maps tones into standard color for consistent viewing.',
        },
      ],
      faqsHeading: 'AVIF to JPG questions',
      faqs: [
        {
          question: 'What happens to transparent areas in my AVIF?',
          answer: 'JPG has no transparency channel. See-through regions become solid white during export. Convert to PNG or WebP instead when you need to keep a clear background.',
        },
        {
          question: 'What happens with an AVIF animation sequence?',
          answer: 'Only still AVIF pictures convert. Animation sequences are rejected, so save the frame you need as a still picture first.',
        },
        {
          question: 'Why do bright colors look slightly different after conversion?',
          answer: 'Many AVIF pictures store bright highlights or wide color that everyday screens display differently. Export adjusts those tones for consistent viewing. Keep the AVIF original when exact color matters.',
        },
        {
          question: 'What happens if I type only a width?',
          answer: 'The height scales in proportion to preserve the shape. Type both bounds to fit the picture inside a smaller frame.',
        },
      ],
      relatedSlugs: ['avif-to-png', 'avif-to-webp', 'jpg-to-avif'],
    },
  },
};

export default editorial;
