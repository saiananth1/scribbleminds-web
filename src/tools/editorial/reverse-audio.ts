import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reverse Audio Backwards to WAV',
      description: 'Flip any browser-playable recording backwards in your tab and preview the eerie reversed playback before downloading it as uncompressed WAV.',
    },
    marketing: {
      subtitle: 'Play any recording backwards in your browser and download the flipped result as a WAV file for fun or sound design.',
      howToHeading: 'Reverse a recording backwards',
      howToSteps: [
        'Select Choose audio file and pick the recording you want to flip backwards.',
        'Select Reverse Audio to mirror the whole clip from end to start.',
        'Listen to the reversed preview, then download the WAV file.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Whole-clip reversal',
          body: 'Flips the entire recording end to start on every channel, so speech and melodies play fully backwards.',
        },
        {
          icon: 'check',
          title: 'Playback preview first',
          body: 'Hear the reversed result in the page player before downloading, so surprises get caught early.',
        },
        {
          icon: 'sliders',
          title: 'Channels kept intact',
          body: 'Keeps the original channel layout and playback rate, exporting the flipped audio as uncompressed WAV.',
        },
      ],
      faqsHeading: 'Reverse Audio questions',
      faqs: [
        {
          question: 'Will the reversed clip sound like my recording played backwards?',
          answer: 'Yes. Every part of the track is mirrored end to start with no added fades or volume changes, so the tone matches the original heard in reverse.',
        },
        {
          question: 'Does reversing change the length or quality of the audio?',
          answer: 'No. The flipped clip keeps the same duration, channels, and playback rate as the decoded original, exported as uncompressed WAV.',
        },
        {
          question: 'Can I flip the reversed file back to normal?',
          answer: 'Yes. Running the downloaded WAV through the tool again mirrors it a second time, restoring the original forward order.',
        },
        {
          question: 'Which recordings can I reverse?',
          answer: 'Any recording your browser can play, chosen through the file picker. The result always downloads as WAV regardless of the input format.',
        },
      ],
      relatedSlugs: ['audio-trim', 'normalize-audio', 'stereo-to-mono'],
    },
  },
};

export default editorial;
