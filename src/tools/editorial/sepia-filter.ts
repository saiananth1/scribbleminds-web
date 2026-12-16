import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Warm Sepia Tone to Photos — PNG',
      description:
        'Turn any photo into a warm vintage keepsake with one fixed sepia tone. Upload an image and download the full-frame PNG.',
    },
    marketing: {
      subtitle:
        'Give everyday photos a warm vintage tone and download the finished picture as a PNG.',
      howToHeading: 'Add a sepia tone to a photo',
      howToSteps: [
        'Select a photo under Choose image to load it into the workspace.',
        'Select Apply Sepia to tint the whole photo.',
        'Check the preview and download the finished PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Single vintage tone',
          body: 'A fixed sepia wash warms the whole frame with even color. No sliders to tune before running.',
        },
        {
          icon: 'image',
          title: 'Full-frame photo kept',
          body: 'The result keeps the original framing and downloads as a PNG for sharing or printing.',
        },
        {
          icon: 'eye',
          title: 'Readable warm shadows',
          body: 'Bright areas turn creamy and shadows turn deep brown while faces stay readable.',
        },
      ],
      faqsHeading: 'Sepia Filter questions',
      faqs: [
        {
          question: 'Does sepia suit portraits as well as outdoor shots?',
          answer:
            'Yes. The tone spreads evenly across the frame. Faces gain warmth while streets and skies gain an aged feel.',
        },
        {
          question: 'Can I make the tone lighter or stronger?',
          answer:
            'No. The tone has a fixed strength with no slider. Each run gives the same warmth.',
        },
        {
          question: 'Does the filter cover the whole photo or part of it?',
          answer:
            'It tints the full frame. There is no brush or region choice. Trim the photo first when only part of it should change.',
        },
        {
          question: 'What file do I get back?',
          answer:
            'You get a still PNG of the finished photo. The framing matches the picture you loaded. It opens anywhere PNG pictures work.',
        },
      ],
      relatedSlugs: ['grayscale-image', 'invert-image', 'image-filters'],
    },
  },
};

export default editorial;
