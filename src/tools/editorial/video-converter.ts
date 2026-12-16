import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video Converter — Re-encode Between WebM, MP4',
      description: 'Re-encode a browser-playable MP4, WebM, MOV, or MKV to WebM or MP4 in real time on your device, keeping audio and picture in sync.',
    },
    marketing: {
      subtitle: 'Choose a playable video, pick WebM or MP4 output, and capture a freshly re-encoded copy without changing the picture size.',
      howToHeading: 'Convert a video to WebM or MP4',
      howToSteps: [
        'Pick a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Format to webm or mp4 depending on where the converted file must play.',
        'Select Video Converter, keep the tab visible during the real-time capture, then download the converted file.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'WebM or MP4 output choice',
          body: 'Request webm for broad browser capture or mp4 where the platform demands it; unsupported MP4 encoding falls back to WebM automatically.',
        },
        {
          icon: 'check',
          title: 'Audio carried into the copy',
          body: 'The source soundtrack is added to the captured stream, so speech and music stay aligned with the re-recorded picture.',
        },
        {
          icon: 'info',
          title: 'Same size, fresh encoding',
          body: 'Conversion keeps the original width and height and records at the default 2.5 Mbps video bitrate with 128 kbps Opus audio.',
        },
      ],
      faqsHeading: 'Video Converter questions',
      faqs: [
        {
          question: 'I picked MP4 but got a WebM file — why?',
          answer: 'MP4 downloads only when your browser reports MP4 encoding support; otherwise the recorder falls back to the WebM candidates and saves clip-converter.webm. Chromium usually captures WebM while Safari 17+ can write MP4.',
        },
        {
          question: 'Does converting shrink or crop the picture?',
          answer: 'No. Video Converter keeps the source resolution and re-records the full length up to 120 seconds. To shrink dimensions use Video Compress or Video Resize; to shorten the clip use Trim Video.',
        },
        {
          question: 'How long does a conversion take?',
          answer: 'Roughly the clip length, because capture replays the video once in your tab up to the 120-second cap. Keep the tab visible until the download link appears.',
        },
      ],
      relatedSlugs: ['video-compress', 'mute-video', 'extract-audio'],
    },
  },
};

export default editorial;
