import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video to GIF — Custom FPS & Width GIF Export',
      description: 'Turn the opening seconds of an MP4, WebM, MOV, or MKV clip into an animated GIF89a loop with adjustable FPS, width, and duration on your device.',
    },
    marketing: {
      subtitle: 'Convert a short video clip into a looping animated GIF with custom frame rate, width, and length.',
      howToHeading: 'Turn a video clip into an animated GIF',
      howToSteps: [
        'Click Choose file or drop a playable MP4, WebM, MOV, or MKV video.',
        'Adjust Frames per second (2–20), Width (120–640 px), and Seconds (from the start).',
        'Select Video to GIF, preview the looping image, and download the .gif file.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Clamped FPS and width controls',
          body: 'Supports 2 to 20 frames per second (default 8) and proportional widths from 120 to 640 px (default 420).',
        },
        {
          icon: 'layers',
          title: '120-frame cap keeps GIFs light',
          body: 'Caps export at 120 total frames using a 256-color GIF89a palette and infinite loop, without slow real-time waiting.',
        },
        {
          icon: 'eye',
          title: 'Instant animated preview',
          body: 'Seeks frame by frame directly on canvas and renders the finished GIF right beside the download button.',
        },
      ],
      faqsHeading: 'Video to GIF questions',
      faqs: [
        {
          question: 'Why did a 10-second GIF at 20 fps stop after 6 seconds?',
          answer: 'The encoder caps every GIF at 120 frames total (fps × seconds). At 20 fps, 120 frames cover 6 seconds; lower Frames per second to 10 or 12 if you want more seconds in one loop.',
        },
        {
          question: 'How do I turn the middle of a longer video into a GIF?',
          answer: 'Video to GIF always starts from 0 seconds. Cut out the exact moment you want with Trim Video first, then convert that trimmed clip into a GIF.',
        },
        {
          question: 'Why do gradients look slightly banded in the exported GIF?',
          answer: 'GIF89a files are limited to 256 colors. This tool maps pixels to a fixed 216-color RGB plus 40-gray palette without dithering, which keeps file size compact and encoding fast.',
        },
      ],
      relatedSlugs: ['video-trim', 'gif-maker-media', 'video-frames'],
    },
  },
};

export default editorial;
