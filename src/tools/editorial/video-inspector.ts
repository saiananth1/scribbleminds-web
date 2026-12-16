import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video Inspector — Duration, Format and Size',
      description: 'Read duration, shape details, track counts, file size, declared type, and a file-level bitrate estimate from a playable MP4, WebM, MOV, or MKV.',
    },
    marketing: {
      subtitle: 'Drop in a playable clip and read back its timing, picture shape, track counts, and size in one results table.',
      howToHeading: 'Inspect a video’s details',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Select Video Inspector and wait a moment while the clip loads in your tab.',
        'Read the Property and Value table for duration, shape, tracks, size, type, and the file-level bitrate estimate.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'One table for the whole clip',
          body: 'Duration, picture shape, track counts, file size, declared type, and a file-level bitrate estimate appear together in Property and Value rows.',
        },
        {
          icon: 'info',
          title: 'Track counts without guessing',
          body: 'Audio and video track rows show what the browser exposes, including an unknown fallback where the browser withholds the count.',
        },
        {
          icon: 'search',
          title: 'Read-only check before editing',
          body: 'Nothing is re-encoded or cut, so you can confirm timing and shape before trimming, compressing, or converting the same clip.',
        },
      ],
      faqsHeading: 'Video Inspector questions',
      faqs: [
        {
          question: 'What does the results table actually list?',
          answer: 'Each detail gets its own row, with Property naming the item and Value giving the reading. Covered rows include duration, picture shape, aspect ratio, track counts, file size, declared type, and the file-level bitrate estimate.',
        },
        {
          question: 'Why does Audio tracks say unknown?',
          answer: 'Some browsers withhold the audio track count, so the tool reports unknown instead of guessing. The remaining rows still describe the clip normally.',
        },
        {
          question: 'What does 1 (assumed) mean under Video tracks?',
          answer: 'Where the browser exposes no track list, the tool assumes a single picture track rather than leaving the row blank. Treat it as a fallback label, not a detected count.',
        },
        {
          question: 'Why is the bitrate figure called a file-level estimate?',
          answer: 'It divides the whole file size by the played duration, so container overhead counts toward the figure. Use it to compare clips roughly, not as a stream measurement.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-compress', 'video-to-gif'],
    },
  },
};

export default editorial;
