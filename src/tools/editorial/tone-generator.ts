import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Generate Sine & Square Test Tones as WAV',
      description:
        'Synthesize clean test tones in sine, square, triangle, or sawtooth shape, with click-free edges, ready to play or download as WAV.',
    },
    marketing: {
      subtitle:
        'Dial in a frequency, pick a waveform, and play or download a clean test tone as a WAV clip.',
      howToHeading: 'Synthesize a test tone in seconds',
      howToSteps: [
        'Enter a value in Frequency (Hz) for the pitch you want to test.',
        'Set Duration (seconds) and choose a shape in Waveform.',
        'Select Synthesize Tone, then play the preview or download the WAV clip.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Four classic waveforms',
          body: 'Sine, square, triangle, and sawtooth shapes cover smooth tuning notes through to buzzy circuit-test signals.',
        },
        {
          icon: 'sliders',
          title: 'Wide pitch and length range',
          body: 'Set any pitch across the full audible span and make clips up to 30 seconds long for speaker checks or tuning sessions.',
        },
        {
          icon: 'check',
          title: 'Click-free start and end',
          body: 'Each tone fades in and out over a few milliseconds, so playback starts and stops cleanly without pops.',
        },
      ],
      faqsHeading: 'Test Tone Generator questions',
      faqs: [
        {
          question: 'Which waveform should I pick for tuning an instrument?',
          answer:
            'Choose Sine. It is a single smooth pitch with no added edge, so tuning clashes are easy to hear against a string or voice.',
        },
        {
          question: 'Why does a very low tone sound almost silent on my laptop?',
          answer:
            'Small built-in speakers cannot move enough air for deep bass notes. Listen on headphones or a larger speaker and the same tone comes through clearly.',
        },
        {
          question: 'What exactly do I get after selecting Synthesize Tone?',
          answer:
            'You get a playable preview plus a WAV download of the tone you described. The result line confirms the pitch, shape, and length.',
        },
        {
          question: 'Why do square and sawtooth tones sound louder than a sine at the same settings?',
          answer:
            'All shapes peak at the same level, but square and sawtooth stack extra harmonics above the pitch. That extra content reads as brighter and louder to the ear.',
        },
      ],
      relatedSlugs: ['frequency-sweep', 'binaural-beats', 'dtmf-generator'],
    },
  },
};

export default editorial;
