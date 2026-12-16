import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Change Video Speed — Slow Down or Speed Up',
      description: 'Set a playback factor on a browser-playable MP4, WebM, MOV, or MKV and save a re-encoded copy that runs faster or slower with sound attached.',
    },
    marketing: {
      subtitle: 'Drop in a video, pick a speed factor, and download a faster or slower copy that keeps the picture and sound together.',
      howToHeading: 'Speed up or slow down a video',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Factor between 0.1 and 4 — above 1 to speed up, below 1 to slow down; it starts at 1.5.',
        'Select Video Speed and keep the tab visible while the clip replays — runs cover up to 120 seconds — then download the re-encoded copy.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'One control for recap or review',
          body: 'Values above 1 quicken the replay while values below 1 stretch it, so one control covers recaps and careful review.',
        },
        {
          icon: 'check',
          title: 'Sound stays in sync',
          body: 'The soundtrack is captured with the picture, so speech never drifts from lips as the pace changes.',
        },
        {
          icon: 'eye',
          title: 'Full-clip capture',
          body: 'The whole clip replays once at your factor and every frame lands in the download at the new pace.',
        },
      ],
      faqsHeading: 'Video Speed questions',
      faqs: [
        {
          question: 'Why do voices sound higher or lower in the result?',
          answer: 'The recorder captures the soundtrack at the new pace, so pitch shifts with speed like a tape. Faster reads higher, and slower reads lower.',
        },
        {
          question: 'What happens if I type a Factor outside the allowed range?',
          answer: 'The tool clamps the value to the nearest supported end, so an extreme entry still produces a playable copy at the slowest or fastest setting.',
        },
        {
          question: 'Will the download keep my original file format?',
          answer: 'No. The result is re-encoded during replay and saved as a WebM copy named after your source, whichever format you started with.',
        },
        {
          question: 'How long does a run take?',
          answer: 'About as long as the clip itself at the chosen pace, since every second is replayed once. A hurried pace finishes sooner than a slowed one.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-compress', 'video-to-gif'],
    },
  },
};

export default editorial;
