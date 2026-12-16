import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compress Video — Shrink Size by Width, Bitrate',
      description: 'Lower a browser-playable MP4, WebM, MOV, or MKV to a smaller re-encoded video by setting output width and low, medium, or high quality.',
      // H1 left unchanged ('Video Compress') — no test asserts otherwise and the catalog name is unambiguous.
    },
    marketing: {
      subtitle: 'Pick a video, set an output width and a quality level, and save a smaller re-encoded copy for sharing or uploading.',
      howToHeading: 'Compress a video to a smaller file',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Width (default 854) and Quality (low, medium, or high) to trade picture sharpness for file size.',
        'Select Video Compress, keep the tab visible while it re-records, then download the smaller file.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Three quality bitrates',
          body: 'Low targets about 0.6 Mbps, medium 1.5 Mbps, and high 5.0 Mbps, so each step up keeps visibly more detail.',
        },
        {
          icon: 'sliders',
          title: 'Width scales height automatically',
          body: 'Enter one width between 16 and 3840 px; height follows the source aspect ratio and both snap to even numbers.',
        },
        {
          icon: 'eye',
          title: 'Live capture keeps the tab busy',
          body: 'Compression replays the whole clip in real time up to 120 seconds, so keep the tab visible until the download appears.',
        },
      ],
      faqsHeading: 'Video Compress questions',
      faqs: [
        {
          question: 'Why is my compressed file still large?',
          answer: 'Compression re-encodes at your chosen width and quality rather than trimming length. Drop Width toward 480 px or switch Quality to low (about 0.6 Mbps) for the smallest result.',
        },
        {
          question: 'How long does compression take?',
          answer: 'About as long as the clip itself, capped at 120 seconds per run, because the tool replays the video once in your tab to capture it. Keep the tab visible and avoid switching away.',
        },
        {
          question: 'Will my video download as MP4 or WebM?',
          answer: 'The recorder uses the first supported format, usually WebM with VP9 or VP8; it saves MP4 only where your browser encodes MP4. The filename adds -compress before the extension.',
        },
      ],
      relatedSlugs: ['video-resize', 'video-converter', 'video-trim'],
    },
  },
};

export default editorial;
