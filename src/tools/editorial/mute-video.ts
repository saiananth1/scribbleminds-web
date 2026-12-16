import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mute Video — Remove Audio, Keep the Picture',
      description: 'Strip the soundtrack from a browser-playable MP4, WebM, MOV, or MKV and save a silent re-encoded copy with the original picture intact.',
    },
    marketing: {
      subtitle: 'Drop a video in, record a silent copy with no soundtrack, and download it for uploads that must play without sound.',
      howToHeading: 'Remove the audio track from a video',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Select Mute Video — there are no format, quality, or trim controls to set.',
        'Keep the tab visible while the clip replays, then download the silent copy named after your source.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Audio track never reaches output',
          body: 'The recorder captures the canvas picture only, so the download contains a video track with no soundtrack at all.',
        },
        {
          icon: 'check',
          title: 'Picture keeps source dimensions',
          body: 'Frames draw at the original width and height snapped to even numbers, holding every pixel of the silent replay.',
        },
        {
          icon: 'info',
          title: 'Silent sources pass through cleanly',
          body: 'Clips that already lack an accessible audio track record the same silent picture and finish without an empty-download error.',
        },
      ],
      faqsHeading: 'Mute Video questions',
      faqs: [
        {
          question: 'How long does muting take?',
          answer: 'About the clip length, capped at 120 seconds per run, because the tool replays the video once to capture silent frames. A 60-second clip takes about 60 seconds.',
        },
        {
          question: 'Will the muted file be MP4 or WebM?',
          answer: 'Usually clip-mute-video.webm; MP4 appears only where your browser encodes MP4. Either way the file carries a video track with no audio track.',
        },
        {
          question: 'My video was already silent — will muting fail?',
          answer: 'No. Silent sources simply stay silent and the recorder still saves the picture track without an error or an empty download.',
        },
      ],
      relatedSlugs: ['extract-audio', 'video-converter', 'video-trim'],
    },
  },
};

export default editorial;
