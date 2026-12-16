import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make White, Pink or Brown Noise WAV Clips',
      description: 'Create white, pink, or brown noise in your browser. Pick a color and length, preview the clip, then download it as a WAV for rest, focus, or testing.',
    },
    marketing: {
      subtitle: 'Make a steady bed of white, pink, or brown noise, preview it here, and download the clip as a WAV.',
      howToHeading: 'Make a noise clip',
      howToSteps: [
        'Choose White noise, Pink noise, or Brown noise under Noise color.',
        'Set Duration (seconds) to the length you need.',
        'Select Generate Noise, listen to the preview, then download the WAV.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Three colors with distinct characters',
          body: 'White hisses evenly, pink softens the highs for rest, and brown deepens further into a low rumble.',
        },
        {
          icon: 'eye',
          title: 'Preview before you download',
          body: 'Listen in the page first, so a wrong color or length costs nothing to redo.',
        },
      ],
      faqsHeading: 'Noise Generator questions',
      faqs: [
        {
          question: 'Which noise color should I pick for sleep?',
          answer: 'Pink noise is the usual pick because its highs sound softer than white. Brown sounds deeper still, closer to a low rumble. Preview each color and keep the one that fades into the background fastest.',
        },
        {
          question: 'How long can one clip be?',
          answer: 'Duration (seconds) accepts values between 1 and 20. For all-night sound, download a long clip and loop it in your audio player.',
        },
        {
          question: 'Will two clips with the same settings sound identical?',
          answer: 'They share the same character but differ sample by sample. Each run synthesizes fresh noise, so no two downloads match exactly.',
        },
      ],
      relatedSlugs: ['tone-generator', 'frequency-sweep', 'binaural-beats'],
    },
  },
};

export default editorial;
