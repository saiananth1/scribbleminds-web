import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Resize Video — Shrink Frame, Keep Shape',
      description:
        'Scale a playable MP4, WebM, MOV, or MKV to a narrower frame in this tab, with height matched to the source shape and the soundtrack carried over.',
    },
    marketing: {
      subtitle:
        'Choose a video, set a narrower output width, and download a smaller-frame copy that keeps its shape and sound.',
      howToHeading: 'Resize a video to a smaller frame',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Width to the narrower frame you need; height follows the source shape automatically.',
        'Select Video Resize, keep the tab visible while the clip replays, then download the resized copy.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Width drives the new frame',
          body: 'Set one output width and height follows the source shape, so the picture never looks stretched or squeezed.',
        },
        {
          icon: 'check',
          title: 'Sound stays with the picture',
          body: 'The source soundtrack is captured alongside the resized frames, keeping speech and music aligned throughout.',
        },
        {
          icon: 'eye',
          title: 'Real-time capture in this tab',
          body: 'The clip replays once while the tool records it, so keep this tab visible until the download appears.',
        },
      ],
      faqsHeading: 'Video Resize questions',
      faqs: [
        {
          question: 'Will resizing stretch or squash my video?',
          answer:
            'No. You set only the output width and the tool derives height from the source shape. Circles stay round and faces keep their proportions.',
        },
        {
          question: 'How long does a resize take?',
          answer:
            'About as long as the clip itself, up to 120 seconds per run, because the tool replays the video once to record it. Keep the tab visible until the download appears.',
        },
        {
          question: 'Does the resized copy keep its sound?',
          answer:
            'Yes. The soundtrack is captured with the resized frames so speech stays aligned. The result is a fresh recording rather than the original bytes, saved in a format your browser can write.',
        },
      ],
      relatedSlugs: ['video-compress', 'video-crop', 'video-converter'],
    },
  },
};

export default editorial;
