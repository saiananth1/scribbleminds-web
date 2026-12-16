import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Trim Video — Cut a Clip by Start, End Time',
      description: 'Cut the exact seconds you want from a browser-playable MP4, WebM, MOV, or MKV and save the span as a re-encoded clip on your device.',
    },
    marketing: {
      subtitle: 'Enter start and end times in seconds to cut one span out of a video and download it as a re-encoded clip.',
      howToHeading: 'Cut a clip out of a video',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Start and End in seconds to mark the exact span, keeping at least 0.1 seconds between them.',
        'Select Trim Video, keep the tab visible while it replays the span, then download the trimmed clip.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Second-level span selection',
          body: 'Start defaults to 0 and End to 10 seconds; End clamps to the real duration and spans under 0.1 seconds stop with a clear range error.',
        },
        {
          icon: 'zap',
          title: 'Real-time span capture',
          body: 'The tool seeks to your start time and records only that span, so a 12-second highlight takes about 12 seconds to finish.',
        },
        {
          icon: 'check',
          title: 'Audio stays with the picture',
          body: 'The source soundtrack is captured alongside the trimmed frames, keeping speech aligned through the cut points.',
        },
      ],
      faqsHeading: 'Trim Video questions',
      faqs: [
        {
          question: 'Why did trimming ask for an end time after the start?',
          answer: 'End must land at least 0.1 seconds after Start and inside the real duration, for example within 0–84.32s. Raise End above Start or shorten Start to fix it.',
        },
        {
          question: 'Why did I get the opening seconds instead of my span?',
          answer: 'Start defaults to 0 and End defaults to 10, so untouched fields keep the opening 10 seconds. Set both timestamps explicitly, and note End clamps to the full duration on shorter clips.',
        },
        {
          question: 'The trimmed file is WebM though my source was MP4 — why?',
          answer: 'Trimming re-records through MediaRecorder rather than cutting the original bytes, usually saving clip-trim.webm; MP4 appears only where your browser encodes it.',
        },
      ],
      relatedSlugs: ['video-compress', 'video-to-gif', 'mute-video'],
    },
  },
};

export default editorial;
