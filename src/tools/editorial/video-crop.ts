import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Crop Video — Trim Edges From Any Clip',
      description: 'Remove edge distractions from a playable MP4, WebM, MOV or MKV by setting the inset amount and saving a centered re-encoded copy with sound.',
    },
    marketing: {
      subtitle: 'Cut away edge distractions from a video by choosing how much to trim from every side and saving a centered copy.',
      howToHeading: 'Crop the edges off a video',
      howToSteps: [
        'Add a video your browser can play under Choose file(s), such as MP4, WebM, MOV or MKV.',
        'Set Inset each side (%) higher for a tighter center cut or lower to keep more of the frame edges.',
        'Select Video Crop and keep the tab in view while it replays the clip, covering up to 120 seconds per run, then download the cropped copy.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Even trim from every edge',
          body: 'The inset removes the same band on all sides, so the middle of the shot stays framed without drawing a box.',
        },
        {
          icon: 'check',
          title: 'Sound stays with the picture',
          body: 'The source soundtrack is captured with the cropped frames, keeping speech and music aligned in the saved copy.',
        },
        {
          icon: 'eye',
          title: 'What you preview is kept',
          body: 'Capture replays the clip in the open tab, so motion and timing in the preview match the saved copy.',
        },
      ],
      faqsHeading: 'Video Crop questions',
      faqs: [
        {
          question: 'Does cropping change the length of my video?',
          answer: 'No. The tool keeps the full timeline and only narrows the frame, so the cropped copy runs as long as the source you provided.',
        },
        {
          question: 'Why does the cropped copy look slightly softer?',
          answer: 'The cropped copy is re-recorded while the video plays rather than sliced from the source file. Fine detail can soften a little in the fresh encoding.',
        },
        {
          question: 'What happens if I set the inset very low or very high?',
          answer: 'A low inset keeps nearly the full frame with only edge slivers removed. A high inset tightens toward the middle of the shot, and values beyond the allowed range settle at the nearest edge.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-resize', 'mute-video'],
    },
  },
};

export default editorial;
