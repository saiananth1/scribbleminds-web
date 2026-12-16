import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Instagram Post Resizer — Square 1080×1080 PNG',
      description: 'Resize wide or tall images to an exact 1080 × 1080 square PNG for Instagram posts using centered cover cropping or solid background padding.',
    },
    marketing: {
      subtitle: 'Turn wide landscapes or tall portraits into a crisp 1080 × 1080 square PNG with centered cropping or colored padding.',
      howToHeading: 'Format a 1080 × 1080 Instagram post',
      howToSteps: [
        'Select Choose file or drop one image onto the upload area.',
        'Leave Mode on cover for full-bleed squares, or pick fit and set Background color.',
        'Select Instagram Post Image, check the status dimensions, and download the PNG.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'True 1:1 square output',
          body: 'Locks every export to 1080 × 1080 pixels as a PNG named <filename>-1080x1080.png without stretching proportions.',
        },
        {
          icon: 'crop',
          title: 'Symmetric edge crop or padding',
          body: 'Centered cover mode trims equal left/right or top/bottom margins, while fit mode centers the full image over Background color.',
        },
        {
          icon: 'check',
          title: 'Instant pixel dimension readout',
          body: 'Confirms original width and height beside 1080×1080 and the chosen mode right above the PNG preview.',
        },
      ],
      faqsHeading: 'Instagram Post Image questions',
      faqs: [
        {
          question: 'Does cover mode stretch non-square photos?',
          answer: 'No. Both modes scale proportionally. In cover mode, a 2:1 landscape photo crops equal strips off the left and right edges, while a tall portrait crops equal amounts from the top and bottom.',
        },
        {
          question: 'When is Background color applied to the square?',
          answer: 'Background color only fills empty side or top-and-bottom bands in fit mode, and fills transparent areas behind fit images. In cover mode, Background color is ignored and transparent pixels remain transparent.',
        },
        {
          question: 'What happens with animated GIFs or unsupported files?',
          answer: 'Animated uploads decode only their first still frame into a static PNG. Corrupted or unreadable image files stop with an error and produce no download.',
        },
      ],
      relatedSlugs: ['instagram-story-image', 'crop-image', 'social-image-resizer'],
    },
  },
};

export default editorial;
