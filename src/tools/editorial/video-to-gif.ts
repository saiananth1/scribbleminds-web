import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video to GIF — Turn a Short Clip Animated',
      description: 'Turn up to 6 seconds of a browser-playable MP4, WebM, MOV, or MKV into a looping animated GIF with adjustable frame rate and width.',
    },
    marketing: {
      subtitle: 'Pick a playable video, set frame rate, width, and capture length, then download a looping GIF rendered on your device.',
      howToHeading: 'Turn a short video span into a GIF',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Frames per second (default 8), Width (default 420), and Seconds (default 6) for smoothness versus file size.',
        'Select Video to GIF and download the .gif file named after your source clip.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Frame rate stays between 2 and 20',
          body: 'Values below 2 rise to 2 and values above 20 drop to 20, so a 6-second capture at 8 fps encodes about 48 frames.',
        },
        {
          icon: 'crop',
          title: 'Width clamps to GIF-friendly sizes',
          body: 'Widths below 120 px rise to 120 and widths above 640 px drop to 640, with height following the source aspect ratio.',
        },
        {
          icon: 'zap',
          title: 'Long clips stop at the cap',
          body: 'Captures take the shorter of your Seconds value and the real duration, and never encode more than 120 frames total.',
        },
      ],
      faqsHeading: 'Video to GIF questions',
      faqs: [
        {
          question: 'Why is my GIF only a few seconds long?',
          answer: 'Seconds defaults to 6 and captures from the start of the video, capped by the real duration and 120 frames. Raise Seconds or trim the highlight first for a later moment.',
        },
        {
          question: 'Why does motion look choppy?',
          answer: 'Eight frames per second keeps files small but visibly steps fast motion. Raise Frames per second toward 20 for smoother movement at the cost of a larger GIF.',
        },
        {
          question: 'Does the GIF keep sound or transparency?',
          answer: 'No. GIF output carries no audio track and each frame draws onto an opaque canvas, so plan a silent looping visual.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-frames', 'gif-maker-media'],
    },
  },
};

export default editorial;
