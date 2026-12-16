import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Silence from Audio — Cut Pauses to WAV',
      description: 'Cut dead air, long pauses, and silent lead-ins from voice recordings with an adjustable loudness cutoff, then download a tighter 16-bit WAV.',
    },
    marketing: {
      subtitle: 'Drop in a voice memo or interview, set how quiet counts as silence, and download a tighter recording with the dead air removed.',
      howToHeading: 'Cut the quiet parts out of a recording',
      howToSteps: [
        'Add your recording through Choose file(s): MP3, WAV, OGG, M4A, FLAC, or WebM up to 50 MB.',
        'Set Threshold to the loudness cutoff that separates speech from background hush.',
        'Select Remove Silence, read the before-and-after durations, then download the trimmed WAV.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Trims pauses anywhere in the track',
          body: 'Removes quiet stretches from the start, middle, and end alike, so rambling lead-ins and mid-sentence gaps disappear together.',
        },
        {
          icon: 'sliders',
          title: 'Adjustable loudness cutoff',
          body: 'Raise the cutoff to catch soft room tone, or lower it when whisper-quiet speech must survive the pass.',
        },
        {
          icon: 'check',
          title: 'Edge-safe cuts with duration report',
          body: 'Keeps a cushion of sound around each kept passage, then reports the original and trimmed durations side by side.',
        },
      ],
      faqsHeading: 'Remove Silence questions',
      faqs: [
        {
          question: 'Will it cut quiet speech along with the silence?',
          answer: 'It can, if the cutoff sits above the level of soft-spoken words. Lower Threshold and run again when intimate or whispered passages vanish from the result.',
        },
        {
          question: 'Does it only trim the start and end of the recording?',
          answer: 'No. Every stretch below the cutoff is removed, including pauses in the middle of the track. The start and end simply benefit most because lead-ins often run longest.',
        },
        {
          question: 'What format is the cleaned file?',
          answer: 'The download is an uncompressed WAV version of the kept audio, ready for editing or sharing. Channel layout and sample rate follow the original recording.',
        },
        {
          question: 'Why does the result still contain faint background hiss?',
          answer: 'Steady background noise sits above the cutoff, so it counts as sound and stays. Silence removal shortens gaps rather than cleaning noise inside kept speech.',
        },
      ],
      relatedSlugs: ['audio-trim', 'audio-fade', 'audio-joiner'],
    },
  },
};

export default editorial;
