import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to AVIF Converter — Shrink Graphics Fast',
      description: 'Turn a still PNG into a compact AVIF in your browser. Keep full size or resize first, tune quality, and keep transparency for faster pages.',
    },
    marketing: {
      subtitle: 'Turn bulky PNG graphics and screenshots into compact AVIF images that keep transparency and load faster on the web.',
      howToHeading: 'Convert a PNG graphic to AVIF',
      howToSteps: [
        'Choose one still PNG picture up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep full size, or type smaller bounds. Leave AVIF quality blank for the default.',
        'Select Convert PNG to AVIF, then download the AVIF image and check transparency.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Far smaller files for the web',
          body: 'AVIF re-encodes the same picture into far fewer bytes than PNG, so screenshots and graphics load faster on pages.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Blank size fields keep full size. AVIF quality trades file size against detail without a second tool.',
        },
        {
          icon: 'layers',
          title: 'Transparency carries over',
          body: 'See-through PNG backgrounds and soft cutout edges stay transparent in the AVIF, ready for page layouts.',
        },
      ],
      faqsHeading: 'PNG to AVIF questions',
      faqs: [
        {
          question: 'Does the AVIF keep PNG transparency?',
          answer: 'Yes. AVIF keeps full transparency, so see-through backgrounds and soft edges from the PNG stay see-through in the download.',
        },
        {
          question: 'Will the AVIF look exactly like my PNG?',
          answer: 'AVIF uses lossy compression, so fine detail can soften slightly at low quality settings. Keep the PNG alongside the AVIF when pixel-exact edges matter.',
        },
        {
          question: 'What happens with an animated PNG file?',
          answer: 'Only still PNG pictures are accepted. Save the frame you need as a still picture before converting.',
        },
        {
          question: 'What does a blank AVIF quality use?',
          answer: 'A blank field uses the default, which suits most web graphics. Type a lower value for smaller files or a higher one for finer detail.',
        },
      ],
      relatedSlugs: ['png-to-jpg', 'png-to-webp', 'avif-to-png'],
    },
  },
};

export default editorial;
