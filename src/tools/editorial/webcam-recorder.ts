import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Webcam Recorder — Film Clips, Save Video',
      description:
        'Record yourself with camera and microphone in the browser, watch the live preview and timer, then play back the take and download the video file.',
    },
    marketing: {
      subtitle:
        'Press record, perform to the camera with sound, then stop, review the clip, and keep the download.',
      howToHeading: 'Record a webcam clip in your browser',
      howToSteps: [
        'Select Start Recording and allow the camera and microphone in the browser prompt.',
        'Watch the live preview and running timer while you perform, then select Stop.',
        'Play the clip in the inline preview and select Download recording before starting another take.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Live preview while filming',
          body: 'The camera picture stays on screen as you talk, so adjust framing and distance before the moment passes.',
        },
        {
          icon: 'zap',
          title: 'Running timer on screen',
          body: 'A live timer counts up as you record, so pace the message and wrap before energy drops.',
        },
        {
          icon: 'download',
          title: 'Review before downloading',
          body: 'Stopping fills an inline preview with the clip and a download link, so confirm the take before saving.',
        },
      ],
      faqsHeading: 'Webcam Recorder questions',
      faqs: [
        {
          question: 'Why is there no picture before I press record?',
          answer:
            'The camera stays off until you select Start Recording and approve the browser prompt. Approve the camera and microphone and the live preview appears with a running timer.',
        },
        {
          question: 'Why did my clip record with no sound?',
          answer:
            'Sound records with the picture only when the microphone permission is approved. If the prompt was denied, allow the microphone and record the take again.',
        },
        {
          question: 'Do I need to download each clip right away?',
          answer:
            'Yes. Starting another take clears the previous preview and its download link. Save the recording first so the next take does not replace it.',
        },
        {
          question: 'What file do I get?',
          answer:
            'You get a video file with picture and sound, plus an inline preview and a download link. The format follows your browser and the filename adds a timestamp.',
        },
      ],
      relatedSlugs: ['webcam-photo', 'screen-recorder', 'voice-recorder'],
    },
  },
};

export default editorial;
