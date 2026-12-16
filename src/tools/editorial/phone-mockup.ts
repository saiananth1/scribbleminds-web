import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Frame App Screenshots in a Phone Mockup',
      description: 'Turn a mobile screenshot into a polished phone mockup with a rounded bezel and tinted backdrop. Choose the backdrop color and download a PNG.',
    },
    marketing: {
      subtitle: 'Give a mobile screenshot a clean smartphone frame with a tinted backdrop, ready for portfolios, listings, and presentations.',
      howToHeading: 'Frame a screenshot as a phone mockup',
      howToSteps: [
        'Add your image under Mobile screenshot.',
        'Pick a shade with Backdrop color for the surround.',
        'Select Render Phone Frame and download the framed PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Rounded bezel with speaker mark',
          body: 'Your screenshot sits inside a dark rounded frame with a speaker mark above it, like a handset on a product page.',
        },
        {
          icon: 'eye',
          title: 'Tinted backdrop you control',
          body: 'Backdrop color fills the surround behind the handset, so the mockup matches a slide deck or listing theme.',
        },
        {
          icon: 'layers',
          title: 'Full screenshot kept intact',
          body: 'The whole capture appears below the top bar with nothing cropped, then exports as a PNG.',
        },
      ],
      faqsHeading: 'Phone mockup questions',
      faqs: [
        {
          question: 'Will my screenshot be cropped to fit the frame?',
          answer: 'No. The full capture is placed below the top bar and the frame is sized around it, so long captures stay complete.',
        },
        {
          question: 'What does Backdrop color change?',
          answer: 'It repaints only the surround behind the handset. The screenshot itself keeps its own colors.',
        },
        {
          question: 'Why is there a dark bar above my screenshot?',
          answer: 'That strip is the handset top with the speaker mark. Your capture starts beneath it, which is how the mockup reads as a phone.',
        },
      ],
      relatedSlugs: ['browser-mockup', 'photo-editor', 'watermark-image'],
    },
  },
};

export default editorial;
