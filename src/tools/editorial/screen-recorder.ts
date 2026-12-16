import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Screen Recorder — Capture Tab, Window, Screen',
      description: 'Record a browser tab, application window, or full screen with optional system audio, then review the capture and download the video file.',
    },
    marketing: {
      subtitle: 'Start a recording, choose a tab, window, or screen in the browser prompt, then stop and download the captured video.',
      howToHeading: 'Record your screen in this browser',
      howToSteps: [
        'Select Start Recording and choose a tab, window, or entire screen in the browser prompt.',
        'Include audio if the prompt offers it for your selected source, then perform the steps to capture.',
        'Select Stop, review the preview and status, then download the recorded video file.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Tab, window, or full screen',
          body: 'The browser prompt lists every shareable surface, and only the source you pick is captured — nothing else is recorded.',
        },
        {
          icon: 'info',
          title: 'Audio depends on the source',
          body: 'System or tab audio is requested with the capture, but whether sound is offered or shared depends on your browser and source.',
        },
        {
          icon: 'download',
          title: 'Review before downloading',
          body: 'Stopping fills an inline preview with the recorded clip and a download link, so confirm the capture before saving.',
        },
      ],
      faqsHeading: 'Screen Recorder questions',
      faqs: [
        {
          question: 'Why did no audio record with my screen?',
          answer: 'Audio is requested as video plus audio, but the browser prompt decides per source — some windows and screens share no sound. Re-record and tick the audio or tab-audio option if the prompt shows one.',
        },
        {
          question: 'Why did recording stop when I left the page?',
          answer: 'Capture follows the shared surface and the recorder page must stay alive; closing or navigating away ends the stream. Keep the recorder page open until you press Stop.',
        },
        {
          question: 'Will my recording download as MP4 or WebM?',
          answer: 'The studio picks the first supported format — usually WebM with VP9 or VP8 — and saves MP4 only where your browser encodes it. The file downloads as recording plus a timestamp.',
        },
      ],
      relatedSlugs: ['webcam-recorder', 'voice-recorder', 'video-trim'],
    },
  },
};

export default editorial;
