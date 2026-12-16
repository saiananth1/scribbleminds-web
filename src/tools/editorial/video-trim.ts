import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Trim Video — Cut Exact Start to End Clips',
      description: 'Cut a section between start and end seconds from an MP4, WebM, MOV, or MKV video in real time on your device and download the trimmed clip.',
    },
    marketing: {
      subtitle: 'Set start and end timestamps in seconds to re-record and download a shorter clip from your video.',
      howToHeading: 'Cut a clip from your video',
      howToSteps: [
        'Click Choose file or drop an MP4, WebM, MOV, or MKV video into the workspace.',
        'Enter Start and End times in seconds (defaults are 0 and 10; minimum span is 0.1 s).',
        'Select Trim Video, keep the tab open during playback, and download the -trim clip.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Keeps full dimensions and audio',
          body: 'Re-records the chosen span at original even-rounded pixel dimensions with the source audio track intact.',
        },
        {
          icon: 'sliders',
          title: 'Minimum 0.1-second clip guard',
          body: 'Checks that End is at least 0.1 seconds after Start within the file’s duration before recording begins.',
        },
        {
          icon: 'info',
          title: 'Capped at 120 seconds per run',
          body: 'Plays the selected slice at 1× speed in real time and stops automatically at 120 seconds.',
        },
      ],
      faqsHeading: 'Trim Video questions',
      faqs: [
        {
          question: 'Why did my trim stop at 10 seconds when I only changed Start?',
          answer: 'End starts at a default of 10 seconds. If your video is 30 seconds long and you set Start to 8 without raising End, only 8 s to 10 s is recorded.',
        },
        {
          question: 'Does Trim Video keep the exact original frames without re-encoding?',
          answer: 'No. It seeks to Start, plays the segment at 1× speed through a 30 fps canvas at roughly 2.5 Mbps, and saves a re-encoded WebM or MP4 file named with a -trim suffix.',
        },
        {
          question: 'How long can the trimmed output be?',
          answer: 'Each run records up to 120 seconds of playback. Keep the browser tab focused while it runs so frames are not skipped.',
        },
      ],
      relatedSlugs: ['video-compress', 'video-to-gif', 'mute-video'],
    },
  },
};

export default editorial;
