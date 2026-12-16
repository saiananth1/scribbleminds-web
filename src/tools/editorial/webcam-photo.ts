import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Webcam Photo — Capture Stills, Save PNG',
      description:
        'Open your camera in the browser, frame the shot with a live preview, add an optional countdown, and download each capture as a PNG still.',
    },
    marketing: {
      subtitle:
        'Open the camera, frame yourself in the live preview, time the shot, and download a PNG still.',
      howToHeading: 'Take a webcam photo in your browser',
      howToSteps: [
        'Select Open Camera, approve the browser permission, and check the framing in the live preview.',
        'Set Countdown to None, 3s, or 5s, then select Take Photo and hold still until the still appears.',
        'Review the preview and status, then select Download PNG before taking another photo.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Live preview before capture',
          body: 'The camera opens only when you ask, so frame the shot in the preview and retake until the pose looks right.',
        },
        {
          icon: 'zap',
          title: 'Hands-free countdown',
          body: 'Pick a short countdown to step back and face the lens after pressing Take Photo.',
        },
        {
          icon: 'image',
          title: 'Instant PNG download',
          body: 'Each capture saves as a PNG still with a preview, ready to download before the next shot.',
        },
      ],
      faqsHeading: 'Webcam Photo questions',
      faqs: [
        {
          question: 'Why is the preview blank when the page opens?',
          answer:
            'The camera stays off until you choose Open Camera and approve the browser permission. Approve the prompt and the live preview appears for framing.',
        },
        {
          question: 'When should I use the countdown?',
          answer:
            'Use a short countdown when you need a moment to step back and face the lens after pressing Take Photo. Leave it off for quick captures at the desk.',
        },
        {
          question: 'Do I need to download each photo right away?',
          answer:
            'Yes. Each new capture replaces the preview and the download link. Save the PNG first so the next shot does not replace it.',
        },
        {
          question: 'What file do I get?',
          answer:
            'You get a PNG still of the camera frame with an inline preview and a download link. The filename includes a timestamp so repeated shots do not overwrite each other.',
        },
      ],
      relatedSlugs: ['webcam-recorder', 'screen-recorder', 'voice-recorder'],
    },
  },
};

export default editorial;
