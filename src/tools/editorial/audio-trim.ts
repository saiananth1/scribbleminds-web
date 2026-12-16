import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Audio Trimmer — Cut Clips by Time to WAV',
      description: 'Cut a precise start-to-end span from any browser-decoded audio file up to 50 MB and export an uncompressed 16-bit PCM WAV clip on your device.',
    },
    marketing: {
      subtitle: 'Enter start and end times in seconds to slice out an exact audio segment and download it as 16-bit WAV.',
      howToHeading: 'Trim an audio clip by start and end seconds',
      howToSteps: [
        'Select Choose file or drop an audio track into Choose audio file (up to 50 MB).',
        'Set Start (seconds) and End (seconds) to mark the exact span you want to keep.',
        'Select Trim Audio, listen to the result, and download the -trimmed.wav file.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Clean frame slicing without fade',
          body: 'Copies the exact audio frames between your start and end timestamps with zero added fades or volume changes.',
        },
        {
          icon: 'sliders',
          title: 'Decimal precision down to 0.1 s',
          body: 'Accepts decimal timestamps like 1.1 and 2.6 seconds, rounding cleanly to the nearest frame at the file’s Hz rate.',
        },
        {
          icon: 'check',
          title: 'Automatic end-time clamping',
          body: 'Clamps an end time past the track length to the final frame and warns clearly if Start reaches or passes End.',
        },
      ],
      faqsHeading: 'Audio Trimmer questions',
      faqs: [
        {
          question: 'Why did my trimmed clip stop at 2 seconds?',
          answer: 'End (seconds) starts at a default value of 2. If your audio file is longer and you only changed Start, raise End to the timestamp you want or past the clip’s end.',
        },
        {
          question: 'Are fades added at the cut points?',
          answer: 'No. The trimmer cuts directly at the rounded frame boundaries with no fade-in or fade-out. To smooth sudden starts or endings, pass the trimmed WAV through Audio Fade afterward.',
        },
        {
          question: 'What happens if Start is greater than End or past the file length?',
          answer: 'Processing stops without a download and displays the clip’s actual decoded duration (for example, “Choose a valid range within 0–4.00s.”) so you can adjust the range.',
        },
      ],
      relatedSlugs: ['audio-fade', 'audio-joiner', 'remove-silence'],
    },
  },
};

export default editorial;
