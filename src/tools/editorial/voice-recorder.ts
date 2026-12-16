import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Voice Recorder — Record Audio, Save File',
      description:
        'Record your voice through the browser microphone, review the take in the inline player, then download the audio file.',
    },
    marketing: {
      subtitle:
        'Press record, speak into your microphone, then play back the take and download it as an audio file.',
      howToHeading: 'Record your voice in this browser',
      howToSteps: [
        'Select Start Recording and approve the microphone request when the browser asks.',
        'Speak your take while the timer runs, then select Stop to end it.',
        'Play the take in the inline player, then select Download recording to keep the audio file.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Live recording timer',
          body: 'A running timer shows the take growing while you speak, so you know when to wrap up.',
        },
        {
          icon: 'eye',
          title: 'Inline playback check',
          body: 'Each take appears in an audio player with a finished-length status, so listen before you keep it.',
        },
        {
          icon: 'download',
          title: 'Download each take',
          body: 'Every finished take gets its own download link, so save the good ones before recording again.',
        },
      ],
      faqsHeading: 'Voice Recorder questions',
      faqs: [
        {
          question: 'What file do I get when I download?',
          answer:
            'You get an audio file of your take with an inline player and a download link. The exact format depends on your browser, and the filename includes a timestamp.',
        },
        {
          question: 'Why did nothing record after I pressed Start Recording?',
          answer:
            'Recording needs microphone permission and a working microphone. If you dismiss the prompt or the browser blocks access, the status line explains instead of producing a file.',
        },
        {
          question: 'Do I need to download before recording again?',
          answer:
            'Yes. Starting a new take replaces the player and the download link. Save each keeper first so the next recording does not replace it.',
        },
      ],
      relatedSlugs: ['webcam-recorder', 'screen-recorder', 'audio-trim'],
    },
  },
};

export default editorial;
