import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Text to Image — Position, Size & Outline',
      description: 'Overlay bold single-line text onto a photo with five anchor positions, 2%–30% height sizing, custom hex colour, and an optional dark contrast outline.',
    },
    marketing: {
      subtitle: 'Overlay bold single-line text onto any photo with custom hex colour, optional contrast outline, and five position presets.',
      howToHeading: 'Overlay styled text on an image',
      howToSteps: [
        'Choose an image file up to 40 megapixels under Choose file(s).',
        'Enter your words in Text, then set Size, Position, Color, and Draw outline.',
        'Select Add Text To Image, check the preview, and download the PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Automatic contrast stroke',
          body: 'Draw outline starts enabled with a dark semi-transparent border so bright lettering stays readable over busy photos.',
        },
        {
          icon: 'sliders',
          title: 'Percentage size with 12 px floor',
          body: 'Size scales font height from 2% to 30% of image height while enforcing a 12 px minimum on small graphics.',
        },
        {
          icon: 'grid',
          title: 'Five preset anchor points',
          body: 'Align text to bottom-center, top-center, bottom-left, bottom-right, or center while keeping uniform side margins.',
        },
      ],
      faqsHeading: 'Add Text To Image questions',
      faqs: [
        {
          question: 'How does the Size number map to pixel height?',
          answer: 'Size sets font height as a percentage of image height clamped between 2 and 30. The pixel size stays clamped between 12 px and half the image height.',
        },
        {
          question: 'What happens if a long phrase is wider than the image?',
          answer: 'The text stays on one line and automatically scales down until both ends clear the left and right edges with built-in padding.',
        },
        {
          question: 'When should I uncheck Draw outline?',
          answer: 'Turn off Draw outline when placing dark text on a clean white banner or whenever you want crisp flat lettering without a shadow stroke.',
        },
      ],
      relatedSlugs: ['add-caption', 'watermark-image', 'image-filters'],
    },
  },
};

export default editorial;
