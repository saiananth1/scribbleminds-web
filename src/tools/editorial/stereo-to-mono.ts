import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Stereo to Mono Converter — Mono WAV Output',
      description: 'Mix stereo recordings into a balanced single-channel mono WAV on your device. One upload, one button, with timing and pitch carried over untouched.',
    },
    marketing: {
      subtitle: 'Turn a stereo recording into one balanced mono track that plays every part clearly through a single speaker.',
      howToHeading: 'Mix stereo audio down to mono',
      howToSteps: [
        'Select Choose file or drop a stereo track into Choose stereo audio file (up to 50 MB).',
        'Click Mix to Mono to blend every channel evenly into a single mono track.',
        'Play the preview, then download the mono WAV to keep or share.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Equal blend of every channel',
          body: 'Each moment of the mono track averages all channels, so no voice or instrument panned to one side goes missing.',
        },
        {
          icon: 'sliders',
          title: 'No mix settings to tune',
          body: 'One file picker and one Mix to Mono button. There are no balance sliders or format options to configure.',
        },
        {
          icon: 'check',
          title: 'Standard WAV download',
          body: 'The result is a single-channel 16-bit WAV that plays in any audio app or editor without extra conversion.',
        },
      ],
      faqsHeading: 'Stereo to Mono questions',
      faqs: [
        {
          question: 'Will a voice panned to one side disappear in mono?',
          answer: 'No. Every channel is averaged into each mono sample, so left-only and right-only sounds both stay audible at an even level.',
        },
        {
          question: 'What happens if my file is already mono?',
          answer: 'Averaging a single channel returns the same sound. The tool still exports a fresh mono WAV copy of the track.',
        },
        {
          question: 'Does the mix change the length or pitch of my recording?',
          answer: 'No. Only the channel count changes. Timing and pitch carry over exactly as decoded.',
        },
        {
          question: 'Can I undo the mix and get the stereo back?',
          answer: 'The original file on your device never changes. Keep it if you want stereo later, since a mono mix cannot be split back into separate channels.',
        },
      ],
      relatedSlugs: ['audio-converter', 'audio-trim', 'normalize-audio'],
    },
  },
};

export default editorial;
