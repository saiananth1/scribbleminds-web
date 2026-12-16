import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video Thumbnails — Stills Across Your Clip',
      description: 'Grab evenly spaced PNG stills from a browser-playable MP4, WebM, MOV, or MKV by setting Count, then scan the whole clip without scrubbing.',
    },
    marketing: {
      subtitle: 'Choose a playable video, set how many stills you need, and download evenly spaced PNG images covering the full clip.',
      howToHeading: 'Pull evenly spaced stills from a video',
      howToSteps: [
        'Under Choose file(s), pick a video your browser can play: MP4, WebM, MOV, or MKV.',
        'Set Count (starts at 3) to choose how many stills to grab across the full clip.',
        'Select Video Thumbnails, then download each PNG still from the result list.',
      ],
      features: [
        {
          icon: 'image',
          title: 'Stills span the whole clip',
          body: 'First still lands near the opening and the last near the ending, so a short request still surveys the whole clip.',
        },
        {
          icon: 'sliders',
          title: 'Count adjusts the coverage',
          body: 'Count accepts up to 12 stills, with larger values giving denser coverage of long recordings.',
        },
        {
          icon: 'check',
          title: 'Full-detail separate downloads',
          body: 'Each still saves as a separate PNG captured at the video’s own sharpness, ready to keep or share.',
        },
      ],
      faqsHeading: 'Video Thumbnails questions',
      faqs: [
        {
          question: 'Why did a single still come from the middle of my clip?',
          answer: 'A single still has no span to spread, so the tool takes the midpoint. Ask for more stills to cover the opening and ending as well.',
        },
        {
          question: 'Can I pick exact moments instead of even spacing?',
          answer: 'No. This tool only takes evenly spaced stills across the full duration. Trim the moment first, then grab stills from the shorter clip.',
        },
        {
          question: 'Why do two stills look almost identical?',
          answer: 'Even spacing on a quiet scene can land on near-identical frames, such as a pause between sentences. Trim to the active span for stills that differ.',
        },
        {
          question: 'What format are the stills, and can I change it?',
          answer: 'Each still downloads as a PNG at the video’s own detail, and there is no format switch. Convert the PNGs afterward if you need smaller files.',
        },
      ],
      relatedSlugs: ['video-frames', 'video-trim', 'video-inspector'],
    },
  },
};

export default editorial;
