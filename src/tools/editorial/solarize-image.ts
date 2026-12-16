import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Solarize Photos into Surreal PNG Art',
      description:
        'Give photos a classic solarized look with bright tones flipped and shadows kept. Tune Threshold to set the flip point and download a PNG.',
    },
    marketing: {
      subtitle:
        'Upload a photo, set Threshold, and flip bright tones into a surreal solarized look while shadows stay natural.',
      howToHeading: 'Solarize a photo with a custom flip point',
      howToSteps: [
        'Add your photo under Choose file(s) to open it in the solarize workspace.',
        'Set Threshold to choose which bright tones flip while darker tones stay put.',
        'Select Solarize Image, check the preview, and download the solarized PNG.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'Partial inversion, darkroom feel',
          body: 'Only tones above Threshold flip to their opposites, so shadows stay familiar while skies and highlights turn surreal.',
        },
        {
          icon: 'sliders',
          title: 'One slider steers the mood',
          body: 'Lower Threshold to flip more of the photo for a wilder look, or raise it to keep the change subtle.',
        },
        {
          icon: 'image',
          title: 'Full-size PNG download',
          body: 'The solarized result exports as a PNG at the original photo size, ready for posts, flyers, or prints.',
        },
      ],
      faqsHeading: 'Solarize Image questions',
      faqs: [
        {
          question: 'What does the Threshold setting change?',
          answer:
            'Tones above the Threshold flip to their opposite while darker tones stay as they were. Lower it for a stronger flip across the photo, or raise it to keep more of the original look.',
        },
        {
          question: 'Why does my dark photo barely change?',
          answer:
            'Most of its tones sit below the flip point, so little qualifies for inversion. Lower Threshold and run again to pull more shadows into the flipped range.',
        },
        {
          question: 'Does the result keep my original photo size?',
          answer: 'Yes. The solarized copy matches the uploaded photo and downloads as a PNG.',
        },
        {
          question: 'How is this different from Invert Image?',
          answer:
            'Invert Image flips every tone in the photo. Solarize keeps darker tones natural and flips only the brighter tones for a mixed surreal look.',
        },
      ],
      relatedSlugs: ['threshold-image', 'invert-image', 'image-effects'],
    },
  },
};

export default editorial;
