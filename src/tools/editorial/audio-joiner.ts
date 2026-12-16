import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Audio Joiner — Merge Multiple Clips Into WAV',
      description: 'Combine 2 to 20 audio clips end to end in selection order into one 16-bit PCM WAV file up to 100 MB, adapting Hz rates to match the first track.',
    },
    marketing: {
      subtitle: 'Combine two or more audio tracks back to back in selection order and export a single 16-bit WAV file.',
      howToHeading: 'Merge multiple audio files into one track',
      howToSteps: [
        'Click Choose files and select 2 to 20 audio clips (up to 50 MB each) in the exact playback order.',
        'Select Audio Joiner to decode each track and align timing to the first file’s Hz rate.',
        'Listen to the combined preview and download joined-audio.wav.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Joins up to 20 tracks in order',
          body: 'Concatenates files end to end from your file selection list, using up to the first 20 chosen clips.',
        },
        {
          icon: 'sliders',
          title: 'Matches the first file’s Hz rate',
          body: 'Adapts later clips to the first track’s decoded Hz rate so mixed recordings play at the right pitch and speed.',
        },
        {
          icon: 'info',
          title: 'Clean back-to-back stitching',
          body: 'Appends clips directly with zero added silence or crossfades, always saving the result as joined-audio.wav up to 100 MB.',
        },
      ],
      faqsHeading: 'Audio Joiner questions',
      faqs: [
        {
          question: 'Can I add a silence gap, crossfade, or reorder clips after picking them?',
          answer: 'No. Clips are stitched directly end to end in the exact order selected in the file picker, with no silence gap or crossfade controls. Pick the files again in your intended order if needed.',
        },
        {
          question: 'What happens if I join a mono recording with a stereo recording?',
          answer: 'The joined WAV uses the highest channel count among the files. A mono clip populates only the left channel while the right channel stays silent during that segment, so convert stereo tracks to mono first if needed.',
        },
        {
          question: 'Why did my join fail with a 100 MB ceiling error?',
          answer: 'The combined PCM output cannot exceed 100 MB in browser memory (about 9.9 minutes of 44,100 Hz stereo WAV). Trim or convert clips to mono to keep the total length smaller.',
        },
      ],
      relatedSlugs: ['audio-trim', 'audio-fade', 'stereo-to-mono'],
    },
  },
};

export default editorial;
