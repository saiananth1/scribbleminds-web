import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Grab a Still Frame from Any Video as PNG',
      description: 'Seek any playable video to the second you want and save that exact frame as a PNG still for covers, slides, or notes.',
    },
    marketing: {
      subtitle: 'Choose a video, type the moment in seconds, and download that exact frame as a PNG still.',
      howToHeading: 'Capture a frame from your video',
      howToSteps: [
        'Choose a video with Choose video file, using anything your browser can play.',
        'Type the moment you want into Timestamp (seconds), using decimals for finer aim.',
        'Select Capture Frame and download the PNG still of that moment.',
      ],
      features: [
        {
          icon: 'image',
          title: 'Still matches the source clip',
          body: 'The exported PNG keeps the look of the playing video, ready to drop into slides, cards, or notes.',
        },
        {
          icon: 'eye',
          title: 'Scrub by exact seconds',
          body: 'Type a timestamp with decimals to land on the gesture or slide change a scrubber would skip past.',
        },
        {
          icon: 'zap',
          title: 'Nothing to trim or convert first',
          body: 'No need to cut the clip or change its format. Open the video, pick the moment, and keep the still.',
        },
      ],
      faqsHeading: 'Video frame screenshot questions',
      faqs: [
        {
          question: 'What if my timestamp is past the end of the video?',
          answer: 'The tool needs a moment inside the clip, so check the playing length first and pick a value below it. Move earlier in small steps until the capture succeeds.',
        },
        {
          question: 'Can I use it on an audio-only file?',
          answer: 'No. The tool needs a visible picture track to grab a frame from, so music or podcast files cannot produce a still. Use a dedicated audio tool for sound clips instead.',
        },
        {
          question: 'What format is the still saved in?',
          answer: 'Every capture downloads as a PNG still. Open it in any image viewer or drop it straight into slides and documents.',
        },
        {
          question: 'Does seeking change my video file?',
          answer: 'No. The original clip is untouched. Reading a frame only copies the picture at that moment into a new download.',
        },
      ],
      relatedSlugs: ['media-info', 'audio-trim', 'audio-converter'],
    },
  },
};

export default editorial;
