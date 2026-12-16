import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Screen Recorder — Capture Screen, Window & Tab',
      description: 'Record a browser tab, app window, or entire screen with optional system audio on your device, preview the clip, and download WebM or MP4.',
    },
    marketing: {
      subtitle: 'Capture a single browser tab, an application window, or your full screen and download the finished recording.',
      howToHeading: 'Record your screen, window, or browser tab',
      howToSteps: [
        'Select Open Screen Recorder to launch the recording studio.',
        'Click Start Recording, pick a tab, window, or screen in the browser prompt, and toggle audio if offered.',
        'Select Stop when done, review the video preview, and click Download recording.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Live capture preview and timer',
          body: 'Displays a muted live feed of your selected screen area alongside a running timer while recording.',
        },
        {
          icon: 'shield',
          title: 'Browser-prompted source isolation',
          body: 'Captures only the tab, window, or display you explicitly authorize in your browser’s sharing dialog.',
        },
        {
          icon: 'download',
          title: 'Instant playback before saving',
          body: 'Renders the finished WebM or MP4 recording directly in a playable video player beside Download recording.',
        },
      ],
      faqsHeading: 'Screen Recorder questions',
      faqs: [
        {
          question: 'Why is audio missing when I record a window or entire screen?',
          answer: 'The studio requests both video and audio from your browser, but operating systems and browsers often offer audio capture only when you share a single browser tab (or check the share-audio toggle in the prompt).',
        },
        {
          question: 'How do I stop the recording and get the download button?',
          answer: 'Click the Stop button inside the Screen Recorder studio. Stopping ends the display stream and builds the playable video preview and Download recording button.',
        },
        {
          question: 'Can I record my microphone or webcam picture-in-picture at the same time?',
          answer: 'No. Screen Recorder captures only the display or tab stream and optional share-prompt audio. Use Webcam Recorder for camera plus mic, or Voice Recorder for audio-only narration.',
        },
      ],
      relatedSlugs: ['webcam-recorder', 'voice-recorder', 'video-trim'],
    },
  },
};

export default editorial;
